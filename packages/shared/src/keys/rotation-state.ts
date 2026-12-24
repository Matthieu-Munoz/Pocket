// The saved state and envelope checks are used at launch even when this
// device has no work to upload.
import type { ApiClient } from "../api/client";
import { ApiError } from "../api/errors";
import { base64urlToBytes } from "../crypto/bytes";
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
 * Whether a saved rotation is over, another key having passed it: the device
 * drops it and pairs. `ours`: whether the Pocket's key (or the pending one)
 * at the rotation's epoch is this rotation's own (`ownsEpoch`); null when
 * nothing says so, and the state is then kept, as it may hold the only copy
 * of the Pocket's key.
 */
export function isOvertaken(
  state: Pick<RotationState, "epoch">,
  pocket: { keyEpoch: number; pendingKeyEpoch: number | null },
  ours: boolean | null,
): boolean {
  const { keyEpoch, pendingKeyEpoch } = pocket;
  if (keyEpoch === state.epoch) return ours === false;
  if (keyEpoch === state.epoch - 1)
    return pendingKeyEpoch !== null && ours === false;
  // Epochs only go up, one at a time.
  return true;
}

/** Whether the Pocket's key at `state.epoch` is this rotation's; null when the relay can't say yet. */
export async function ownsEpoch(
  p: CryptoProvider,
  api: Pick<ApiClient, "devicesKey">,
  state: Pick<RotationState, "epoch" | "dataKey">,
): Promise<boolean | null> {
  const proof = await keyProofOf(p, state.dataKey);
  try {
    const { confirmed } = await api.devicesKey({
      body: { epoch: state.epoch, proof },
    });
    return confirmed ? true : null;
  } catch (error) {
    if (error instanceof ApiError && error.code === "key_refused") return false;
    throw error;
  }
}

/**
 * Whether a saved rotation is `pocketId`'s, to resume here. One saved before
 * states named their Pocket is only when the key this device holds for the
 * Pocket fits it (the epoch before, or the very same key) or, with no key
 * left, when the relay knows its key as the Pocket's.
 */
export async function isRotationOf(
  deps: {
    provider: CryptoProvider;
    api: Pick<ApiClient, "devicesKey">;
    pocketId: Id;
  },
  state: RotationState,
  held: HeldKey | null,
): Promise<boolean> {
  if (state.pocketId !== null) return state.pocketId === deps.pocketId;
  if (held?.epoch === state.epoch - 1) return true;
  if (held !== null)
    return (
      held.epoch === state.epoch &&
      held.proof === (await keyProofOf(deps.provider, state.dataKey))
    );
  return (await ownsEpoch(deps.provider, deps.api, state)) === true;
}
