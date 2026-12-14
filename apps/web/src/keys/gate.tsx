"use client";
// The browser's key in front of the budget (docs/design/screens/pairing.md §
// Web, sign-in.md § Where sign-in leads):
//
// - a browser the session hasn't registered yet registers first
//   (`POST devices`), then its store opens;
// - the store opens with the key this browser remembers (or POCKET_DEV_KEY);
// - no key (`locked`): a new Pocket makes its key and 12 words here and goes
//   on (they wait on Home's banner); an existing one shows _Ajoute cet
//   appareil à ton Pocket_ with the code, or the 12 words; with sync off and
//   the data home elsewhere, local-only's screen.
//
// The screens stay mounted under the lock (hidden), so nothing they hold is
// lost when the key arrives.
import {
  ApiError,
  bytesToBase64url,
  envelopeForWords,
  type Id,
  type IsoDate,
  KEYS_COPY,
  type MeResponse,
  newDataKey,
  newRecoveryWords,
  webCryptoProvider,
} from "@pocket/shared";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { api } from "@/lib/api";
import {
  IndexedDbAdapter,
  KeyStore,
  LocalStoreProvider,
  storeDatabaseName,
  useStore,
} from "@/local";
import { defaultIndexedDb, deleteDatabase } from "@/local/idb";
import { Button } from "@/ui/system/button";
import { type DeviceKeyPair, ensureDevice } from "./device";
import { lockedRoute, staleKeyAction } from "./gate-logic";
import { FirstSync, UnlockPage } from "./unlock";
import { phraseChanged } from "./use-phrase";
import { phraseVault } from "./vault";

export const provider = webCryptoProvider(globalThis.crypto);

/** Set when a stale key was just forgotten (sessionStorage). */
export const STALE_KEY = "pocket.keys.stale";

export type KeysDevice = {
  pocketId: Id;
  deviceId: Id;
  /** The pair this page registered (the pairing code carries it), else null. */
  keyPair: DeviceKeyPair | null;
  /** The pairing code as text on the page (E2E only). */
  testDoor: boolean;
};

const DeviceContext = createContext<KeysDevice | null>(null);

/** This browser as a device of its Pocket; null outside the gate or before it registered. */
export function useKeysDevice(): KeysDevice | null {
  return useContext(DeviceContext);
}

export function KeyGate({
  known,
  devKey,
  pinnedToday,
  testDoor,
  children,
}: {
  known: { pocketId: Id; deviceId: Id } | null;
  devKey: string | null;
  pinnedToday: IsoDate | null;
  testDoor: boolean;
  children: ReactNode;
}) {
  const [device, setDevice] = useState<KeysDevice | null>(
    known ? { ...known, keyPair: null, testDoor } : null,
  );
  const [failed, setFailed] = useState(false);

  const register = useCallback(() => {
    setFailed(false);
    ensureDevice({ api, provider, userAgent: navigator.userAgent }).then(
      (d) =>
        setDevice({
          pocketId: d.me.pocket.id,
          deviceId: d.deviceId,
          keyPair: d.keyPair,
          testDoor,
        }),
      () => setFailed(true),
    );
  }, [testDoor]);

  useEffect(() => {
    if (!device) register();
  }, [device, register]);

  // Until this browser is registered (once per session, right after the
  // sign-in), the page waits hidden: it mounts again inside the store, and a
  // page someone had started using would lose what they did.
  if (!device) {
    return (
      <>
        {failed ? <RetryRegister onRetry={register} /> : null}
        <div hidden data-skeleton="">
          {children}
        </div>
      </>
    );
  }
  return (
    <DeviceContext.Provider value={device}>
      <LocalStoreProvider
        pocketId={device.pocketId}
        deviceId={device.deviceId}
        devKey={devKey}
        pinnedToday={pinnedToday}
      >
        <Lock>{children}</Lock>
      </LocalStoreProvider>
    </DeviceContext.Provider>
  );
}

function RetryRegister({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex justify-end px-4 py-2">
      <Button variant="text" onClick={onRetry}>
        {KEYS_COPY.retry}
      </Button>
    </div>
  );
}

type LockView =
  | { kind: "none" }
  | { kind: "checking" }
  | { kind: "pair" | "dataHome"; me: MeResponse | null };

/** The store's lock: the screens while it opens or is ready; the right page when it has no key. */
function Lock({ children }: { children: ReactNode }) {
  const store = useStore();
  const device = useKeysDevice() as KeysDevice;
  const [view, setView] = useState<LockView>({ kind: "none" });
  const [firstSync, setFirstSync] = useState(false);
  const locked = store.phase === "locked";
  const { unlock } = store;

  useEffect(() => {
    if (!locked) {
      setView({ kind: "none" });
      return;
    }
    let live = true;
    setView({ kind: "checking" });
    (async () => {
      const [me, envelope] = await Promise.all([
        api.me(),
        api.keysEnvelopeGet(),
      ]);
      if (!live) return;
      const route = lockedRoute(me, envelope.envelope !== null);
      if (route !== "newPocket") {
        setView({ kind: route, me });
        return;
      }
      // Kept here first, so a navigation in the middle loses nothing; the
      // envelope goes up after (and again at the next open if it didn't).
      const key = await startNewPocket(device.pocketId, me.pocket.keyEpoch);
      await unlock(key, { remember: true }).catch(() => {});
      await uploadPendingEnvelope(device.pocketId);
    })().catch((error: unknown) => {
      // Offline: the pairing page says _Disponible en ligne_. A 401 leaves
      // for the sign-in (the API client's own handling).
      if (live && !(error instanceof ApiError && error.status === 401)) {
        setView({ kind: "pair", me: null });
      }
    });
    return () => {
      live = false;
    };
  }, [locked, device.pocketId, unlock]);

  // Another device rotated the key: this browser's is stale (pairs again).
  const ready = store.phase === "ready";
  useEffect(() => {
    if (!ready) return;
    void uploadPendingEnvelope(device.pocketId).catch(() => {});
    void checkStaleKey(device.pocketId).catch(() => {});
  }, [ready, device.pocketId]);

  // The first sync after a pairing: until the first complete pull.
  const syncing =
    firstSync &&
    store.phase === "ready" &&
    (store.sync === null || store.sync.lastSyncedAt === null) &&
    store.sync?.state !== "offline" &&
    store.sync?.state !== "failed";
  useEffect(() => {
    if (firstSync && store.phase === "ready" && !syncing) setFirstSync(false);
  }, [firstSync, store.phase, syncing]);

  const onUnlocked = useCallback(() => setFirstSync(true), []);
  const showLock = locked && (view.kind === "pair" || view.kind === "dataHome");
  return (
    <>
      {showLock ? (
        <UnlockPage
          route={view.kind === "dataHome" ? "dataHome" : "pair"}
          me={"me" in view ? view.me : null}
          onUnlocked={onUnlocked}
        />
      ) : null}
      {syncing ? <FirstSync /> : null}
      <div hidden={showLock || undefined} className="contents">
        {children}
      </div>
    </>
  );
}

const pendingEnvelope = (pocketId: Id) => `pocket.keys.envelope.${pocketId}`;

/**
 * A new Pocket whose first device is this browser (design §6.3): the data
 * key and the 12 words, kept on this browser (the words until noted: Home's
 * banner), the envelope marked to upload. Resolves with the key.
 */
async function startNewPocket(
  pocketId: Id,
  epoch: number,
): Promise<{ dataKey: Uint8Array; epoch: number }> {
  const dataKey = newDataKey(provider);
  const { words } = await newRecoveryWords(provider, dataKey, epoch);
  await phraseVault().keep(pocketId, words, { remember: true });
  phraseChanged();
  await new KeyStore().keep(pocketId, { dataKey, epoch }, { remember: true });
  localStorage.setItem(pendingEnvelope(pocketId), "1");
  return { dataKey, epoch };
}

/** The new Pocket's envelope, uploaded once (again after a failure or a navigation). */
async function uploadPendingEnvelope(pocketId: Id): Promise<void> {
  if (localStorage.getItem(pendingEnvelope(pocketId)) === null) return;
  const [kept, key] = await Promise.all([
    phraseVault().read(pocketId),
    new KeyStore().recall(pocketId),
  ]);
  if (!kept || !key) return;
  const blob = await envelopeForWords(
    provider,
    kept.words,
    key.dataKey,
    key.epoch,
  );
  await api.keysEnvelopePut({
    body: { kind: "recovery", epoch: key.epoch, blob: bytesToBase64url(blob) },
  });
  localStorage.removeItem(pendingEnvelope(pocketId));
}

/** Once per open store: a kept key older than the Pocket's epoch is forgotten, then a reload pairs again. */
async function checkStaleKey(pocketId: Id): Promise<void> {
  const keys = new KeyStore();
  const kept = await keys.recall(pocketId);
  if (!kept) return;
  const me = await api.me();
  let unsent = 0;
  if (kept.epoch < me.pocket.keyEpoch) {
    const stored = await new IndexedDbAdapter(pocketId).open();
    unsent = stored.outbox.length;
  }
  const action = staleKeyAction({
    keptEpoch: kept.epoch,
    serverEpoch: me.pocket.keyEpoch,
    pending: me.pocket.pendingKeyEpoch,
    unsent,
  });
  if (action === "none") return;
  await keys.forget(pocketId);
  // The unlock page then shows the code at once (not "not remembered").
  sessionStorage.setItem(STALE_KEY, "1");
  if (action === "forget") {
    await deleteDatabase(defaultIndexedDb(), storeDatabaseName(pocketId));
  }
  window.location.reload();
}
