// Search highlights (patterns § Results): the matched characters in a row's
// text, case and accents ignored exactly as the server matches them
// (`searchKey`), and an amount the query reads as. Pure.
import { amountQuery, type Cents, searchKey } from "@pocket/shared";

/** [start, end) ranges of `text` (original indices) that match `query`. */
export function matchRanges(text: string, query: string): [number, number][] {
  const needle = searchKey(query);
  if (needle === "") return [];
  // Fold one character at a time, remembering where each folded character
  // came from (œ folds to two).
  let folded = "";
  const origin: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const key = searchKey(text.charAt(i));
    folded += key;
    for (let k = 0; k < key.length; k++) origin.push(i);
  }
  const ranges: [number, number][] = [];
  let from = 0;
  for (;;) {
    const at = folded.indexOf(needle, from);
    if (at < 0) break;
    const end = at + needle.length;
    ranges.push([origin[at] ?? 0, (origin[end - 1] ?? 0) + 1]);
    from = end;
  }
  return ranges;
}

export type TextPart = { text: string; match: boolean };

/** `text` cut into plain and matched parts, in order. */
export function splitMatches(text: string, query: string): TextPart[] {
  const parts: TextPart[] = [];
  let at = 0;
  for (const [start, end] of matchRanges(text, query)) {
    if (start > at) parts.push({ text: text.slice(at, start), match: false });
    parts.push({ text: text.slice(start, end), match: true });
    at = end;
  }
  if (at < text.length || parts.length === 0) {
    parts.push({ text: text.slice(at), match: false });
  }
  return parts;
}

/** True when the query reads as an amount that matches `cents` (sign ignored). */
export function amountMatches(cents: Cents, query: string): boolean {
  const range = amountQuery(query);
  if (!range) return false;
  const abs = Math.abs(cents);
  return abs >= range.min && abs <= range.max;
}
