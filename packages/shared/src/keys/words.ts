// The 12 words on screen (docs/design/screens/recovery-phrase.md, pairing.md
// § J’ai mes 12 mots): which three to ask back, whether a typed word is the
// one asked, which typed words aren't in the list, and the kit's masked
// address. A word is accepted with or without accents, in any case, whole or
// from its first four letters (`matchWord`, the French list is unique on
// four letters once accents are stripped). Nothing here logs a word.
import { foldWord, matchWord } from "../crypto/phrase";

export const PHRASE_LENGTH = 12;
/** How many words the verify step asks back. */
export const VERIFY_COUNT = 3;

/**
 * Three distinct positions (0-based) of the 12, in ascending order.
 * `randomInt(n)` answers an integer in [0, n).
 */
export function verifyPositions(randomInt: (n: number) => number): number[] {
  const left = Array.from({ length: PHRASE_LENGTH }, (_, i) => i);
  const picked: number[] = [];
  while (picked.length < VERIFY_COUNT) {
    const at = Math.abs(Math.trunc(randomInt(left.length))) % left.length;
    picked.push(left.splice(at, 1)[0] as number);
  }
  return picked.sort((a, b) => a - b);
}

/** A word as the screens show it: the list's decomposed accents composed (NFC). */
export function shownWord(word: string): string {
  return word.normalize("NFC");
}

/**
 * The list's word a typed one stands for (composed, NFC): the whole word, with
 * or without accents, or its first four letters or more; null otherwise.
 */
export function resolveWord(typed: string): string | null {
  const folded = foldWord(typed);
  if (folded === "") return null;
  const found = matchWord(typed);
  if (found.length === 1) {
    const only = found[0] as string;
    if (folded.length >= 4 || foldWord(only) === folded) return only;
    return null;
  }
  // Fewer than four letters: only a whole word counts.
  return found.find((w) => foldWord(w) === folded) ?? null;
}

export type VerifyMark = "ok" | "wrong";

/**
 * The verify step's marks (_Vérifier_ checks the three at once): `ok` when the
 * typed word stands for the phrase's word at that position, `wrong` otherwise
 * (an empty field included).
 */
export function checkVerifyWords(
  phrase: readonly string[],
  positions: readonly number[],
  typed: readonly string[],
): VerifyMark[] {
  return positions.map((position, i) => {
    const expected = phrase[position];
    const word = resolveWord(typed[i] ?? "");
    return expected !== undefined &&
      word !== null &&
      foldWord(word) === foldWord(expected)
      ? "ok"
      : "wrong";
  });
}

/**
 * _J’ai mes 12 mots_: for each field, the text typed when it isn't a word of
 * the list (_« abeil » n’est pas dans la liste._), null when it is one or is
 * still empty.
 */
export function wordEntryErrors(typed: readonly string[]): (string | null)[] {
  return typed.map((t) =>
    t.trim() === "" || resolveWord(t) !== null ? null : t.trim(),
  );
}

/** The kit's address: masked after its first letter (_m•••@gmail.com_). */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at <= 0) return "•••";
  return `${email.slice(0, 1)}•••${email.slice(at)}`;
}
