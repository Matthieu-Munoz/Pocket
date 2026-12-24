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
/** A whole date or time, `23/12`, `23/12/26`, `14h30`: no part of an amount. */
const DATE_OR_TIME =
  /(?<![\d.,:/])\d{1,2}(?:\/\d{1,2}(?:\/(?:\d{4}|\d{2}))?|(?:h|:)\d{2}(?::\d{2})?)(?![\d/:]|[.,]\d)/gi;
/**
 * What may come before an amount with a space in it. _Facture 45 120,00 €_:
 * the invoice's number, or 45 120 €? Nobody can tell, so only the text's
 * start, or a word that names a sum, lets the space be a thousand's.
 */
const BEFORE_THOUSANDS =
  /(?:^|(?:^|[^A-Za-zÀ-ÿ\d])(?:de|pour|montant|total|somme|prix|solde|débit|crédit|payé|réglé)\s*:?)\s*[-+−(]?$/i;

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
  const read = note.replace(DATE_OR_TIME, "#");
  for (const match of read.matchAll(AMOUNT)) {
    const number = match[1] ?? match[2] ?? "";
    const spaced = match[2] !== undefined && /\d \d/.test(number);
    if (spaced && !BEFORE_THOUSANDS.test(read.slice(0, match.index)))
      return { amount: null, note };
    const cents = parseMoney(number);
    if (cents) found.add(cents);
  }
  const [only] = found;
  return { amount: found.size === 1 ? positive(only ?? 0) : null, note };
}

const positive = (cents: Cents): Cents | null => Math.abs(cents) || null;
