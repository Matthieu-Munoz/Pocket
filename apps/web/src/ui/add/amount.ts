// Add's amount (pocket-components § Keypad, § Amount entry; patterns §
// Parsing French numbers). The amount is held as typed, without grouping:
// euros, then an optional comma and at most two decimals (`12`, `12,`,
// `12,4`). The keypad and the web input both build it; the cap for a
// transaction is 99 999,99 € (R28), narrower than the server's on purpose.
import {
  type Cents,
  hasTooManyDecimals,
  moneyDigits,
  NARROW_NBSP,
  NBSP,
  parseMoney,
  SCHEMA_MESSAGES,
  spokenMoney,
} from "@pocket/shared";

import type { ClipboardEvent, DragEvent } from "react";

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

/** Cents as the raw amount (`1290` → `12,90`; whole euros without a comma). */
export function rawFromCents(cents: Cents): string {
  const euros = Math.floor(cents / 100);
  const rest = cents % 100;
  if (rest === 0) return String(euros);
  return `${euros},${String(rest).padStart(2, "0")}`;
}

/**
 * What the web input now holds, read as the raw amount: digits, `,` and `.`
 * (both the comma), grouping spaces and a `€` ignored; or why it is refused
 * (the input then keeps its previous value). A paste in another format
 * (`1.234,56`) goes through the shared parser.
 */
export function typeAmount(text: string): AmountStep {
  if (text === "") return { raw: "" };
  if (text === "," || text === ".") return { raw: "0," };
  const digits = moneyDigits(text);
  if (!digits || digits.negative) return { reject: "format" };
  const whole = digits.whole.replace(/^0+(?=\d)/, "");
  if (whole.length > MAX_WHOLE_DIGITS) return { reject: "max" };
  return {
    raw: digits.fraction === undefined ? whole : `${whole},${digits.fraction}`,
  };
}

/** Remove only our own live grouping while editing an existing number.
 * Replacements, including paste, must supply well-formed groups. */
export function editedAmount(
  field: HTMLInputElement,
  input: InputEvent,
  previous: string,
) {
  const { value, selectionStart } = field;
  const deleting = input.inputType?.startsWith("delete");
  const editing =
    deleting ||
    (input.inputType === "insertText" &&
      input.data?.length === 1 &&
      input.data !== NARROW_NBSP);
  if (!editing || input.isComposing || selectionStart === null) return value;
  const raw = value.replaceAll(NARROW_NBSP, "");
  const offset = value
    .slice(0, selectionStart)
    .replaceAll(NARROW_NBSP, "").length;
  // Controlled inputs otherwise put the cursor at the end on regrouping.
  // Only restore it on the same focused value, after React has painted it.
  if (offset < raw.length) {
    const step = typeAmount(raw);
    if ("reject" in step) return raw;
    const shown = displayAmount(step.raw);
    // Normalizing a leading zero or an initial comma changes the length
    // before the caret. Preserve the digits to its right.
    const normalized = Math.max(0, offset + step.raw.length - raw.length);
    let pos = 0;
    for (let i = 0; i < normalized && pos < shown.length; pos++) {
      if (shown[pos] !== NARROW_NBSP) i++;
    }
    // Deleting only the separator must never delete an adjacent digit.
    // Move past it in the chosen direction so the next key can edit one.
    if (
      input.inputType === "deleteContentForward" &&
      previous === raw &&
      shown[pos] === NARROW_NBSP
    )
      pos++;
    queueMicrotask(() => {
      if (document.activeElement === field && field.value === shown)
        field.setSelectionRange(pos, pos);
    });
  }
  return raw;
}

/** Single-line inputs strip line breaks before onChange, merging amounts. */
export function preventJoinedAmounts(
  reject: () => void,
  handlers?: {
    onPaste?: (event: ClipboardEvent<HTMLInputElement>) => void;
    onDrop?: (event: DragEvent<HTMLInputElement>) => void;
  },
) {
  function check(
    event: ClipboardEvent<HTMLInputElement> | DragEvent<HTMLInputElement>,
    data: DataTransfer,
  ) {
    if (
      event.defaultPrevented ||
      event.currentTarget.readOnly ||
      event.currentTarget.disabled
    )
      return;
    if (/[\r\n]/.test(data.getData("text/plain").trim())) {
      event.preventDefault();
      reject();
    }
  }
  return {
    onPaste(event: ClipboardEvent<HTMLInputElement>) {
      handlers?.onPaste?.(event);
      check(event, event.clipboardData);
    },
    onDrop(event: DragEvent<HTMLInputElement>) {
      handlers?.onDrop?.(event);
      check(event, event.dataTransfer);
    },
  };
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
