// The key rotation on the web (devices.md § Key rotation; the steps are
// shared `rotateKey`'s): the state between steps in localStorage, the new
// key kept like the data key (`KeyStore`, under the rotation's own id),
// new words in this browser's vault, kept before their envelope goes up;
// both as this browser keeps its key (_Se souvenir de ce navigateur_).
// Switching sends what changed since the last pass first, then keeps the
// new key as the old one was kept and starts the store again under it, in
// place (no reload, so a key kept for the tabs only isn't lost): it opens
// empty and pulls the re-sealed records back. One rotation runs per browser (a Web Lock across tabs); the gate
// resumes a saved one at the next open (before its stale check),
// _Appareils_ shows its progress.
import {
  type ApiClient,
  ApiError,
  type CarriedRows,
  canResumeRotation,
  compareHlc,
  ERROR_MESSAGES,
  forgetWordsThatDontOpen,
  type HeldKey,
  type Hlc,
  hlcZero,
  type Id,
  keyProofOf,
  type LocalRecord,
  type LocalState,
  type RawRecord,
  RECORD_KINDS,
  ROTATION_STEPS,
  type RotationState,
  type RotationStep,
  startRotation,
  webCryptoProvider,
} from "@pocket/shared";
import { api } from "@/lib/api";
import { KeyStore, type LocalStoreHandle, storeDatabaseName } from "@/local";
import { defaultIndexedDb } from "@/local/idb";
import { remembersKey } from "./remember";
import { rotationKeyId, rotationStateItem } from "./rotation-key";
import { phraseChanged } from "./use-phrase";
import { phraseVault } from "./vault";

const provider = webCryptoProvider(globalThis.crypto);
const stateKey = rotationStateItem;
const keyIdOf = rotationKeyId;
/** The snackbar the page shows after the reload (_Pixel 6 retiré, nouvelle clé en place_). */
export const ROTATION_DONE = "pocket.rotation.done";

/** `madeWords`: this rotation made new words (in the vault, not here). */
type Saved = {
  epoch: number;
  step: RotationStep;
  uploaded: number;
  madeWords?: boolean;
};

// The rotation's key as this browser keeps its data key: remembered, or in
// this tab's memory only (one store for the tab, so a resume finds it).
let tabKeys: KeyStore | null = null;
const rotationKeys = () => {
  tabKeys ??= new KeyStore();
  return tabKeys;
};

export function everyRecord(state: LocalState): LocalRecord[] {
  return RECORD_KINDS.flatMap((kind) => state.records(kind)) as LocalRecord[];
}

export async function saveRotation(
  pocketId: Id,
  state: RotationState | null,
  keys: KeyStore = rotationKeys(),
): Promise<void> {
  if (state === null) {
    localStorage.removeItem(stateKey(pocketId));
    await keys.forget(keyIdOf(pocketId));
    return;
  }
  await keys.keep(
    keyIdOf(pocketId),
    { dataKey: state.dataKey, epoch: state.epoch },
    { remember: remembersKey(pocketId) },
  );
  const saved: Saved = {
    epoch: state.epoch,
    step: state.step,
    uploaded: state.uploaded,
    madeWords: state.newWords !== null,
  };
  localStorage.setItem(stateKey(pocketId), JSON.stringify(saved));
}

/**
 * A rotation this browser began and didn't finish, or null. New words it
 * made come back from the vault (resumed without them, the rotation would
 * take them for words left from an older key and make others).
 */
export async function savedRotation(
  pocketId: Id,
  keys: KeyStore = rotationKeys(),
): Promise<RotationState | null> {
  const raw = localStorage.getItem(stateKey(pocketId));
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as Saved;
    if (!ROTATION_STEPS.includes(saved.step)) return null;
    const key = await keys.recall(keyIdOf(pocketId));
    if (!key || key.epoch !== saved.epoch) return null;
    const newWords = saved.madeWords
      ? ((await phraseVault().read(pocketId))?.words ?? null)
      : null;
    return {
      pocketId,
      epoch: saved.epoch,
      dataKey: key.dataKey,
      step: saved.step,
      uploaded: saved.uploaded,
      newWords,
    };
  } catch {
    return null;
  }
}

/**
 * The store starts again under the new key, called once every record it
 * held is on the relay under it. With this tab's store (`store`): switched
 * in place (`switchKey`: the leader deletes and reopens it, every tab
 * follows), no reload, so a key this browser doesn't remember stays in
 * the tabs' memory. Without one, resume only if the previous store is
 * already gone. An unopened copy may still hold edits. Resolves true
 * when switched in place.
 */
export async function switchWebKey(
  pocketId: Id,
  key: { dataKey: Uint8Array; epoch: number },
  options: { remember: boolean; doneNote?: string | null },
  store: LocalStoreHandle | null = null,
  keys: KeyStore = new KeyStore(),
): Promise<boolean> {
  if (store) {
    await store.switchKey(key, options);
    return true;
  }
  const databases = await defaultIndexedDb().databases();
  if (databases.some((db) => db.name === storeDatabaseName(pocketId)))
    throw new Error("rotation: open the existing store before switching");
  if (options.doneNote) sessionStorage.setItem(ROTATION_DONE, options.doneNote);
  await keys.keep(pocketId, key, options);
  window.location.reload();
  return false;
}

const CATCH_UP_MS = 15_000;

/**
 * A sync that pushed everything and pulled to the end, after now (the
 * rotation's catch-up). Throws the network error when it doesn't come.
 */
export async function catchUp(read: () => LocalStoreHandle): Promise<void> {
  const before = read().sync?.lastSyncedAt ?? null;
  read().syncNow();
  for (let waited = 0; waited < CATCH_UP_MS; waited += 200) {
    await new Promise((r) => setTimeout(r, 200));
    const s = read().sync;
    if (
      s &&
      s.state === "idle" &&
      s.lastSyncedAt !== null &&
      s.lastSyncedAt !== before
    ) {
      return;
    }
  }
  throw new ApiError(0, "network", ERROR_MESSAGES.network);
}

/** Names this tab in the clock of a record a rotation sends again: the store's own device id is the leader's. */
const tabDevice = crypto.randomUUID() as Id;

/** This browser's side of a store that a new key takes over (`KeySwitchStore`). */
function storeForSwitch(pocketId: Id, read: () => LocalStoreHandle | null) {
  const records = () => {
    const state = read()?.state;
    return state ? everyRecord(state) : null;
  };
  return {
    records,
    /**
     * The records every tab holds. Rows this version can't read are only in
     * the leader's store: with some, the switch waits, the store as it is.
     */
    carried: async (): Promise<CarriedRows | null> => {
      const all = records();
      if (all === null) return null;
      if ((read()?.sync?.quarantine ?? 0) > 0)
        throw new Error("rotation: rows this browser can't carry over");
      return {
        records: all as unknown as RawRecord[],
        aside: [],
        unread: [],
        // The leader's own values stand: a tab knows only the last clock.
        meta: {
          pocketId,
          deviceId: tabDevice,
          epoch: 0,
          lastHlc: all.reduce<Hlc>(
            (last, r) => (compareHlc(r.hlc, last) > 0 ? r.hlc : last),
            hlcZero(pocketId),
          ),
          clockOffsetMs: 0,
          lastPulledAt: null,
          tombstonesWipedOn: null,
        },
      };
    },
    held: async (): Promise<HeldKey | null> => {
      const held = await read()?.heldKey?.();
      if (held) return held;
      const key = await rotationKeys()
        .recall(pocketId)
        .catch(() => null);
      return (
        key && {
          epoch: key.epoch,
          proof: await keyProofOf(provider, key.dataKey),
        }
      );
    },
  };
}

type Listener = () => void;
let progress: number | null = null;
let running: Promise<boolean> | null = null;
const listeners = new Set<Listener>();
const setProgress = (next: number | null) => {
  progress = next;
  for (const l of listeners) l();
};

/** The running rotation's progress (0 → 1), or null. */
export function rotationProgress(): number | null {
  return progress;
}

export function subscribeRotation(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * A new rotation, from the Pocket's epoch as it is once the lock is this
 * tab's: another tab's rotation may have moved it while this one waited
 * (begun from the epoch read before, it would be refused as stale).
 */
async function fromCurrentEpoch(from: RotationState): Promise<RotationState> {
  if (from.step !== "begin") return from;
  const { pocket } = await api.me();
  return pocket.keyEpoch + 1 === from.epoch
    ? from
    : startRotation(provider, {
        pocketId: pocket.id,
        epoch: pocket.keyEpoch,
      });
}

/** One tab at a time per Pocket (a Web Lock), so two tabs never run the same rotation. */
function oneTabAtATime(pocketId: Id, run: () => Promise<void>): Promise<void> {
  const locks = (globalThis.navigator as Navigator | undefined)?.locks;
  if (!locks) return run();
  return locks.request(`pocket-rotation-${pocketId}`, run);
}

/**
 * Runs (or resumes) the rotation, once per browser: a second call in the
 * tab while one runs waits for it, another tab waits for the lock. A
 * `resume` (the gate, from the saved state) reads the state again once the
 * lock is its own: gone, another tab finished it (its switch moved every
 * tab's store). `read` gives the store's records as they are now (null:
 * not open); `store` this tab's store, open or locked, for the switch in
 * place (none: a reload). `doneNote` is the snackbar after a reload.
 * Resolves true when this run switched the store in place.
 */
export function runWebRotation(input: {
  pocketId: Id;
  from: RotationState;
  read: () => LocalStoreHandle | null;
  store?: () => LocalStoreHandle | null;
  doneNote: string | null;
  resume?: boolean;
}): Promise<boolean> {
  if (running) return running;
  const { pocketId, read } = input;
  let switched = false;
  const run = oneTabAtATime(pocketId, async () => {
    const from = input.resume
      ? await savedRotation(pocketId)
      : await fromCurrentEpoch(input.from);
    if (!from) return;
    // Left halfway by a tab that closed: up to the upload it needs the store.
    if (input.resume && !canResumeRotation(from.step, read() !== null)) return;
    setProgress(0);
    const { rotateKey } = await import("./rotation-operations");
    await rotateKey(
      {
        provider,
        api: api as Pick<
          ApiClient,
          | "keysRotate"
          | "syncPush"
          | "syncPull"
          | "devicesKey"
          | "keysEnvelopePut"
          | "keysEnvelopeGet"
          | "me"
        >,
        pocketId,
        ...storeForSwitch(pocketId, () => read() ?? input.store?.() ?? null),
        records: () => {
          const state = read()?.state;
          return state ? everyRecord(state) : null;
        },
        catchUp: async () => {
          const store = read();
          if (store?.phase === "ready") await catchUp(() => read() ?? store);
        },
        save: (s) => saveRotation(pocketId, s),
        words: async () => (await phraseVault().read(pocketId))?.words ?? null,
        keepWords: async (words) => {
          await phraseVault().keep(pocketId, words, {
            remember: remembersKey(pocketId),
          });
          phraseChanged();
        },
        switchKey: async (key) => {
          const store = input.store?.() ?? null;
          switched = await switchWebKey(
            pocketId,
            key,
            {
              remember: remembersKey(pocketId),
              ...(!store && input.doneNote ? { doneNote: input.doneNote } : {}),
            },
            store,
          );
        },
        onProgress: setProgress,
      },
      from,
    );
  })
    .then(() => switched)
    .finally(() => {
      setProgress(null);
      running = null;
    });
  running = run;
  return run;
}

/** This browser's words and how to forget them, for the shared checks. */
function keptWords(pocketId: Id) {
  return {
    words: async () => (await phraseVault().read(pocketId))?.words ?? null,
    forgetWords: async () => {
      await phraseVault().forget(pocketId);
      phraseChanged();
    },
  };
}

/**
 * A locked store opened with the key that came (pairing, the 12 words):
 * unlocked, then words this browser keeps that don't open the Pocket's
 * current envelope are forgotten (another device rotated the key since
 * they were kept), so /phrase and _Réglages_ never show them. Offline, the
 * check waits for the next unlock.
 */
export async function unlockWebStore(input: {
  pocketId: Id;
  key: { dataKey: Uint8Array; epoch: number };
  remember: boolean;
  unlock: (
    key: { dataKey: Uint8Array; epoch: number },
    options: { remember: boolean },
  ) => Promise<void>;
}): Promise<void> {
  await input.unlock(input.key, { remember: input.remember });
  await forgetWordsThatDontOpen({
    provider,
    api,
    ...keptWords(input.pocketId),
  }).catch(() => {});
}

/**
 * This browser's key went stale and the new one came (pairing, the 12
 * words): everything its store holds goes up under the new key, words it
 * keeps that don't open the new key's envelope are forgotten (another
 * device's rotation made new ones), then the store starts again under it.
 */
export async function moveWebStore(input: {
  pocketId: Id;
  key: { dataKey: Uint8Array; epoch: number };
  remember: boolean;
  read: () => LocalStoreHandle | null;
}): Promise<void> {
  // The store's records go up, then it switches in place (`read`'s store).
  const { moveToNewKey } = await import("./rotation-operations");
  return moveToNewKey(
    {
      provider,
      api,
      pocketId: input.pocketId,
      ...storeForSwitch(input.pocketId, input.read),
      ...keptWords(input.pocketId),
      switchKey: async (key) => {
        await switchWebKey(
          input.pocketId,
          key,
          { remember: input.remember },
          input.read(),
        );
      },
    },
    input.key,
  );
}
