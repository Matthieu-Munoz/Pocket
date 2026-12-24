// The saved state and envelope checks are used at launch even when this
// device has no work to upload.
import type { ApiClient } from "../api/client";
import { base64urlToBytes } from "../crypto/bytes";
import { type CryptoProvider, PhraseError } from "../crypto/types";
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
 * The words this device holds forgotten when they don't open the Pocket's
 * current envelope (another device's rotation made new ones).
 */
export async function forgetWordsThatDontOpen(deps: {
  provider: CryptoProvider;
  api: Pick<ApiClient, "keysEnvelopeGet">;
  words(): Promise<readonly string[] | null>;
  forgetWords(): Promise<void>;
}): Promise<void> {
  const held = await deps.words();
  if (held === null) return;
  if (!(await wordsOpenEnvelope(deps.provider, deps.api, held))) {
    await deps.forgetWords();
  }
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
