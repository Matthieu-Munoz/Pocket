// The saved state and envelope checks are used at launch even when this
// device has no work to upload.
import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import { base64urlToBytes, bytesToBase64url } from "../crypto/bytes";
import { keyProofOf } from "../crypto/envelope";
import {
  type CryptoProvider,
  PhraseError,
  type PocketKeys,
} from "../crypto/types";
import type { Id } from "../domain/primitives";
import { dataKeyFromWords, newDataKey, WrongWordsError } from "./first-key";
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

/**
 * Whose Pocket a saved rotation is: `pocketId`'s, another's, or unsure. One
 * saved before states named their Pocket is this one's only by proof: its key
 * is the one this device holds for the Pocket, or the relay knows it as the
 * Pocket's. An epoch number says nothing, every Pocket counts from 1. Unsure,
 * the state is kept as it is, and nothing is started from it.
 */
export async function rotationPocket(
  deps: {
    provider: CryptoProvider;
    api: Pick<ApiClient, "devicesKey">;
    pocketId: Id;
  },
  state: RotationState,
  held: HeldKey | null,
): Promise<"this" | "other" | "unsure"> {
  if (state.pocketId !== null)
    return state.pocketId === deps.pocketId ? "this" : "other";
  const proof = await keyProofOf(deps.provider, state.dataKey);
  if (held?.proof === proof) return "this";
  const known = await ownsKey(deps.api, { epoch: state.epoch, proof });
  return known === true ? "this" : "unsure";
}

type PocketDeps = Parameters<typeof rotationPocket>[0];

/**
 * What to do with a saved rotation before anything else at launch, so that
 * none ever stands in the way of pairing, the first run, the stale-key check
 * or a new rotation:
 * - `resume`: it is this Pocket's;
 * - `drop`: it named no Pocket and hadn't reached its commit, so its key was
 *   never a Pocket's, and the relay knows the key this device holds as the
 *   Pocket's. The person can start another one;
 * - `setAside`: another Pocket's, or nothing proves whose. It may hold the
 *   only copy of a key: `setRotationAside`, never deleted.
 *
 * Throws when the relay can't be asked (offline): the caller leaves the state
 * where it is, goes on with the launch as if there were none, and asks again
 * later.
 */
export async function savedRotationAction(
  deps: PocketDeps,
  state: RotationState,
  held: HeldKey | null,
): Promise<"resume" | "drop" | "setAside"> {
  const whose = await rotationPocket(deps, state, held);
  if (whose === "this") return "resume";
  if (whose === "other") return "setAside";
  const committing = state.step === "commit" || state.step === "switch";
  if (committing || held === null) return "setAside";
  return (await ownsKey(deps.api, held)) === true ? "drop" : "setAside";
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
 * Pocket's key. The platform saves `state` as the rotation under way, then
 * writes `aside`.
 */
export async function recognisedRotation(
  deps: PocketDeps,
  aside: readonly RotationState[],
): Promise<{ state: RotationState; aside: RotationState[] } | null> {
  for (const saved of aside) {
    if (saved.pocketId !== null && saved.pocketId !== deps.pocketId) continue;
    if ((await ownsEpoch(deps.provider, deps.api, saved)) !== true) continue;
    return {
      state: { ...saved, pocketId: deps.pocketId },
      aside: aside.filter((s) => s !== saved),
    };
  }
  return null;
}
