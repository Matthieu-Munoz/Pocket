// A text shared to Pocket from a bank's message or a receipt (Android's
// _Partager_): what Add opens with. A guess the person sees and corrects:
// with two amounts in it (the purchase and the balance left), none is taken.
import type { Cents } from "../money";
import { parseMoney } from "./money";

/** `1 234,56`, `1.234,56`, `12,90`, `12`; not the end of a longer number. */
const NUMBER =
  "(?<![\\d.,])(?:\\d{1,3}(?:[ \\u00a0\\u202f.,]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)(?![\\d]|[.,]\\d)";
const SPACE = "[ \\u00a0\\u202f]?";
const AMOUNT = new RegExp(
  `(?:€|\\bEUR)${SPACE}(${NUMBER})|(${NUMBER})${SPACE}(?:€|EUR(?![A-Za-z])|euros?(?![A-Za-zÀ-ÿ]))`,
  "gi",
);
/** _le 15 120,00 €_: the day, or 15 120 €? Nobody can tell. */
const AFTER_A_DAY = /(?:^|[^A-Za-zÀ-ÿ])(?:le|au|du|cb|carte)\s+$/i;

export type SharedPurchase = {
  /** The one amount the text names, positive; null with none, or several. */
  amount: Cents | null;
  /** The text on one line; empty when it was only the amount. */
  note: string;
};

export function sharedPurchase(text: string): SharedPurchase {
  const note = text.replace(/\s+/g, " ").trim();
  const alone = parseMoney(note);
  if (alone !== null) return { amount: positive(alone), note: "" };
  const found = new Set<Cents>();
  for (const match of note.matchAll(AMOUNT)) {
    const number = match[1] ?? match[2] ?? "";
    const before = note.slice(0, match.index);
    if (/\d \d/.test(number) && AFTER_A_DAY.test(before))
      return { amount: null, note };
    const cents = parseMoney(number);
    if (cents) found.add(cents);
  }
  const [only] = found;
  return { amount: found.size === 1 ? positive(only ?? 0) : null, note };
}

const positive = (cents: Cents): Cents | null => Math.abs(cents) || null;
