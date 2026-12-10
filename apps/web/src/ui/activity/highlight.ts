// Search highlights (patterns § Results): the matched characters in a row's
// text, case and accents ignored exactly as the server matches them
// (`searchKey`), and an amount the query reads as. Pure.
import { amountQuery, type Cents, searchKey } from "@pocket/shared";

/** Splits text into what a reader sees as one character (an emoji and its selector, a letter and its accent). */
const graphemes = new Intl.Segmenter("fr", { granularity: "grapheme" });

/**
 * [start, end) ranges of `text` (original indices) that match `query`. A
 * range always starts and ends between graphemes: a highlight never cuts an
 * emoji (or a letter and its accent) in two.
 */
export function matchRanges(text: string, query: string): [number, number][] {
  const needle = searchKey(query);
  if (needle === "") return [];
  // Fold one grapheme at a time, remembering which grapheme each folded
  // character came from (œ folds to two).
  let folded = "";
  const origin: { start: number; end: number }[] = [];
  for (const { segment, index } of graphemes.segment(text)) {
    const key = searchKey(segment);
    folded += key;
    const from = { start: index, end: index + segment.length };
    for (let k = 0; k < key.length; k++) origin.push(from);
  }
  const ranges: [number, number][] = [];
  let from = 0;
  for (;;) {
    const at = folded.indexOf(needle, from);
    if (at < 0) break;
    const end = at + needle.length;
    const range: [number, number] = [
      origin[at]?.start ?? 0,
      origin[end - 1]?.end ?? 0,
    ];
    // Two matches in one grapheme make one range.
    const last = ranges.at(-1);
    if (last && range[0] < last[1]) last[1] = Math.max(last[1], range[1]);
    else ranges.push(range);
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
