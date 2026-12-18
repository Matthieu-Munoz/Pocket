// The parse/format round trip behind MoneyField: the field holds text, the
// form holds integer cents (09-content § Errors for the messages).
import {
  type Cents,
  formatMoney,
  hasTooManyDecimals,
  MAX_CENTS,
  parseMoney,
} from "@pocket/shared";

/** Cents as editable text: `12,50`, `35`, `1234,56` (no grouping, no `€`: the field shows its suffix). */
export function formatMoneyInput(cents: Cents | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  const abs = Math.abs(cents);
  const euros = Math.floor(abs / 100);
  const rest = abs % 100;
  const text =
    rest === 0 ? `${euros}` : `${euros},${String(rest).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}

/**
 * The field's text once it is left (AS-25, RC30): the amount grouped as
 * read-only amounts are (`2 400`, `1 234,50`), with no `€` (the suffix
 * says it). What doesn't read as an amount stays as typed. On focus the
 * field shows the plain text again.
 */
export function restingMoneyText(text: string): string {
  if (hasTooManyDecimals(text)) return text;
  const cents = parseMoney(text);
  if (cents === null) return text;
  return formatMoney(cents, { centsMode: "hideZero" }).replace(/\s€$/, "");
}

export type MoneyInputOptions = {
  allowZero?: boolean;
  allowNegative?: boolean;
};

export type MoneyInputResult = { cents: Cents } | { error: string };

/** Reads the field's text: the cents, or the French message to show under the field. */
export function readMoneyInput(
  text: string,
  opts: MoneyInputOptions = {},
): MoneyInputResult {
  if (hasTooManyDecimals(text)) {
    return { error: "Deux chiffres après la virgule au maximum" };
  }
  const cents = parseMoney(text);
  if (cents === null) return { error: "Indique un montant" };
  if (Math.abs(cents) > MAX_CENTS) return { error: "Montant trop élevé" };
  if (cents < 0 && !opts.allowNegative) {
    return { error: "Le montant doit être supérieur à 0" };
  }
  if (cents === 0 && !opts.allowZero) {
    return { error: "Le montant doit être supérieur à 0" };
  }
  return { cents };
}
