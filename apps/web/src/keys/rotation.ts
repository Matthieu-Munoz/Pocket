// The key rotation on the web (devices.md § Key rotation; the steps are
// shared `rotateKey`'s): the state between steps in localStorage, the new
// key kept like the data key (`KeyStore`, under the rotation's own id),
// new words in this browser's vault, kept before their envelope goes up;
// both as this browser keeps its key (_Se souvenir de ce navigateur_).
// Switching sends what changed since the last pass first, then the leader's
// store starts again under the new key, holding what the old one held
// (`TabStore.switchKey`), in place: no reload, so a key kept for the tabs
// only isn't lost. One rotation runs per browser (a Web Lock across tabs);
// the gate resumes a saved one at the next open (before its stale check),
// _Appareils_ shows its progress. A sign-out stops it where it is, in every
// tab, and what it saved goes with the keys (`browser-session.ts`).
//
// New words are noted before the commit: made, they are kept here and the
// rotation waits (`WordsToNoteError`) until the person says they have them
// (_C’est noté_ on /phrase). Until its commit is done the old key and the old words open the
// budget, so leaving, or closing the tab, loses nothing.
//
// Each Pocket has its own saved rotation here, so none is ever another
// Pocket's. One past its commit may hold the only copy of the Pocket's key:
// a new rotation finishes it first, never takes its place.
import {
  type ApiClient,
  ApiError,
  canResumeRotation,
  ERROR_MESSAGES,
  type HeldKey,
  type Id,
  keyProofOf,
  type LocalRecord,
  type LocalState,
  RECORD_KINDS,
  ROTATION_STEPS,
  type RotationState,
  type RotationStep,
  type StoreSeed,
  startRotation,
  webCryptoProvider,
} from "@pocket/shared";
import { api } from "@/lib/api";
import { KeyStore, type LocalStoreHandle } from "@/local";
import { pageSession } from "@/local/browser-session";
import { storedKeyMark } from "@/local/store-info";
import { OtherStoreKeyError } from "@/local/tabs";
import { OlderServerKeyError } from "./key-errors";
import { remembersKey } from "./remember";
import {
  rotationKeyId,
  rotationStateItem,
  rotationWords,
  wordsWait,
} from "./rotation-key";
import { phraseChanged } from "./use-phrase";
import { phraseVault } from "./vault";
import { checkHeldWords, heldWords } from "./words-held";

const provider = webCryptoProvider(globalThis.crypto);
const stateKey = rotationStateItem;
const keyIdOf = rotationKeyId;
/** The snackbar the page shows after the reload (_Pixel 6 retiré, nouvelle clé en place_). */
export const ROTATION_DONE = "pocket.rotation.done";

/** The rotation waits for its new words to be noted: nothing changed for the Pocket yet. */
export class WordsToNoteError extends Error {
  constructor() {
    super("rotation: its new words aren't noted yet");
    this.name = "WordsToNoteError";
  }
}

type RotationApi = Pick<
  ApiClient,
  | "keysRotate"
  | "syncPush"
  | "syncPull"
  | "devicesKey"
  | "keysEnvelopePut"
  | "keysEnvelopeGet"
  | "me"
>;

/** `madeWords`: this rotation made new words (in the vault, not here). */
type Saved = {
  epoch: number;
  step: RotationStep;
  uploaded: number;
  madeWords?: boolean;
  unread?: RotationState["unread"];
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
  const waited = rotationWords(pocketId);
  // What the screens say of its words follows its steps.
  const tell = () => {
    if (rotationWords(pocketId) !== waited) phraseChanged();
  };
  if (state === null) {
    localStorage.removeItem(stateKey(pocketId));
    tell();
    await keys.forget(keyIdOf(pocketId));
    letGo?.();
    letGo = null;
    return;
  }
  const remember = remembersKey(pocketId);
  if (!remember) await holdHere(pocketId);
  await keys.keep(
    keyIdOf(pocketId),
    { dataKey: state.dataKey, epoch: state.epoch },
    // The Pocket's sign-out ends this key too.
    { remember, of: pocketId },
  );
  const saved: Saved = {
    epoch: state.epoch,
    step: state.step,
    uploaded: state.uploaded,
    madeWords: state.newWords !== null,
    ...(state.unread ? { unread: state.unread } : {}),
  };
  // Signed out while the key was being kept: the sign-out took it.
  pageSession.check(pocketId);
  localStorage.setItem(stateKey(pocketId), JSON.stringify(saved));
  tell();
}

/**
 * A rotation whose key only this tab holds says so for as long as the tab
 * lives, by a lock: another tab finds the saved step and not its key.
 */
const hereLock = (pocketId: Id) => `pocket-rotation-here-${pocketId}`;
let letGo: (() => void) | null = null;
async function holdHere(pocketId: Id): Promise<void> {
  const locks = (globalThis.navigator as Navigator | undefined)?.locks;
  if (!locks || letGo) return;
  await new Promise<void>((held) => {
    locks
      .request(
        hereLock(pocketId),
        () =>
          new Promise<void>((done) => {
            letGo = done;
            held();
          }),
      )
      .catch(() => held());
  });
}

/**
 * The epoch of a rotation begun here whose key went with its tab (_Se
 * souvenir_ unchecked), or null. Its key never came to anything: before the
 * commit no one else has it, and after it the noted words open the budget.
 */
export async function lostRotation(
  pocketId: Id,
  keys: KeyStore = rotationKeys(),
): Promise<number | null> {
  const raw = localStorage.getItem(stateKey(pocketId));
  if (!raw || (await keys.recall(keyIdOf(pocketId)))) return null;
  const locks = (globalThis.navigator as Navigator | undefined)?.locks;
  const elsewhere =
    (await locks?.request(
      hereLock(pocketId),
      { ifAvailable: true },
      async (lock) => lock === null,
    )) ?? false;
  if (elsewhere) return null;
  try {
    const { epoch } = JSON.parse(raw) as Saved;
    return Number.isInteger(epoch) ? epoch : null;
  } catch {
    return null;
  }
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
      ...(saved.unread ? { unread: saved.unread } : {}),
    };
  } catch {
    return null;
  }
}

/**
 * The store starts again under the new key, called once every record it
 * held is on the relay under it or in `seed`. With this tab's store
 * (`store`): switched in place (`switchKey`), no reload, so a key this
 * browser doesn't remember stays in the tabs' memory. Without one, resume
 * only if the previous store is already gone: an unopened copy may still
 * hold edits. Resolves true when switched in place.
 */
export async function switchWebKey(
  pocketId: Id,
  key: { dataKey: Uint8Array; epoch: number },
  seed: StoreSeed | null,
  options: { remember: boolean; doneNote?: string | null },
  store: LocalStoreHandle | null = null,
  keys: KeyStore = new KeyStore(),
): Promise<boolean> {
  if (store) {
    await store.switchKey(key, seed, { remember: options.remember });
    return true;
  }
  if (seed !== null || (await storedKeyMark(pocketId)) !== "none")
    throw new Error("rotation: open the existing store before switching");
  if (options.doneNote) sessionStorage.setItem(ROTATION_DONE, options.doneNote);
  await keys.keep(pocketId, key, { remember: options.remember });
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

/**
 * This browser's side of a store that a new key takes over
 * (`KeySwitchStore`): the records as this tab reads them, and all the
 * leader's store holds, the rows no tab can read included.
 */
function storeForSwitch(pocketId: Id, read: () => LocalStoreHandle | null) {
  return {
    records: () => {
      const state = read()?.state;
      return state ? everyRecord(state) : null;
    },
    carried: async () => {
      const store = read();
      return store?.state ? store.carried() : null;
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

/** Said once the rotation that waited for its words ends (_Pixel 6 retiré, nouvelle clé en place_). */
let doneLater: string | null = null;
export function takeDoneLater(): string | null {
  const note = doneLater;
  doneLater = null;
  return note;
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
 * (begun from the epoch read before, it would be refused as stale). Never
 * back to an epoch this browser's key has reached.
 */
async function fromCurrentEpoch(
  from: RotationState,
  held: HeldKey | null,
): Promise<RotationState> {
  if (from.step !== "begin") return from;
  const { pocket } = await api.me();
  if (held && pocket.keyEpoch < held.epoch) throw new OlderServerKeyError();
  return pocket.keyEpoch + 1 === from.epoch
    ? from
    : startRotation(provider, {
        pocketId: pocket.id,
        epoch: pocket.keyEpoch,
      });
}

/** From its commit on, a saved rotation's key may be the Pocket's, and the only copy of it. */
const pastCommit = ({ step }: Pick<RotationState, "step">) =>
  step === "commit" || step === "switch";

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
  const rotate = async (from: RotationState) => {
    setProgress(0);
    const { rotateKey } = await import("./rotation-operations");
    const current = () => read() ?? input.store?.() ?? null;
    await rotateKey(
      {
        provider,
        api: api as RotationApi,
        pocketId,
        ...storeForSwitch(pocketId, current),
        active: () => !pageSession.ended(pocketId),
        catchUp: async () => {
          const store = read();
          if (store?.phase === "ready") await catchUp(() => read() ?? store);
        },
        save: async (s) => {
          // Given up for another device's, never by its own end (`switch`).
          if (s === null && rotationWords(pocketId))
            await phraseVault().doubt(pocketId, true);
          await saveRotation(pocketId, s);
        },
        words: async () => (await phraseVault().read(pocketId))?.words ?? null,
        keepWords: async (words) => {
          const kept = await phraseVault().read(pocketId);
          const same = kept?.words.join(" ") === words.join(" ");
          if (!same) {
            await phraseVault().keep(pocketId, words, {
              remember: remembersKey(pocketId),
            });
            phraseChanged();
          }
          if (!same || !kept?.noted) throw new WordsToNoteError();
        },
        switchKey: async (key, seed) => {
          const store = current();
          switched = await switchWebKey(
            pocketId,
            key,
            seed,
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
  };
  const run = oneTabAtATime(pocketId, async () => {
    const saved = await savedRotation(pocketId);
    if (input.resume) {
      if (!saved) return;
      // Left halfway by a tab that closed: up to the upload it needs the store.
      if (!canResumeRotation(saved.step, read() !== null)) return;
      if (saved.newWords !== null && !pastCommit(saved)) {
        const kept = await phraseVault().read(pocketId);
        if (!kept?.noted) throw new WordsToNoteError();
        // It waited: what changed meanwhile goes up before the commit.
        if (saved.step === "envelope")
          return rotate({ ...saved, step: "upload" });
      }
      return rotate(saved);
    }
    // One this browser left past its commit ends first (`pastCommit`).
    if (saved && pastCommit(saved)) await rotate(saved);
    const { held } = storeForSwitch(pocketId, read);
    await rotate(await fromCurrentEpoch(input.from, await held()));
  })
    .then(
      () => switched,
      (error: unknown) => {
        if (error instanceof WordsToNoteError && input.doneNote)
          doneLater = input.doneNote;
        throw error;
      },
    )
    .finally(() => {
      setProgress(null);
      running = null;
    });
  running = run;
  return run;
}

const wordsHere = () => ({
  provider,
  api,
  vault: phraseVault(),
  changed: phraseChanged,
});

/** The words made here, kept from now on as the browser keeps its key (_Se souvenir_). */
async function wordsFollow(pocketId: Id, remember: boolean): Promise<void> {
  await phraseVault().follow(pocketId, { remember });
  phraseChanged();
}

/**
 * A locked store opened with the key that came (pairing, the 12 words):
 * unlocked, then the words this browser keeps are checked against the
 * Pocket's current envelope (another device may have rotated the key since):
 * they go when other words, `opened`, just opened it, and are marked as to
 * check otherwise. Offline, the check waits for the next unlock.
 */
export async function unlockWebStore(input: {
  pocketId: Id;
  key: { dataKey: Uint8Array; epoch: number };
  remember: boolean;
  /** The words that gave the key, when it came that way. */
  opened?: readonly string[];
  unlock: (
    key: { dataKey: Uint8Array; epoch: number },
    options: { remember: boolean; startAgain?: boolean },
  ) => Promise<void>;
  /**
   * The copy here is under a key nothing in this browser holds, with this many
   * changes never sent: whether the person lets it go. No: `OtherStoreKeyError`,
   * nothing changed.
   */
  letGo: (unsent: number) => Promise<boolean>;
}): Promise<void> {
  const { key, remember } = input;
  try {
    await input.unlock(key, { remember });
  } catch (error) {
    if (!(error instanceof OtherStoreKeyError)) throw error;
    if (!(await input.letGo(error.unsent))) throw error;
    await input.unlock(key, { remember, startAgain: true });
  }
  await wordsFollow(input.pocketId, input.remember).catch(() => {});
  await checkHeldWords(wordsHere(), input.pocketId, input.opened).catch(
    () => {},
  );
}

/**
 * This browser's key went stale and the new one came (pairing, the 12
 * words): everything its store holds goes up under the new key, the words
 * it keeps are checked against the new key's envelope, then the store starts
 * again under it. A key older than the one it holds is refused before
 * anything is sent (`OlderKeyError`).
 */
export async function moveWebStore(input: {
  pocketId: Id;
  key: { dataKey: Uint8Array; epoch: number };
  remember: boolean;
  opened?: readonly string[];
  read: () => LocalStoreHandle | null;
}): Promise<void> {
  // The store's records go up, then it switches in place (`read`'s store).
  const { moveToNewKey } = await import("./rotation-operations");
  await moveToNewKey(
    {
      provider,
      api,
      pocketId: input.pocketId,
      ...storeForSwitch(input.pocketId, input.read),
      ...heldWords(wordsHere(), input.pocketId, input.opened),
      switchKey: async (key, seed) => {
        await switchWebKey(
          input.pocketId,
          key,
          seed,
          { remember: input.remember },
          input.read(),
        );
      },
    },
    input.key,
  );
  // One of this browser's own that waited for its words was for the key that
  // went: neither goes on.
  if (wordsWait(input.pocketId)) await saveRotation(input.pocketId, null);
  await wordsFollow(input.pocketId, input.remember).catch(() => {});
}
