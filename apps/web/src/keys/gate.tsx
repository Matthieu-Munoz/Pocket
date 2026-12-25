"use client";
// The browser's key in front of the budget (docs/design/screens/pairing.md §
// Web, sign-in.md § Where sign-in leads):
//
// - a browser the session hasn't registered yet registers first
//   (`POST devices`, with the pair it keeps: device-key.ts), then its store
//   opens;
// - the store opens with the key this browser remembers (or POCKET_DEV_KEY);
// - a rotation this browser left halfway goes on first (rotation.ts);
// - no key (`locked`): a new Pocket makes its key and 12 words here and goes
//   on (they wait on Home's banner); an existing one (the legacy owner's
//   before its migration included) shows _Ajoute cet appareil à ton Pocket_
//   with the code, or the 12 words; with sync off, the data-home screen
//   (`SyncModeGate`, `@/sync-mode`), key or not;
// - a key of an older epoch (another device rotated it): the same pairing
//   page over the open store; once the new key comes, everything the store
//   holds goes up under it, then the store starts again (gate-logic.ts);
// - a server at an older key than this browser's: nothing is rotated, sent or
//   replaced, and Réglages › Synchronisation says so (key-errors.ts).
//
// The screens stay mounted under the lock (hidden), so nothing they hold is
// lost when the key arrives.
import {
  ApiError,
  bytesToBase64url,
  type Id,
  type IsoDate,
  KEYS_COPY,
  type MeResponse,
  webCryptoProvider,
} from "@pocket/shared";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { api, apiErrorMessage } from "@/lib/api";
import { useLatestStore } from "@/lib/latest-store";
import {
  firstPullDone,
  KeyStore,
  LocalStoreIdentity,
  useStoreActions,
  useStoreSelect,
} from "@/local";
import { OtherStoreKeyError } from "@/local/tabs";
import { SyncModeGate, useSyncMode } from "@/sync-mode";
import { Button } from "@/ui/system/button";
import { LateScreen } from "@/ui/system/late-screen";
import { useSnackbar } from "@/ui/system/snackbar";
import { useKept } from "@/ui/system/use-kept";
import { type DeviceKeyPair, ensureDevice } from "./device";
import { deviceKeyCookie } from "./device-cookie";
import { DeviceKeyStore } from "./device-key";
import {
  changedElsewhere,
  clearRefusedEnvelope,
  type EnvelopeDeps,
  startNewPocketOnce,
  uploadPendingEnvelope,
} from "./envelope";
import { FirstSync } from "./first-sync";
import {
  AskAgain,
  type GoodSign,
  lockedRoute,
  resumeAtLaunch,
  stoppedCopy,
  unanswered,
} from "./gate-logic";
import { remembersKey } from "./remember";
import {
  moveWebStore,
  runWebRotation,
  savedRotation,
  unlockWebStore,
} from "./rotation";
import { noteThisBrowser } from "./this-browser";
import type { OnKey, OtherCopy } from "./unlock";
import { phraseChanged, usePhrase } from "./use-phrase";
import { phraseVault } from "./vault";

export const provider = webCryptoProvider(globalThis.crypto);

/** The page of a browser without its key: most never show it, so it comes once a page has loaded. */
const loadUnlock = () => import("./unlock");
/** What an open store then does with the network: every page runs it, none waits for it. */
const loadLaunch = () => import("./launch");

/** Set when a stale key was just forgotten (sessionStorage). */
export const STALE_KEY = "pocket.keys.stale";

export type KeysDevice = {
  pocketId: Id;
  deviceId: Id;
  /** The pair this browser keeps (the pairing code carries it); null until read. */
  keyPair: DeviceKeyPair | null;
  /** The pairing code as text on the page (E2E only). */
  testDoor: boolean;
};

const DeviceContext = createContext<KeysDevice | null>(null);

/** This browser as a device of its Pocket; null outside the gate or before it registered. */
export function useKeysDevice(): KeysDevice | null {
  return useContext(DeviceContext);
}

/** The pair this browser keeps, its public key in the cookie the server registers it with. */
async function readBrowserPair(): Promise<DeviceKeyPair> {
  let pair: DeviceKeyPair;
  try {
    pair = await new DeviceKeyStore().pair(provider);
  } catch {
    // No IndexedDB (a private window that refuses it): a pair for this page.
    return provider.x25519.generate();
  }
  // biome-ignore lint/suspicious/noDocumentCookie: the Cookie Store API isn't in every browser Pocket supports
  document.cookie = deviceKeyCookie(
    bytesToBase64url(pair.publicKey),
    window.location.protocol === "https:",
  );
  return pair;
}

// One pair and one registration at a time per tab (React's double effects,
// a gate mounted again); across tabs the kept pair is one (`DeviceKeyStore`)
// and the server registers a session's device once.
let tabPair: Promise<DeviceKeyPair> | null = null;
function browserPair(): Promise<DeviceKeyPair> {
  tabPair ??= readBrowserPair().catch((error: unknown) => {
    tabPair = null;
    throw error;
  });
  return tabPair;
}

let registering: Promise<Omit<KeysDevice, "testDoor">> | null = null;
function registerBrowser(): Promise<Omit<KeysDevice, "testDoor">> {
  registering ??= browserPair()
    .then((keyPair) =>
      ensureDevice({ api, keyPair, userAgent: navigator.userAgent }).then(
        (d) => ({ pocketId: d.me.pocket.id, deviceId: d.deviceId, keyPair }),
      ),
    )
    .finally(() => {
      registering = null;
    });
  return registering;
}

export function KeyGate({
  known,
  devKey,
  pinnedToday,
  testDoor,
  legacyOwner,
  children,
}: {
  known: { pocketId: Id; deviceId: Id } | null;
  devKey: string | null;
  pinnedToday: IsoDate | null;
  testDoor: boolean;
  /** The legacy owner's account: its Pocket is made by the phone's migration. */
  legacyOwner: boolean;
  children: ReactNode;
}) {
  const [device, setDevice] = useState<KeysDevice | null>(
    known ? { ...known, keyPair: null, testDoor } : null,
  );
  /** Why this browser couldn't be registered. */
  const [failed, setFailed] = useState<string | null>(null);

  const register = useCallback(() => {
    setFailed(null);
    registerBrowser()
      .then((d) => setDevice({ ...d, testDoor }))
      .catch((error: unknown) => setFailed(apiErrorMessage(error)));
  }, [testDoor]);

  useEffect(() => {
    if (!device) register();
  }, [device, register]);

  // Whose copy this browser holds, should it be removed from the Pocket: that
  // page has no session to say it.
  const pocketId = device?.pocketId;
  const deviceId = device?.deviceId;
  useEffect(() => {
    if (pocketId && deviceId) noteThisBrowser({ pocketId, deviceId });
  }, [pocketId, deviceId]);

  // A browser the server registered (from the cookie): its kept pair, read.
  const hasPair = device?.keyPair != null;
  useEffect(() => {
    if (!device || hasPair) return;
    browserPair().then(
      (keyPair) => setDevice((d) => (d ? { ...d, keyPair } : d)),
      () => {},
    );
  }, [device, hasPair]);

  // Until this browser is registered (once per session, right after the
  // sign-in), the page waits hidden: it mounts again inside the store, and a
  // page someone had started using would lose what they did.
  if (!device) {
    return (
      <>
        {failed ? <RetryRegister message={failed} onRetry={register} /> : null}
        <div hidden data-skeleton="">
          {children}
        </div>
      </>
    );
  }
  return (
    <DeviceContext.Provider value={device}>
      {/* The tab's one store (the root layout's host) opens for this
        device; a gate mounted again (setup ↔ the app) hands the same. */}
      <LocalStoreIdentity
        pocketId={device.pocketId}
        deviceId={device.deviceId}
        devKey={devKey}
        pinnedToday={pinnedToday}
      />
      {/* Sync off: the data-home screen in place of the app (local-only). */}
      <SyncModeGate>
        <Lock legacyOwner={legacyOwner}>{children}</Lock>
      </SyncModeGate>
    </DeviceContext.Provider>
  );
}

/** The page of a browser that couldn't be registered: why, then _Réessayer_. */
export function RetryRegister({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="flex flex-col items-start gap-2 px-6 py-4">
      <p role="alert" className="text-body-large text-on-surface">
        {message}
      </p>
      <Button variant="text" flush="start" onClick={onRetry}>
        {KEYS_COPY.retry}
      </Button>
    </div>
  );
}

/** The server didn't say what became of a rotation. */
class NoAnswerError extends Error {}
const LOCKED_AGAIN_MS = 5_000;

type LockView =
  | { kind: "none" }
  | { kind: "checking" }
  | { kind: "pair" | "dataHome"; me: MeResponse | null }
  /** The store open with a key another device's rotation made stale: pairs again. */
  | { kind: "stale"; me: MeResponse };

/** The store's lock: the screens while it opens or is ready; the right page when it has no key, or a stale one. */
function Lock({
  legacyOwner,
  children,
}: {
  legacyOwner: boolean;
  children: ReactNode;
}) {
  // One value each, the store itself when a flow runs: a sync's status
  // renders the lock only when what it shows moves (Y3).
  const latest = useLatestStore();
  const phase = useStoreSelect((s) => s.phase);
  const { unlock, syncNow } = useStoreActions();
  const device = useKeysDevice() as KeysDevice;
  const snackbar = useSnackbar();
  // The mode read again: a stopped copy's screen shows.
  const mode = useSyncMode();
  const recheckMode = mode?.recheck;
  const [view, setView] = useState<LockView>({ kind: "none" });
  const [firstSync, setFirstSync] = useState(false);
  const [lockedTry, setTry] = useState(0);
  const locked = phase === "locked";
  const ready = phase === "ready";
  const { pocketId } = device;
  // A sync once the first envelope landed: its push waited for it.
  const syncRef = useRef(syncNow);
  syncRef.current = syncNow;

  const [other, setOther] = useState<OtherCopy | null>(null);
  const openStore = useCallback(
    (
      key: { dataKey: Uint8Array; epoch: number },
      remember: boolean,
      opened?: readonly string[],
    ) =>
      unlockWebStore({
        pocketId,
        key,
        remember,
        opened,
        unlock,
        letGo: (unsent) =>
          new Promise((resolve) =>
            setOther({
              unsent,
              answer: (go) => {
                setOther(null);
                resolve(go);
              },
            }),
          ),
      }),
    [pocketId, unlock],
  );

  // biome-ignore lint/correctness/useExhaustiveDependencies: `lockedTry` asks again
  useEffect(() => {
    if (!locked) {
      setView((v) => (v.kind === "stale" ? v : { kind: "none" }));
      return;
    }
    let live = true;
    setView({ kind: "checking" });
    (async () => {
      // A rotation past its upload goes on with the key it keeps (then a
      // reload): never the pairing page while this browser holds the new key.
      // One that can't go on now stays saved and never holds the launch back.
      const saved = await savedRotation(pocketId);
      if (saved && resumeAtLaunch(saved.step, false)) {
        const done = await runWebRotation({
          pocketId,
          from: saved,
          read: () => null,
          store: latest,
          doneNote: null,
          resume: true,
        }).then(
          () => true,
          (error: unknown) => {
            // Its key may be the Pocket's, and the only one: no other is
            // asked for until the server says whose it is.
            if (unanswered(error)) throw new NoAnswerError();
            return false;
          },
        );
        if (done) return;
      }
      const [me, envelope] = await Promise.all([
        api.me(),
        api.keysEnvelopeGet(),
      ]);
      if (!live) return;
      const route = lockedRoute(me, envelope.envelope !== null, legacyOwner);
      if (route !== "newPocket") {
        setView({ kind: route, me });
        // Locked with the Pocket's key kept here: the copy is under another
        // one, so there is nothing to scan or to type, only that to settle.
        const kept = await envelopeDeps().keys.recall(pocketId);
        if (live && route === "pair" && kept?.epoch === me.pocket.keyEpoch)
          await openStore(kept, remembersKey(pocketId)).catch(() => {});
        return;
      }
      // Kept here first, so a navigation in the middle loses nothing; the
      // envelope goes up after (and again at the next open if it didn't).
      const key = await startNewPocketOnce(
        envelopeDeps(),
        pocketId,
        me.pocket.keyEpoch,
      );
      try {
        await unlock(key, { remember: true });
      } catch (error) {
        if (error instanceof OtherStoreKeyError) {
          setView({ kind: "pair", me });
          await openStore(key, true);
        }
      }
      await uploadPendingEnvelope(envelopeDeps(), pocketId);
      syncRef.current();
    })().catch(async (error: unknown) => {
      if (error instanceof NoAnswerError) {
        setTimeout(() => live && setTry((n) => n + 1), LOCKED_AGAIN_MS);
        return;
      }
      if (changedElsewhere(error)) {
        // Another device made the Pocket's key at the same moment: this
        // one isn't it. Pair over the open store, which moves what it holds.
        const me = await api.me().catch(() => null);
        if (live && me) {
          sessionStorage.setItem(STALE_KEY, "1");
          setView({ kind: "stale", me });
        }
        return;
      }
      // Offline: the pairing page says _Disponible en ligne_. A 401 leaves
      // for the sign-in (the API client's own handling).
      if (live && !(error instanceof ApiError && error.status === 401)) {
        setView({ kind: "pair", me: null });
      }
    });
    return () => {
      live = false;
    };
  }, [locked, pocketId, unlock, openStore, legacyOwner, latest, lockedTry]);

  // Open: what the launch does with this browser's keys (launch.ts). Again
  // when the relay refuses its key, when new words noted here aren't in place,
  // and, while it couldn't conclude, back online or at a later sync.
  // A sync on its way says nothing yet: the last answer stands, or each try
  // would drop the check the one before it started.
  const answer = useStoreSelect((s) => {
    if (s.sync?.state === "syncing") return undefined;
    const code = s.sync?.error;
    return code === "epoch_stale" || code === "key_refused" ? code : null;
  });
  const [refused, setRefused] = useState<"epoch_stale" | "key_refused" | null>(
    null,
  );
  if (answer !== undefined && answer !== refused) setRefused(answer);
  const [round, setRound] = useState(0);
  const again = useRef(new AskAgain());
  const said = useRef<string | null>(null);
  const synced = useStoreSelect((s) =>
    s.sync?.state === "idle" ? s.sync.lastSyncedAt : null,
  );
  const soon = useRef<ReturnType<typeof setTimeout>>(undefined);
  const next = useCallback((sign?: GoodSign) => {
    const now = Date.now();
    if (again.current.due(now, sign)) return setRound((n) => n + 1);
    if (sign !== "online") return;
    // Too close to the last try: this sign counts a moment later.
    clearTimeout(soon.current);
    const wait = again.current.wait(now, sign);
    if (wait !== null) soon.current = setTimeout(next, wait, sign);
  }, []);
  useEffect(() => () => clearTimeout(soon.current), []);
  useEffect(() => {
    if (answer || synced) next(answer ? undefined : "well");
  }, [answer, synced, next]);
  // The connection's own return: a server that answers again isn't one.
  useEffect(() => {
    const back = () => next("online");
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, [next]);
  // Another device changed the key, and nothing goes up from here to be told:
  // the epoch `GET me` reads as the page is shown, or while it stays so, moved.
  const epoch = mode?.me?.pocket.keyEpoch;
  const known = useRef(epoch);
  useEffect(() => {
    if (known.current && epoch !== known.current) setRound((n) => n + 1);
    known.current = epoch;
  }, [epoch]);
  // Asking for the new key: another tab brought it, once the store syncs under it.
  const needs = view.kind === "stale" && view.me.pocket.keyEpoch;
  useEffect(() => {
    if (needs && synced)
      loadLaunch()
        .then(({ holdsKey }) => holdsKey(latest(), needs))
        .then(
          (held) => held && setRound((n) => n + 1),
          () => {},
        );
  }, [needs, synced, latest]);
  const modeRef = useRef(mode);
  modeRef.current = mode;
  useEffect(() => {
    if (!ready) return;
    let live = true;
    let stop = () => {};
    loadLaunch().then(
      ({ watchKey }) => {
        if (live) stop = watchKey(pocketId, latest, () => modeRef.current);
      },
      () => {},
    );
    return () => {
      live = false;
      stop();
    };
  }, [ready, pocketId, latest]);
  const waits = usePhrase(pocketId)?.waits !== undefined;
  useEffect(() => {
    if (waits) setRound((n) => n + 1);
  }, [waits]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `round` asks again
  useEffect(() => {
    if (!ready) return;
    let live = true;
    loadLaunch()
      .then(({ runLaunch }) =>
        runLaunch({
          pocketId,
          envelope: envelopeDeps(),
          store: latest,
          refused: refused === "key_refused",
          say: (message) => {
            if (live && message !== said.current) snackbar.show(message);
            said.current = message;
          },
        }),
      )
      .then(
        ({ stale: me, again: later }) => {
          if (!live) return;
          if (later) again.current.failed(Date.now());
          else again.current.concluded();
          if (me === undefined) return;
          // A stopped copy never moves: the stopped screen shows instead.
          if (me && !stoppedCopy(me)) {
            // The code at once on the pairing page (not the locked panel).
            sessionStorage.setItem(STALE_KEY, "1");
            setView({ kind: "stale", me });
          } else if (!me) {
            // The key came in another tab: the store moved under it in all.
            sessionStorage.removeItem(STALE_KEY);
            setView((v) => (v.kind === "stale" ? { kind: "none" } : v));
          }
        },
        () => {
          if (live) again.current.failed(Date.now());
        },
      );
    return () => {
      live = false;
    };
  }, [ready, pocketId, refused, round, snackbar, latest]);

  // The first sync after a pairing: until the first complete pull.
  const pulling = useStoreSelect(
    (s) =>
      s.phase === "ready" &&
      !firstPullDone(s.sync) &&
      s.sync?.state !== "offline" &&
      s.sync?.state !== "failed",
  );
  const syncing = firstSync && pulling;
  // The first sync's progress is read only while it shows.
  const progress = useStoreSelect((s) =>
    syncing ? (s.sync?.progress ?? null) : null,
  );
  useEffect(() => {
    if (firstSync && ready && !syncing) setFirstSync(false);
  }, [firstSync, ready, syncing]);

  const onUnlocked = useCallback(() => setFirstSync(true), []);
  const stale = view.kind === "stale" && ready;
  const onKey = useCallback<OnKey>(
    async (key, remember, opened) => {
      if (stale) {
        // Stopped meanwhile (sync went off elsewhere): its old budget never
        // goes up; the stopped screen deletes it first, then it pairs.
        if (stoppedCopy(await api.me())) {
          sessionStorage.removeItem(STALE_KEY);
          setView({ kind: "none" });
          await recheckMode?.().catch(() => {});
          return;
        }
        // Everything this store holds goes up under the new key, then the
        // store starts again under it, in place.
        await moveWebStore({
          pocketId,
          key,
          remember,
          opened,
          read: latest,
        });
        // Switched in place: the store is open under the new key. A
        // refused first envelope's hold goes with the old key.
        clearRefusedEnvelope(localStorage, pocketId);
        syncRef.current();
        sessionStorage.removeItem(STALE_KEY);
        setView({ kind: "none" });
        return;
      }
      await openStore(key, remember, opened);
    },
    [stale, pocketId, openStore, recheckMode, latest],
  );
  // Sync off with the home elsewhere: the mode's gate shows the data-home
  // screen above (`SyncModeGate`), whether this browser holds a key or not.
  const showLock = (locked && view.kind === "pair") || stale;
  // The first sync fades out over the budget it brought; under a lock it is
  // gone at once.
  const coverRef = useRef<HTMLDivElement>(null);
  const cover = useKept(coverRef, syncing, progress);
  return (
    <>
      <LateScreen load={loadUnlock} open={showLock}>
        {({ UnlockPage }) =>
          showLock ? (
            <UnlockPage
              route="pair"
              me={"me" in view ? view.me : null}
              onUnlocked={onUnlocked}
              onKey={onKey}
              other={other}
            />
          ) : null
        }
      </LateScreen>
      {syncing || (cover.leaving && !showLock) ? (
        <FirstSync
          ref={coverRef}
          progress={cover.shown}
          leaving={cover.leaving}
        />
      ) : null}
      <div hidden={showLock || undefined} className="contents">
        {children}
      </div>
    </>
  );
}

/** The envelope helpers with this page's modules. */
export function envelopeDeps(): EnvelopeDeps {
  return {
    provider,
    api,
    vault: phraseVault(),
    keys: new KeyStore(),
    storage: localStorage,
    changed: phraseChanged,
  };
}
