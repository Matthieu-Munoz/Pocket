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

const SPACES = /[\s  ]/g;
const AMOUNT = /^(\d*)(?:[.,](\d*))?$/;
/** `1 234`, `12 345 678`, optionally signed: groups of three after the first. */
const THOUSANDS = /^[-\u2212]?\d{1,3}(?:\s\d{3})*$/;

/**
 * Reads what someone typed: `12,5`, `12.50`, `1 234,56`, `1234`, `35 €`, a
 * leading `-` or `−`. Null when empty, invalid, or more than 2 decimals.
 */
export function parseMoney(input: string): Cents | null {
  let text = input.trim();
  if (text.endsWith("€")) text = text.slice(0, -1).trimEnd();
  // Spaces only as thousands separators (`1 234 567`): a space anywhere else
  // is a typo, likely for the decimal comma (`12 5`), and must not silently
  // become an amount 100 times larger.
  const wholePart = text.split(/[.,]/)[0] ?? "";
  if (/\s/.test(wholePart) && !THOUSANDS.test(wholePart)) return null;
  if (/[.,].*\s/.test(text)) return null;
  text = text.replace(SPACES, "");
  let negative = false;
  if (text.startsWith("-") || text.startsWith(MINUS)) {
    negative = true;
    text = text.slice(1);
  }
  const match = AMOUNT.exec(text);
  if (!match) return null;
  const whole = match[1] ?? "";
  const fraction = match[2] ?? "";
  if (whole === "" && fraction === "") return null;
  if (fraction.length > 2) return null;
  const cents =
    Number(whole || "0") * 100 + Number(fraction.padEnd(2, "0") || "0");
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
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
