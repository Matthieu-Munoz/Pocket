// Add's amount (pocket-components § Keypad, § Amount entry; patterns §
// Parsing French numbers). The amount is held as typed, without grouping:
// euros, then an optional comma and at most two decimals (`12`, `12,`,
// `12,4`). The keypad and the web input both build it; the cap for a
// transaction is 99 999,99 € (R28), narrower than the server's on purpose.
import {
  type Cents,
  hasTooManyDecimals,
  NARROW_NBSP,
  NBSP,
  parseMoney,
  SCHEMA_MESSAGES,
  spokenMoney,
} from "@pocket/shared";

/** 99 999,99 €: the most one transaction can be (R28). */
export const MAX_ENTRY_CENTS = 9_999_999;
/** Five digits before the comma at most. */
const MAX_WHOLE_DIGITS = 5;

/** The keypad helper shown once per session at the cap (09-content § Add). */
export const MAX_HELPER = `Montant maximum${NBSP}: 99${NARROW_NBSP}999,99${NBSP}€`;

/** Why a key or a keystroke was refused: the cap, or the shape of the amount. */
export type Refusal = "max" | "format";
export type AmountStep = { raw: string } | { reject: Refusal };

export type Key =
  | "0"
  | "1"
  | "2"
  | "3"
  | "4"
  | "5"
  | "6"
  | "7"
  | "8"
  | "9"
  | ","
  | "00"
  | "back"
  | "clear";

const RAW = /^(\d*)(?:,(\d*))?$/;

function parts(raw: string): { whole: string; comma: boolean; dec: string } {
  const comma = raw.includes(",");
  const [whole = "", dec = ""] = raw.split(",");
  return { whole, comma, dec };
}

/** A key of the keypad applied to the amount, or why it is refused. */
export function pressKey(raw: string, key: Key): AmountStep {
  if (key === "clear") return { raw: "" };
  if (key === "back") {
    return raw === "" ? { reject: "format" } : { raw: raw.slice(0, -1) };
  }
  const { whole, comma, dec } = parts(raw);
  if (key === ",") {
    if (comma) return { reject: "format" };
    return { raw: whole === "" ? "0," : `${raw},` };
  }
  if (key === "00") {
    if (raw === "") return { reject: "format" };
    if (whole === "0" && !comma) return { reject: "format" };
    const room = comma ? 2 - dec.length : MAX_WHOLE_DIGITS - whole.length;
    const zeros = Math.min(2, room);
    if (zeros <= 0) return { reject: comma ? "format" : "max" };
    return { raw: raw + "0".repeat(zeros) };
  }
  // A digit.
  if (comma) {
    if (dec.length >= 2) return { reject: "format" };
    return { raw: raw + key };
  }
  if (whole === "") return key === "0" ? { reject: "format" } : { raw: key };
  if (whole === "0") return key === "0" ? { reject: "format" } : { raw: key };
  if (whole.length >= MAX_WHOLE_DIGITS) return { reject: "max" };
  return { raw: raw + key };
}

/** Cents as the raw amount (`1290` → `12,9`; whole euros without a comma). */
export function rawFromCents(cents: Cents): string {
  const euros = Math.floor(cents / 100);
  const rest = cents % 100;
  if (rest === 0) return String(euros);
  return `${euros},${String(rest).padStart(2, "0").replace(/0$/, "")}`;
}

/**
 * What the web input now holds, read as the raw amount: digits, `,` and `.`
 * (both the comma), grouping spaces and a `€` ignored; or why it is refused
 * (the input then keeps its previous value). A paste in another format
 * (`1.234,56`) goes through the shared parser.
 */
export function typeAmount(text: string): AmountStep {
  let cleaned = text.replace(/[\s  ]/g, "").replace(/€$/, "");
  // Two different separators: the last one is the decimal separator and the
  // other must group digits by three (`1.234,56`, `1,234.56`).
  const dot = cleaned.lastIndexOf(".");
  const comma = cleaned.lastIndexOf(",");
  if (dot !== -1 && comma !== -1) {
    const decimal = dot > comma ? "." : ",";
    const group = decimal === "." ? "," : ".";
    const [whole = "", dec = ""] = cleaned.split(decimal);
    if (!/^\d{1,3}(?:[.,]\d{3})*$/.test(whole) || whole.includes(decimal)) {
      return { reject: "format" };
    }
    cleaned = `${whole.split(group).join("")},${dec}`;
  }
  cleaned = cleaned.replace(".", ",");
  const match = RAW.exec(cleaned);
  if (match) {
    const whole = (match[1] ?? "").replace(/^0+(?=\d)/, "");
    const dec = match[2];
    if (dec !== undefined && dec.length > 2) return { reject: "format" };
    if (whole.length > MAX_WHOLE_DIGITS) return { reject: "max" };
    if (dec === undefined) return { raw: whole };
    return { raw: `${whole === "" ? "0" : whole},${dec}` };
  }
  if (hasTooManyDecimals(text)) return { reject: "format" };
  const cents = parseMoney(text);
  if (cents === null || cents < 0) return { reject: "format" };
  if (cents > MAX_ENTRY_CENTS) return { reject: "max" };
  return { raw: rawFromCents(cents) };
}

/** The amount as shown while typing: grouped (`1 250,5`), never padded. */
export function displayAmount(raw: string): string {
  const { whole, comma, dec } = parts(raw);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, NARROW_NBSP);
  return comma ? `${grouped},${dec}` : grouped;
}

/** The raw amount in cents; null when empty. */
export function rawCents(raw: string): Cents | null {
  if (raw === "") return null;
  return parseMoney(raw);
}

/** The amount to save, or the message under it (09-content § Errors). */
export function readAddAmount(
  raw: string,
): { cents: Cents } | { error: string } {
  if (raw.trim() === "") return { error: SCHEMA_MESSAGES.amountMissing };
  if (hasTooManyDecimals(raw)) {
    return { error: "Deux chiffres après la virgule au maximum" };
  }
  const cents = parseMoney(raw);
  if (cents === null) return { error: SCHEMA_MESSAGES.amountMissing };
  if (cents <= 0) return { error: SCHEMA_MESSAGES.amountNotPositive };
  if (cents > MAX_ENTRY_CENTS) return { error: SCHEMA_MESSAGES.amountTooLarge };
  return { cents };
}

/**
 * The amount's spoken label: _Montant : 42 euros 50_, _Montant : aucun_,
 * _Montant : 68 euros prévus_ for a planned amount waiting in pencil.
 */
export function amountLabel(raw: string, prefill: Cents | null): string {
  const cents = rawCents(raw);
  const said =
    cents !== null
      ? spokenMoney(cents)
      : prefill !== null
        ? spokenMoney(prefill, { planned: true })
        : "aucun";
  return `Montant${NBSP}: ${said}`;
}
