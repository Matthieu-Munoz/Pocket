// French money formatting and parsing (docs/design/03-typography.md § Money,
// pocket-components.md § Money, 10-accessibility.md § Money). Strings are
// built from digits, not from Intl currency output, which differs across ICU
// versions (the server, browsers and Hermes would disagree on spaces).
import type { Cents } from "../money";

/** Thousands separator: narrow no-break space. */
export const NARROW_NBSP = " ";
/** Before €: no-break space. */
export const NBSP = " ";
/** The real minus sign. */
export const MINUS = "−";

export type MoneyFormatOptions = {
  /** `auto`: − only when negative. `always`: + for positive too. Zero is never signed. */
  sign?: "auto" | "always";
  /** `auto`: drop `,00` (planned amounts). `always`: keep it (real amounts). */
  decimals?: "auto" | "always";
};

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, NARROW_NBSP);
}

function signPrefix(cents: Cents, sign: "auto" | "always"): string {
  if (cents < 0) return MINUS;
  if (cents > 0 && sign === "always") return "+";
  return "";
}

/** `1 234,56 €`, `−12 €`, `+18 €` (French typography, integer cents in). */
export function formatMoney(
  cents: Cents,
  opts: MoneyFormatOptions = {},
): string {
  const { sign = "auto", decimals = "auto" } = opts;
  const abs = Math.abs(cents);
  const euros = Math.floor(abs / 100);
  const rest = abs % 100;
  const fraction =
    rest === 0 && decimals === "auto"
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
  /** `always` says _plus_ before a positive amount. */
  sign?: "auto" | "always";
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
  const { planned = false, sign = "auto" } = opts;
  const abs = Math.abs(cents);
  const euros = Math.floor(abs / 100);
  const rest = abs % 100;
  let words: string;
  let plural: boolean;
  if (euros === 0 && rest > 0) {
    words = `${rest} centime${rest > 1 ? "s" : ""}`;
    plural = rest > 1;
  } else {
    words = `${euros} euro${euros > 1 ? "s" : ""}`;
    plural = euros > 1;
    if (rest > 0) {
      words += ` ${rest}`;
      plural = true;
    }
  }
  const prefix =
    cents < 0 ? "moins " : cents > 0 && sign === "always" ? "plus " : "";
  const suffix = planned ? (plural ? " prévus" : " prévu") : "";
  return `${prefix}${words}${suffix}`;
}
