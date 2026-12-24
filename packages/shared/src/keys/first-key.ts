// The data key and the 12 words (local-first design §6.1, §6.3, §6.5): the
// first device makes a random data key; with Cloud Sync on it also makes the
// 12 words and the `recovery` envelope they open, uploaded at once. A device
// without the key opens the envelope with the words typed back
// (_J’ai mes 12 mots_). A rotation rewraps the next key for the same words.

import { recoveryKeyOf, unwrapDataKey, wrapDataKey } from "../crypto/keys";
import { newPhrase, phraseEntropy } from "../crypto/phrase";
import { CryptoError, type CryptoProvider, PhraseError } from "../crypto/types";
import { resolveWord } from "./words";

export const DATA_KEY_BYTES = 32;

/** _Ces mots n’ouvrent pas ce Pocket. Vérifie leur ordre._: valid words, not this Pocket's. */
export class WrongWordsError extends Error {
  constructor() {
    super("keys: these words don't open this Pocket's envelope");
    this.name = "WrongWordsError";
  }
}

/**
 * _Tes mots ne peuvent pas encore être vérifiés._: the Pocket has no envelope
 * on the relay yet (the short gap after the home turns sync back on, before
 * it uploads its envelope), so no words can be checked.
 */
export class NoEnvelopeError extends Error {
  constructor() {
    super("keys: no envelope");
    this.name = "NoEnvelopeError";
  }
}

/** A new random data key (the first device, a rotation). */
export function newDataKey(p: CryptoProvider): Uint8Array {
  return p.randomBytes(DATA_KEY_BYTES);
}

async function recoveryKeyFor(
  p: CryptoProvider,
  words: readonly string[],
): Promise<Uint8Array> {
  // Typed words stand for the list's (accents, case, four letters).
  const resolved = words.map((w) => resolveWord(w) ?? w);
  const entropy = phraseEntropy(resolved);
  try {
    return await recoveryKeyOf(p, entropy);
  } finally {
    entropy.fill(0);
  }
}

/** The `recovery` envelope of `dataKey` for `epoch`, wrapped by these words. */
export async function envelopeForWords(
  p: CryptoProvider,
  words: readonly string[],
  dataKey: Uint8Array,
  epoch: number,
): Promise<Uint8Array> {
  const recoveryKey = await recoveryKeyFor(p, words);
  try {
    return await wrapDataKey(p, recoveryKey, dataKey, epoch);
  } finally {
    recoveryKey.fill(0);
  }
}

/** New 12 words (composed for display) and the envelope they open. */
export async function newRecoveryWords(
  p: CryptoProvider,
  dataKey: Uint8Array,
  epoch: number,
): Promise<{ words: string[]; envelope: Uint8Array }> {
  const words = newPhrase(p);
  return { words, envelope: await envelopeForWords(p, words, dataKey, epoch) };
}

/**
 * The data key the envelope holds. Throws `PhraseError` for a word not in
 * the list or a checksum that fails, `WrongWordsError` for valid words that
 * aren't this Pocket's (or another epoch's envelope).
 */
export async function dataKeyFromWords(
  p: CryptoProvider,
  words: readonly string[],
  envelope: Uint8Array,
  epoch: number,
): Promise<Uint8Array> {
  const recoveryKey = await recoveryKeyFor(p, words);
  try {
    return await unwrapDataKey(p, recoveryKey, envelope, epoch);
  } catch (error) {
    if (error instanceof CryptoError) throw new WrongWordsError();
    throw error;
  } finally {
    recoveryKey.fill(0);
  }
}

/**
 * Whether `words` open `envelope` onto this very key: what a backup file or
 * a device checks of an envelope the relay sent before it counts on it. The
 * epoch the relay states says nothing about the bytes.
 */
export async function envelopeOpens(
  p: CryptoProvider,
  words: readonly string[],
  envelope: Uint8Array,
  key: { dataKey: Uint8Array; epoch: number },
): Promise<boolean> {
  try {
    const opened = await dataKeyFromWords(p, words, envelope, key.epoch);
    const same =
      opened.length === key.dataKey.length &&
      opened.every((b, i) => b === key.dataKey[i]);
    opened.fill(0);
    return same;
  } catch (error) {
    if (error instanceof WrongWordsError || error instanceof PhraseError)
      return false;
    throw error;
  }
}
