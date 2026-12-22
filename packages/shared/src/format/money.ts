// French money formatting and parsing (docs/design/03-typography.md § Money,
import { plural } from "./words";
// pocket-components.md § Money, 10-accessibility.md § Money). Strings are
// built from digits, not from Intl currency output, which differs across ICU
// versions (the server, browsers and Hermes would disagree on spaces).
//
// This module owns the money helpers; `src/money.ts` re-exports them under
// their historical path (one direction only, no import cycle).

/**
 * Money is always stored and computed as an integer number of minor units
 * (cents). Never use floats for amounts.
 */
export type Cents = number;

export function toCents(amount: number): Cents {
  return Math.round(amount * 100);
}

export function fromCents(cents: Cents): number {
  return cents / 100;
}

/** Thousands separator: narrow no-break space. */
export const NARROW_NBSP = " ";
/** Before €: no-break space. */
export const NBSP = " ";
/** The real minus sign. */
export const MINUS = "−";

/**
 * How an amount is signed (pocket-components § Money, Sign modes). Amounts
 * come in signed as money moves: negative is money out, positive money in.
 * - `negativeOnly` (default): − only below zero (margins, the hero, balances);
 * - `ledger`: − out, + in (account history, adjustments);
 * - `spending`: money out unsigned, money in with + (Activity, day totals);
 * - `none`: never signed (plan amounts, targets).
 * Zero is never signed.
 */
export type SignMode = "spending" | "ledger" | "negativeOnly" | "none";

/**
 * How cents show (pocket-components § Money, Cents modes):
 * - `always`: the default for real amounts (`35,00 €`);
 * - `hideZero` (the formatter's default): drops `,00` only, the default for
 *   planned amounts (`35 €`, `116,67 €`);
 * - `euro`: rounded to the euro, no `€` (`1 235`); the year grid and charts
 *   only, where the column or axis says _€_.
 */
export type CentsMode = "always" | "hideZero" | "euro";

export type MoneyFormatOptions = {
  sign?: SignMode;
  centsMode?: CentsMode;
};

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, NARROW_NBSP);
}

/** Which sign an amount shows: `-`, `+` or none. */
function signOf(cents: Cents, sign: SignMode): "-" | "+" | "" {
  if (cents < 0) return sign === "ledger" || sign === "negativeOnly" ? "-" : "";
  if (cents > 0) return sign === "ledger" || sign === "spending" ? "+" : "";
  return "";
}

function signPrefix(cents: Cents, sign: SignMode): string {
  const s = signOf(cents, sign);
  return s === "-" ? MINUS : s;
}

/** `1 234,56 €`, `−12 €`, `+18 €` (French typography, integer cents in). */
export function formatMoney(
  cents: Cents,
  opts: MoneyFormatOptions = {},
): string {
  const { sign = "negativeOnly", centsMode = "hideZero" } = opts;
  if (centsMode === "euro") {
    const euros = Math.round(Math.abs(cents) / 100);
    return `${signPrefix(euros === 0 ? 0 : cents, sign)}${groupThousands(String(euros))}`;
  }
  const abs = Math.abs(cents);
  const euros = Math.floor(abs / 100);
  const rest = abs % 100;
  const fraction =
    rest === 0 && centsMode === "hideZero"
      ? ""
      : `,${String(rest).padStart(2, "0")}`;
  return `${signPrefix(cents, sign)}${groupThousands(String(euros))}${fraction}${NBSP}€`;
}

const SPACES = /[ \u00a0\u202f]/g;

/**
 * The editable digits of one amount. Keep the fractional text, including a
 * trailing comma and any final zero. Never join spreadsheet rows or cells.
 */
export function moneyDigits(input: string) {
  let text = input.trim();
  if (text.startsWith("€")) text = text.slice(1).trimStart();
  else if (text.endsWith("€")) text = text.slice(0, -1).trimEnd();

  const negative = text.startsWith("-") || text.startsWith(MINUS);
  if (negative) text = text.slice(1);

  // The final separator is decimal. Any earlier punctuation must be
  // the other separator and group *every* thousands block consistently.
  const at = Math.max(text.lastIndexOf("."), text.lastIndexOf(","));
  let whole = at < 0 ? text : text.slice(0, at);
  const fraction = at < 0 ? undefined : text.slice(at + 1);
  if (fraction !== undefined && !/^\d{0,2}$/.test(fraction)) return null;
  if (!whole && !fraction) return null;
  if (!/^\d*$/.test(whole)) {
    if (/^\d{1,3}(?:[ \u00a0\u202f]\d{3})+$/.test(whole)) {
      whole = whole.replace(SPACES, "");
    } else if (text[at] === "," && /^\d{1,3}(?:\.\d{3})+$/.test(whole)) {
      whole = whole.replaceAll(".", "");
    } else if (text[at] === "." && /^\d{1,3}(?:,\d{3})+$/.test(whole)) {
      whole = whole.replaceAll(",", "");
    } else return null;
  }
  return { whole: whole || "0", fraction, negative };
}

/** Read one amount in integer cents. Reject malformed or unsafe amounts. */
export function parseMoney(input: string): Cents | null {
  const digits = moneyDigits(input);
  if (!digits) return null;
  const cents =
    Number(digits.whole) * 100 + Number(digits.fraction?.padEnd(2, "0") ?? 0);
  if (!Number.isSafeInteger(cents)) return null;
  return digits.negative ? -cents : cents;
}

/** True when `input` has more than two digits after the decimal separator (_Deux chiffres après la virgule au maximum_). */
export function hasTooManyDecimals(input: string): boolean {
  return /[.,]\d{3,}\s*€?\s*$/.test(input.replace(SPACES, ""));
}

export type SpokenMoneyOptions = {
  /** Adds _prévus_ (planned amounts: the slant is invisible to a screen reader). */
  planned?: boolean;
  /** Says _moins_ and _plus_ where the sign mode shows − and +. */
  sign?: SignMode;
  /** `euro` says the rounded euros, as shown. Other modes speak the exact value. */
  centsMode?: CentsMode;
};

/**
 * The amount as a screen reader should say it (10-accessibility § Money):
 * `1234 euros 56`, `moins 48 euros`, `50 centimes`, `35 euros prévus`.
 * Digits carry no group separator, so the number is read as one.
 */
export function spokenMoney(
  cents: Cents,
  opts: SpokenMoneyOptions = {},
): string {
  const { planned = false, sign = "negativeOnly", centsMode } = opts;
  if (centsMode === "euro") {
    const rounded = Math.round(Math.abs(cents) / 100);
    return spokenMoney((cents < 0 ? -rounded : rounded) * 100, {
      planned,
      sign,
    });
  }
  const abs = Math.abs(cents);
  const euros = Math.floor(abs / 100);
  const rest = abs % 100;
  let words: string;
  let many: boolean;
  if (euros === 0 && rest > 0) {
    words = `${rest} ${plural(rest, "centime")}`;
    many = rest > 1;
  } else {
    words = `${euros} ${plural(euros, "euro")}`;
    many = euros > 1;
    if (rest > 0) {
      words += ` ${String(rest).padStart(2, "0")}`;
      many = true;
    }
  }
  const shown = signOf(cents, sign);
  const prefix = shown === "-" ? "moins " : shown === "+" ? "plus " : "";
  const suffix = planned ? (many ? " prévus" : " prévu") : "";
  return `${prefix}${words}${suffix}`;
}
