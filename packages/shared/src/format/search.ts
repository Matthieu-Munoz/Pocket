// Search the way people type (docs/design/patterns.md § Search and filter):
// case and accents ignored, and amounts read with the French parser. The
// server's SQL (`translate(…)`) and the phone's offline search both fold text
// with SEARCH_FOLD, so a query finds the same rows on both.
import type { Cents } from "../money";
import { parseMoney } from "./money";

/**
 * Lower-case characters and what they fold to. Upper-case forms fold the
 * same way (searchKey lower-cases first; the server translates both cases).
 */
export const SEARCH_FOLD: readonly (readonly [string, string])[] = [
  ["à", "a"],
  ["â", "a"],
  ["ä", "a"],
  ["é", "e"],
  ["è", "e"],
  ["ê", "e"],
  ["ë", "e"],
  ["î", "i"],
  ["ï", "i"],
  ["ô", "o"],
  ["ö", "o"],
  ["ù", "u"],
  ["û", "u"],
  ["ü", "u"],
  ["ÿ", "y"],
  ["ç", "c"],
  ["œ", "oe"],
  ["æ", "ae"],
];

const FOLD = new Map(SEARCH_FOLD);
const FOLDABLE = new RegExp(`[${SEARCH_FOLD.map(([c]) => c).join("")}]`, "g");

/**
 * `Vétérinaire` → `veterinaire`, `ŒUF` → `oeuf`: lower case, French accents
 * removed. Composed first (NFC), so `e` + U+0301 folds like `é`.
 */
export function searchKey(text: string): string {
  return text
    .normalize("NFC")
    .toLowerCase()
    .replace(FOLDABLE, (c) => FOLD.get(c) ?? c);
}

/**
 * The amounts a query means, in cents: `12,90` or `12.90` exactly 12,90 €,
 * `12` every amount from 12,00 € to 12,99 €. Null when it isn't an amount.
 */
export function amountQuery(q: string): { min: Cents; max: Cents } | null {
  const text = q.trim();
  if (text === "") return null;
  const cents = parseMoney(text);
  if (cents === null) return null;
  const abs = Math.abs(cents);
  return /[.,]\d/.test(text)
    ? { min: abs, max: abs }
    : { min: abs, max: abs + 99 };
}
