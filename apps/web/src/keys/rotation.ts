// The key rotation on the web (devices.md § Key rotation; the steps are
// shared `rotateKey`'s): the state between steps in localStorage, the new
// key kept like the data key (`KeyStore`, under the rotation's own id),
// new words in this browser's vault, kept before their envelope goes up;
// both as this browser keeps its key (_Se souvenir de ce navigateur_).
// Switching sends what changed since the last pass first, then removes this
// browser's store, keeps the new key as the old one was kept and reloads:
// the store opens empty under the new key and pulls the re-sealed records
// back. One rotation runs per browser (a Web Lock across tabs); the gate
// resumes a saved one at the next open (before its stale check),
// _Appareils_ shows its progress.
import {
  type ApiClient,
  ApiError,
  canResumeRotation,
  ERROR_MESSAGES,
  forgetWordsThatDontOpen,
  type Id,
  idFor,
  type LocalRecord,
  type LocalState,
  moveToNewKey,
  RECORD_KINDS,
  ROTATION_STEPS,
  type RotationState,
  type RotationStep,
  rotateKey,
  webCryptoProvider,
} from "@pocket/shared";
import { api } from "@/lib/api";
import { KeyStore, type LocalStoreHandle, storeDatabaseName } from "@/local";
import { defaultIndexedDb, deleteDatabase } from "@/local/idb";
import { remembersKey } from "./remember";
import { phraseChanged } from "./use-phrase";
import { phraseVault } from "./vault";

const provider = webCryptoProvider(globalThis.crypto);
const stateKey = (pocketId: Id) => `pocket.rotation.${pocketId}`;
const keyIdOf = (pocketId: Id) => idFor("meta", ["keys-ux/rotation", pocketId]);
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
 * This browser's store gone, then the new key kept in place of the old (as
 * the old one was: remembered or not), then a reload. Called once every
 * record it held is on the relay under the new key; killed between the two,
 * the next open finds the store empty and the step to do again.
 */
export async function switchWebKey(
  pocketId: Id,
  key: { dataKey: Uint8Array; epoch: number },
  options: { remember: boolean },
  keys: KeyStore = new KeyStore(),
): Promise<void> {
  await deleteDatabase(defaultIndexedDb(), storeDatabaseName(pocketId));
  await keys.keep(pocketId, key, options);
  window.location.reload();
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

type Listener = () => void;
let progress: number | null = null;
let running: Promise<void> | null = null;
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
 * lock is its own: gone, another tab finished it, and this one reloads to
 * open under the new key. `read` gives the store as it is now (null: not
 * open); `doneNote` is the snackbar after the reload.
 */
export function runWebRotation(input: {
  pocketId: Id;
  from: RotationState;
  read: () => LocalStoreHandle | null;
  doneNote: string | null;
  resume?: boolean;
}): Promise<void> {
  if (running) return running;
  const { pocketId, read } = input;
  const run = oneTabAtATime(pocketId, async () => {
    const from = input.resume ? await savedRotation(pocketId) : input.from;
    if (!from) {
      window.location.reload();
      return;
    }
    // Left halfway by a tab that closed: up to the upload it needs the store.
    if (input.resume && !canResumeRotation(from.step, read() !== null)) return;
    setProgress(0);
    await rotateKey(
      {
        provider,
        api: api as Pick<
          ApiClient,
          | "keysRotate"
          | "syncPush"
          | "keysEnvelopePut"
          | "keysEnvelopeGet"
          | "me"
        >,
        pocketId,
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
          if (input.doneNote) {
            sessionStorage.setItem(ROTATION_DONE, input.doneNote);
          }
          await switchWebKey(pocketId, key, {
            remember: remembersKey(pocketId),
          });
        },
        onProgress: setProgress,
      },
      from,
    );
  }).finally(() => {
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
export function moveWebStore(input: {
  pocketId: Id;
  key: { dataKey: Uint8Array; epoch: number };
  remember: boolean;
  read: () => LocalStoreHandle | null;
}): Promise<void> {
  return moveToNewKey(
    {
      provider,
      api,
      pocketId: input.pocketId,
      records: () => {
        const state = input.read()?.state;
        return state ? everyRecord(state) : null;
      },
      ...keptWords(input.pocketId),
      switchKey: (key) =>
        switchWebKey(input.pocketId, key, { remember: input.remember }),
    },
    input.key,
  );
}
