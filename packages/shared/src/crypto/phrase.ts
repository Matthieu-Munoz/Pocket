// The 12-word recovery phrase (BIP39, French list; design §6.1), with
// `@scure/bip39`. The list ships its accents decomposed (NFKD, as BIP39 hashes
// a phrase); the words this module hands out are composed (NFC), as a screen
// shows them, and every comparison folds accents and case first, so a word is
// typed with or without accents. The list is unique once folded and on its
// first four letters (phrase.test.ts checks it), so four letters name a word.
import { entropyToMnemonic, mnemonicToEntropy } from "@scure/bip39";
import { wordlist as french } from "@scure/bip39/wordlists/french.js";
import { type CryptoProvider, PhraseError } from "./types";

const WORDS = 12;
const ENTROPY_BYTES = 16;
const PREFIX = 4;

/** A word as compared: accents stripped, lower case, no surrounding spaces. */
export function foldWord(word: string): string {
  let out = "";
  for (const char of word.normalize("NFKD")) {
    if (!isCombiningMark(char)) out += char;
  }
  return out.toLowerCase().trim();
}

/** U+0300–U+036F, the combining marks NFKD splits French accents into. */
function isCombiningMark(char: string): boolean {
  const code = char.charCodeAt(0);
  return code >= 0x300 && code <= 0x36f;
}

/** The list as shown (NFC), folded, and indexed by folded word and by first four letters. */
const shown = french.map((w) => w.normalize("NFC"));
const folded = french.map(foldWord);
const byWord = new Map(folded.map((w, i) => [w, i]));
const byPrefix = new Map(folded.map((w, i) => [w.slice(0, PREFIX), i]));

/** The list index of a typed word (whole, or its first four letters or more), or null. */
function indexOf(typed: string): number | null {
  const word = foldWord(typed);
  const exact = byWord.get(word);
  if (exact !== undefined) return exact;
  if (word.length < PREFIX) return null;
  const i = byPrefix.get(word.slice(0, PREFIX));
  return i !== undefined && (folded[i] as string).startsWith(word) ? i : null;
}

/** 12 words of the French list from 128 random bits, checksum valid, composed (NFC) for display. */
export function newPhrase(p: CryptoProvider): string[] {
  const entropy = p.randomBytes(ENTROPY_BYTES);
  try {
    return entropyToMnemonic(entropy, french)
      .split(" ")
      .map((w) => w.normalize("NFC"));
  } finally {
    entropy.fill(0);
  }
}

/**
 * The 16 bytes of entropy of 12 words, typed with or without accents, in any
 * case, whole or from their first four letters. Throws `PhraseError`: the
 * index of the first word not in the list (or the first missing one), or no
 * index when every word is valid but the checksum fails or there are too
 * many. The message never holds a word.
 */
export function phraseEntropy(words: string[]): Uint8Array {
  const indices: number[] = [];
  for (let i = 0; i < Math.min(words.length, WORDS); i++) {
    const index = indexOf(words[i] as string);
    if (index === null) throw new PhraseError(i);
    indices.push(index);
  }
  if (words.length < WORDS) throw new PhraseError(words.length);
  if (words.length > WORDS) throw new PhraseError(null);
  try {
    return mnemonicToEntropy(indices.map((i) => french[i]).join(" "), french);
  } catch {
    throw new PhraseError(null);
  }
}

/**
 * The list's words (composed, NFC) starting with what was typed, accent- and
 * case-insensitive. From four letters there is at most one.
 */
export function matchWord(input: string): string[] {
  const typed = foldWord(input);
  if (typed === "") return [];
  if (typed.length >= PREFIX) {
    const i = indexOf(typed);
    return i === null ? [] : [shown[i] as string];
  }
  return shown.filter((_, i) => (folded[i] as string).startsWith(typed));
}
