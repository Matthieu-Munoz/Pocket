// The 12 words on screen (docs/design/screens/recovery-phrase.md, pairing.md
// § J’ai mes 12 mots): how a word is shown, which of the list's a typed one
// stands for, which typed words aren't in the list, and the kit's masked
// address. A word is accepted with or without accents, in any case, whole or
// from its first four letters (`matchWord`, the French list is unique on
// four letters once accents are stripped). Several words pasted at once fill
// the fields from there on; no word is ever offered to copy. Nothing here
// logs a word.
import { foldWord, matchWord } from "../crypto/phrase";
import { notInList } from "./copy";

/**
 * A field left blank (09-content § Keys, the entry's hint, its second
 * sentence): it has no sentence of its own yet.
 */
export const BLANK_WORD = "Les 4 premières lettres suffisent.";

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

/**
 * _J’ai mes 12 mots_: what each field in error says, null when it holds a
 * word of the list: _« abeil » n’est pas dans la liste._, or `BLANK_WORD`
 * for a field left blank.
 */
export function wordEntryErrors(typed: readonly string[]): (string | null)[] {
  return typed.map((t) => {
    if (t.trim() === "") return BLANK_WORD;
    return resolveWord(t) === null ? notInList(t.trim()) : null;
  });
}

/** A field as it is left: its word completed (_abei_ → _abeille_), or as typed. */
export function completeWord(typed: string): string {
  return resolveWord(typed) ?? typed;
}

/** The words in a text; numbers and separators (_1. abri, 2. zinc_) don't count. */
const wordsIn = (text: string): string[] =>
  text.normalize("NFC").match(/[\p{L}\p{M}]+/gu) ?? [];

/**
 * Several words pasted into the field at `from` fill the fields from there
 * on, each completed; what is past the last field is left out. Null for one
 * word or none: the field takes the text itself.
 */
export function pasteWords(
  typed: readonly string[],
  from: number,
  text: string,
): string[] | null {
  const words = wordsIn(text);
  if (words.length < 2) return null;
  return typed.map((value, i) => {
    const word = words[i - from];
    return i < from || word === undefined ? value : completeWord(word);
  });
}

/** The text between what `before` and `after` share at their start and end. */
function insertedText(before: string, after: string): string {
  let start = 0;
  while (start < before.length && before[start] === after[start]) start++;
  let end = 0;
  while (
    end < before.length - start &&
    before[before.length - 1 - end] === after[after.length - 1 - end]
  )
    end++;
  return after.slice(start, Math.max(start, after.length - end));
}

/**
 * `pasteWords` for Android, whose fields say their new text (`after`), not
 * what was pasted. Several words at once are a paste, and the field's whole
 * new text fills the fields: what the change added can miss the letters a
 * replaced word shares with the pasted ones. The added text counts only when
 * it alone is all words of the list, as many: letters already there were
 * stuck to a pasted word (_ab|abeille zeste_). Null when no paste is seen.
 */
export function pasteOver(
  typed: readonly string[],
  from: number,
  after: string,
): string[] | null {
  const added = wordsIn(insertedText(typed[from] ?? "", after));
  if (added.length < 2) return null;
  const whole = wordsIn(after);
  const known = (words: string[]) =>
    words.every((word) => resolveWord(word) !== null);
  const stuck = added.length === whole.length && !known(whole) && known(added);
  // The whole phrase after a word already there: its last word would be lost.
  const over = whole.length > typed.length - from && known(added);
  return pasteWords(typed, from, (stuck || over ? added : whole).join(" "));
}

/** The kit's address: masked after its first letter (_m•••@gmail.com_). */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at <= 0) return "•••";
  return `${email.slice(0, 1)}•••${email.slice(at)}`;
}
