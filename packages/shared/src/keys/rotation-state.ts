// The saved state and envelope checks are used at launch even when this
// device has no work to upload.
import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import { base64urlToBytes, bytesToBase64url } from "../crypto/bytes";
import { deriveKeys, keyProofOf } from "../crypto/envelope";
import {
  type CryptoProvider,
  PhraseError,
  type PocketKeys,
} from "../crypto/types";
import type { Id } from "../domain/primitives";
import { dataKeyFromWords, newDataKey, WrongWordsError } from "./first-key";
import { eachRow, openWire } from "./relay-rows";
export const ROTATION_STEPS = [
  "begin",
  "upload",
  "envelope",
  "commit",
  "switch",
] as const;
export type RotationStep = (typeof ROTATION_STEPS)[number];

export type RotationState = {
  /**
   * The Pocket it rotates: never resumed for another one. Null only in a
   * state saved before this field existed.
   */
  pocketId: Id | null;
  /** The new epoch (the current one + 1). */
  epoch: number;
  /** The new data key (32 bytes): kept by the platform like the data key. */
  dataKey: Uint8Array;
  step: RotationStep;
  /** Records pushed under the new key by this run (the progress). */
  uploaded: number;
  /** New words made at the envelope step (already kept by the platform). */
  newWords: string[] | null;
  /**
   * Rows of the new epoch this device couldn't open, by slot, with their
   * clock and the launch that saw them first: answered at a later one only.
   */
  unread?: Record<string, { hlc: string; launch: string }>;
};

/** A new rotation from the current epoch. */
export function startRotation(
  p: CryptoProvider,
  current: { pocketId: Id; epoch: number },
): RotationState {
  return {
    pocketId: current.pocketId,
    epoch: current.epoch + 1,
    dataKey: newDataKey(p),
    step: "begin",
    uploaded: 0,
    newWords: null,
  };
}

/**
 * Whether `words` open the Pocket's current recovery envelope (`GET
 * keys/envelope`). True when there is none: nothing says they don't (the
 * first run keeps its words before their envelope goes up).
 */
export async function wordsOpenEnvelope(
  p: CryptoProvider,
  api: Pick<ApiClient, "keysEnvelopeGet">,
  words: readonly string[],
): Promise<boolean> {
  const { envelope } = await api.keysEnvelopeGet();
  if (envelope === null) return true;
  try {
    await dataKeyFromWords(
      p,
      words,
      base64urlToBytes(envelope.blob),
      envelope.epoch,
    );
    return true;
  } catch (error) {
    // Words that aren't even a phrase (a damaged item) open nothing either.
    if (error instanceof WrongWordsError || error instanceof PhraseError) {
      return false;
    }
    throw error;
  }
}

/**
 * The words this device holds, checked against the Pocket's envelope. Words
 * that don't open it may be out of date (another device's rotation made new
 * ones), or the relay's answer may be wrong, and this device can't tell: they
 * are never deleted for it. They go only when `opened`, words the person has
 * just typed, opened that envelope onto the key this device takes; otherwise
 * `doubtWords` marks them as to check, so no screen shows them as good.
 */
export async function forgetWordsThatDontOpen(deps: {
  provider: CryptoProvider;
  api: Pick<ApiClient, "keysEnvelopeGet">;
  words(): Promise<readonly string[] | null>;
  /** Words that opened the current envelope just now, when the key came that way. */
  opened?: readonly string[] | null;
  forgetWords(): Promise<void>;
  /** Keeps the words, marked as to check. */
  doubtWords?(): Promise<void>;
}): Promise<void> {
  const held = await deps.words();
  if (held === null) return;
  if (await wordsOpenEnvelope(deps.provider, deps.api, held)) return;
  if (deps.opened) await deps.forgetWords();
  else await deps.doubtWords?.();
}

/**
 * Whether a saved rotation can go on at launch. Up to the upload it needs
 * the store open (a commit would delete what it didn't seal again); from
 * the commit on, only the new key, which the rotation keeps. A device runs
 * it before its stale-key check, which it would trip.
 */
export function canResumeRotation(
  step: RotationStep,
  storeOpen: boolean,
): boolean {
  return storeOpen || step === "commit" || step === "switch";
}

/** The key a device holds now, as the relay knows it (`PocketKeys`). */
export type HeldKey = Pick<PocketKeys, "epoch" | "proof">;

/**
 * Whether `key` is the Pocket's key at `epoch`, the current or the pending
 * one. Null when the relay can't say: the Pocket's key isn't confirmed yet,
 * or it is at another epoch.
 */
export async function ownsKey(
  api: Pick<ApiClient, "devicesKey">,
  key: HeldKey,
): Promise<boolean | null> {
  const { epoch, proof } = key;
  try {
    const { confirmed } = await api.devicesKey({ body: { epoch, proof } });
    return confirmed ? true : null;
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    if (error.code === "key_refused") return false;
    if (error.code === "epoch_stale" || error.code === "key_unconfirmed")
      return null;
    throw error;
  }
}

/** `ownsKey` for a rotation's own key, at its epoch. */
export async function ownsEpoch(
  p: CryptoProvider,
  api: Pick<ApiClient, "devicesKey">,
  state: Pick<RotationState, "epoch" | "dataKey">,
): Promise<boolean | null> {
  const proof = await keyProofOf(p, state.dataKey);
  return ownsKey(api, { epoch: state.epoch, proof });
}

type PocketDeps = {
  provider: CryptoProvider;
  api: Pick<ApiClient, "devicesKey" | "syncPull"> & {
    me(): Promise<{
      pocket: { keyEpoch: number; pendingKeyEpoch: number | null };
    }>;
  };
  pocketId: Id;
};

/** From the commit on, a rotation's key may be the Pocket's, and the only copy of it. */
const committing = (state: RotationState) =>
  state.step === "commit" || state.step === "switch";

/**
 * The first of `saved` whose key the relay knows as the Pocket's, and `mine`,
 * its answer for the key this device holds (null when it can't say).
 *
 * Showing a key isn't only a question: the relay notes the last one as this
 * device's, and the first one a former home shows, when it waits for its
 * way back, as its old budget's for good. So the held key is shown first,
 * and again after a saved one that isn't the Pocket's. With no held key:
 * - before its commit, a saved key was never a budget's: it isn't shown;
 * - from the commit on it is, since it may be the only copy and nothing else
 *   can prove it. That takes nothing from a former home: at the switch its
 *   budget is under that very key, and at the commit it has no other key
 *   left to show.
 * Never for an epoch the Pocket is neither at nor going to: the relay
 * couldn't know the key and would note it all the same.
 */
async function recognise(
  deps: PocketDeps,
  held: HeldKey | null,
  saved: readonly RotationState[],
): Promise<{ mine: boolean | null; found: RotationState | null }> {
  const mine = held === null ? null : await ownsKey(deps.api, held);
  const askable = saved.filter((s) => held !== null || committing(s));
  if (askable.length === 0) return { mine, found: null };
  const { keyEpoch, pendingKeyEpoch } = (await deps.api.me()).pocket;
  let shown = false;
  try {
    for (const state of askable) {
      if (state.epoch !== keyEpoch && state.epoch !== pendingKeyEpoch) continue;
      shown = true;
      if ((await ownsEpoch(deps.provider, deps.api, state)) !== true) continue;
      shown = false;
      return { mine, found: state };
    }
  } finally {
    if (shown && held !== null) await ownsKey(deps.api, held);
  }
  return { mine, found: null };
}

/**
 * What the relay's rows say of a saved rotation's key:
 * - `shown`: it opens one, so it is the Pocket's key, and it is the last key
 *   this device has shown the relay;
 * - `refused`: it opens one, but the relay has another key on record;
 * - `notAtEpoch`: before its commit, or the Pocket isn't at its epoch;
 * - `noRows`: the relay holds no row of that epoch;
 * - `cantTell`: none opened. Never a sign of another key: this device may be
 *   what fails. Or it holds another key of that epoch.
 */
export type SavedKeyAnswer =
  | "shown"
  | "refused"
  | "notAtEpoch"
  | "noRows"
  | "cantTell";

/**
 * Shows the relay the key of a rotation saved at its commit or switch, when
 * it is the Pocket's. A commit can land without its answer: the Pocket is
 * then under this key and `held`, the old one, opens nothing. The relay
 * can't say so while it has no key on record, and the last key a device
 * shows is the one read as its own: a row of the relay tells. The envelope
 * can't, without the words.
 *
 * After `shown`, the caller resumes the rotation and doesn't show the held
 * key again before the switch. After anything else nothing changed: the
 * state is kept, and the held key is still the one to show. The held key is
 * shown first (`recognise`: a former home's right goes to its real key).
 * Throws when the relay can't be asked.
 */
export async function showSavedKey(
  deps: PocketDeps,
  state: RotationState,
  held: HeldKey | null,
): Promise<SavedKeyAnswer> {
  if (!committing(state)) return "notAtEpoch";
  const { epoch } = state;
  if ((await deps.api.me()).pocket.keyEpoch !== epoch) return "notAtEpoch";
  const keys = await deriveKeys(deps.provider, state.dataKey, epoch);
  // It was given another key of this epoch since.
  if (held?.epoch === epoch && held.proof !== keys.proof) return "cantTell";
  let rows = 0;
  let opens = false;
  try {
    await eachRow(deps.api, async (row) => {
      if (row.epoch !== epoch) return true;
      rows++;
      opens = (await openWire(deps, keys, row).catch(() => null)) !== null;
      return !opens;
    });
  } catch (error) {
    // Cloud Sync is off: there is no row to read.
    if (!(error instanceof ApiError) || error.code !== "sync_off") throw error;
  }
  if (!opens) return rows === 0 ? "noRows" : "cantTell";
  const another = held !== null && held.proof !== keys.proof;
  if (another) await ownsKey(deps.api, held);
  if ((await ownsKey(deps.api, keys)) !== false) return "shown";
  if (another) await ownsKey(deps.api, held);
  return "refused";
}

type Whose = { whose: "this" | "other" | "unsure"; mine: boolean | null };

async function whoseRotation(
  deps: PocketDeps,
  state: RotationState,
  held: HeldKey | null,
): Promise<Whose> {
  if (state.pocketId !== null) {
    const same = state.pocketId === deps.pocketId;
    return { whose: same ? "this" : "other", mine: null };
  }
  const proof = await keyProofOf(deps.provider, state.dataKey);
  if (held?.proof === proof) return { whose: "this", mine: null };
  if ((await showSavedKey(deps, state, held)) === "shown")
    return { whose: "this", mine: null };
  const { mine, found } = await recognise(deps, held, [state]);
  return { whose: found ? "this" : "unsure", mine };
}

/**
 * Whose Pocket a saved rotation is: `pocketId`'s, another's, or unsure. One
 * saved before states named their Pocket is this one's only by proof: its key
 * is the one this device holds for the Pocket, it opens the relay's rows
 * (`showSavedKey`), or the relay knows it as the Pocket's (asked after the
 * held one, `recognise`). An epoch number says
 * nothing, every Pocket counts from 1. Unsure, the state is kept as it is,
 * and nothing is started from it.
 */
export async function rotationPocket(
  deps: PocketDeps,
  state: RotationState,
  held: HeldKey | null,
): Promise<"this" | "other" | "unsure"> {
  return (await whoseRotation(deps, state, held)).whose;
}

/**
 * A rotation begun again with another new key: for one that a row of its own
 * epoch it can't open or answer would hold up for good. Before the commit
 * only, while its key is no one's: the relay deletes what was sent under it
 * at the new begin, and nothing of the Pocket was ever under it alone. From
 * the commit on it throws. New words already kept stay the ones it uses.
 */
export function restartRotation(
  p: CryptoProvider,
  state: RotationState,
): RotationState {
  if (committing(state)) throw new Error("rotation: past its commit");
  const { unread: _, ...rest } = state;
  return { ...rest, dataKey: newDataKey(p), step: "begin", uploaded: 0 };
}

/**
 * What to do with a saved rotation before anything else at launch, so that
 * none ever stands in the way of pairing, the first run, the stale-key check
 * or a new rotation:
 * - `resume`: it is this Pocket's. From its commit on, its key was the last
 *   one shown to the relay if it opens the relay's rows (`showSavedKey`);
 * - `drop`: it named no Pocket and hadn't reached its commit, so its key was
 *   never a Pocket's, and the relay knows the key this device holds as the
 *   Pocket's. The person can start another one;
 * - `setAside`: another Pocket's, or nothing proves whose. It may hold the
 *   only copy of a key: `setRotationAside`, never deleted.
 *
 * Throws when it names no Pocket and the relay can't be asked (offline): the
 * caller leaves the state
 * where it is, goes on with the launch as if there were none, and asks again
 * later.
 */
export async function savedRotationAction(
  deps: PocketDeps,
  state: RotationState,
  held: HeldKey | null,
): Promise<"resume" | "drop" | "setAside"> {
  const { whose, mine } = await whoseRotation(deps, state, held);
  if (whose === "this") {
    // It names this Pocket: resumed anyway, and `rotateKey` asks again.
    if (state.pocketId !== null)
      await showSavedKey(deps, state, held).catch(() => null);
    return "resume";
  }
  if (whose === "other" || committing(state)) return "setAside";
  return mine === true ? "drop" : "setAside";
}

/**
 * The rotations set aside, `state` with them. The platform keeps the list in
 * an item of its own, apart from the rotation under way, written before that
 * one is removed: a new rotation never replaces what is in it. The same one
 * twice is kept once, as it is now.
 */
export function setRotationAside(
  aside: readonly RotationState[],
  state: RotationState,
): RotationState[] {
  const key = bytesToBase64url(state.dataKey);
  return [...aside.filter((s) => bytesToBase64url(s.dataKey) !== key), state];
}

/**
 * The rotation set aside whose key the relay knows as this Pocket's, to
 * resume now, and the others, still aside; null when there is none. Asked at
 * launch, when no rotation is under way and this device doesn't hold the
 * Pocket's key; `held`, the one it does hold, is shown first (`recognise`).
 * A key that opens the relay's rows counts too (`showSavedKey`).
 * The platform saves `state` as the rotation under way, then writes `aside`.
 */
export async function recognisedRotation(
  deps: PocketDeps,
  aside: readonly RotationState[],
  held: HeldKey | null,
): Promise<{ state: RotationState; aside: RotationState[] } | null> {
  // One that names no Pocket and never reached its commit is nobody's key.
  const candidates = aside.filter((s) =>
    s.pocketId === null ? committing(s) : s.pocketId === deps.pocketId,
  );
  if (candidates.length === 0) return null;
  let found: RotationState | null = null;
  for (const s of candidates)
    if (!found && (await showSavedKey(deps, s, held)) === "shown") found = s;
  found ??= (await recognise(deps, held, candidates)).found;
  return (
    found && {
      state: { ...found, pocketId: deps.pocketId },
      aside: aside.filter((s) => s !== found),
    }
  );
}
