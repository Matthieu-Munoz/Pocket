// Add's amount (pocket-components § Keypad, § Amount entry; patterns §
// Parsing French numbers). The amount is held as typed, without grouping:
// euros, then an optional comma and at most two decimals (`12`, `12,`,
// `12,4`). A sum, or an amount its next keys can still finish (`12+`,
// `1.234`), is held exactly as typed: the shared `readSum` says which. The
// keypad and the web input both build it; the cap for a transaction is
// 99 999,99 € (R28), narrower than the server's on purpose.
import {
  type Cents,
  hasTooManyDecimals,
  moneyDigits,
  NARROW_NBSP,
  NBSP,
  readSum,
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

/** Why a text is refused, in the words under the field. */
export function refusalMessage(text: string): string {
  const read = readAddAmount(text);
  return "error" in read ? read.error : SCHEMA_MESSAGES.amountMissing;
}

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

const SPACE = /^\s$/;
/** One amount in Pocket's own form, `1250,5`: what is grouped on screen. */
const PLAIN = /^\d*(?:,\d*)?$/;

/** A key of the keypad applied to the amount, or why it is refused. */
export function pressKey(raw: string, key: Key): AmountStep {
  if (key === "clear") return { raw: "" };
  if (key === "back") {
    if (raw === "") return { reject: "format" };
    const text = raw.slice(0, -1);
    const step = PLAIN.test(text) ? { raw: text } : typeAmount(text);
    return "raw" in step ? step : { raw: text };
  }
  // In a sum, the key goes on with its last term.
  const at = raw.lastIndexOf("+") + 1;
  const term = raw.slice(at).trimStart();
  const step = PLAIN.test(term)
    ? pressPlain(term, key)
    : typeAmount(term + key);
  if (at === 0 || "reject" in step) return step;
  return typeAmount(raw.slice(0, at) + step.raw);
}

function pressPlain(
  raw: string,
  key: Exclude<Key, "back" | "clear">,
): AmountStep {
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
 * A text read as the raw amount: digits, `,` and `.` (both the comma),
 * grouping spaces and a `€` ignored; a sum, or what more keys can still
 * finish, as it stands; or why it is refused.
 */
export function typeAmount(text: string): AmountStep {
  if (text.trim() === "") return { raw: "" };
  if (text === "," || text === ".") return { raw: "0," };
  const digits = moneyDigits(text);
  if (!digits) {
    // No amount here takes a sign.
    if (/[-−]/.test(text)) return { reject: "format" };
    const read = readSum(text);
    if (read.state === "refused") return { reject: "format" };
    if (read.cents !== null && read.cents > MAX_ENTRY_CENTS)
      return { reject: "max" };
    return { raw: text };
  }
  if (digits.negative) return { reject: "format" };
  const whole = digits.whole.replace(/^0+(?=\d)/, "");
  if (whole.length > MAX_WHOLE_DIGITS) return { reject: "max" };
  return {
    raw: digits.fraction === undefined ? whole : `${whole},${digits.fraction}`,
  };
}

/** `raw` on screen, and whether its comma was typed as a dot: `1.23` shows
 * `1,23`, and may still become `1.234,56`. */
export type Typing = { raw: string; dot: boolean };
export type TypingStep = (
  | Typing
  /** `text`: what was typed, whole, to keep on screen with why. */
  | { reject: Refusal; text: string }
) & {
  /** Put there in one go (a paste, a drop): refused, it changes nothing. */
  whole: boolean;
};
type Edit = Pick<InputEvent, "inputType" | "data"> & { isComposing?: boolean };

function inOneGo({ inputType, data, isComposing }: Edit): boolean {
  if (isComposing || inputType?.startsWith("delete")) return false;
  if (inputType === "insertCompositionText") return false;
  return inputType !== "insertText" || (data?.length ?? 0) > 1;
}

/** The field's text without the grouping it was given on screen. */
function ungrouped(text: string, edit: Edit, before: string): string {
  const typing =
    !inOneGo(edit) && !edit.isComposing && edit.data !== NARROW_NBSP;
  return typing && PLAIN.test(before) ? text.replaceAll(NARROW_NBSP, "") : text;
}

/**
 * The field's text after an edit. No key is ever dropped with what is left
 * joined up: `15-2,5` is refused whole, never read 152,5. What is put there
 * in one go must be an amount by itself; a key may only lead to one.
 */
export function readTyping(
  value: string,
  edit: Edit,
  before: Typing,
): TypingStep {
  const whole = inOneGo(edit);
  const text = ungrouped(value, edit, before.raw);
  const dotKey =
    edit.inputType === "insertText" && edit.data === "." && text.endsWith(".");
  const fresh =
    whole ||
    edit.data === "," ||
    !before.raw.includes(",") ||
    !text.includes(",");
  const dot = fresh ? dotKey : before.dot;
  let read = text;
  let step = typeAmount(text);
  if ("reject" in step && dot && PLAIN.test(before.raw)) {
    read = text.replace(",", ".");
    step = typeAmount(read);
  }
  if ("reject" in step) return { ...step, text: read, whole };
  if (whole && step.raw !== "" && rawCents(step.raw) === null)
    return { reject: "format", text, whole };
  // A space typed after an amount may start its next group (`12 500`), or
  // stand before a `+`: dropped, `12 5` would read 125.
  if (SPACE.test(edit.data ?? "") && PLAIN.test(step.raw) && /\d\s$/.test(text))
    return { raw: displayAmount(step.raw) + edit.data, dot: false, whole };
  return {
    raw: step.raw,
    dot:
      PLAIN.test(step.raw) &&
      step.raw.includes(",") &&
      (dot || /^\d*\.\d*$/.test(read)),
    whole,
  };
}

/** `readTyping` on the field itself, its caret kept through the regrouping. */
export function typeInField(
  field: HTMLInputElement,
  edit: InputEvent,
  before: Typing,
): TypingStep {
  const { value, selectionStart } = field;
  const step = readTyping(value, edit, before);
  const raw = ungrouped(value, edit, before.raw);
  if (step.whole || edit.isComposing || selectionStart === null) return step;
  const offset = ungrouped(
    value.slice(0, selectionStart),
    edit,
    before.raw,
  ).length;
  // Controlled inputs otherwise put the cursor at the end on regrouping.
  // Only restore it on the same focused value, after React has painted it.
  if (offset < raw.length) {
    const next = "raw" in step ? step.raw : step.text;
    const shown = "raw" in step ? displayAmount(next) : next;
    // Normalizing a leading zero or an initial comma changes the length
    // before the caret. Preserve the digits to its right.
    const normalized = Math.max(0, offset + next.length - raw.length);
    let pos = 0;
    for (let i = 0; i < normalized && pos < shown.length; pos++) {
      if (shown[pos] !== NARROW_NBSP) i++;
    }
    // Deleting only the separator must never delete an adjacent digit.
    // Move past it in the chosen direction so the next key can edit one.
    if (
      edit.inputType === "deleteContentForward" &&
      before.raw === raw &&
      shown[pos] === NARROW_NBSP
    )
      pos++;
    queueMicrotask(() => {
      if (document.activeElement === field && field.value === shown)
        field.setSelectionRange(pos, pos);
    });
  }
  return step;
}

/** The raw amount once the field is left: a sum gives way to its total. What
 * is worth nothing yet stays, for its message to be about it. */
export function settledAmount(raw: string): string {
  if (PLAIN.test(raw)) return raw;
  const cents = rawCents(raw);
  return cents === null ? raw : rawFromCents(cents);
}

/**
 * Whether the focus went on to something else: not to another window (a
 * receipt being read), nor away with a sheet that is closing.
 */
export function wasLeft(field: HTMLInputElement): boolean {
  if (document.activeElement === field || field.readOnly) return false;
  const dialog = field.closest("dialog");
  return (!dialog || dialog.open) && !field.closest("[inert]");
}

/** Whether Enter leaves the amount on screen: where it saves, what is typed
 * goes with the form as it stands. */
export function enterSettles(field: HTMLInputElement): boolean {
  // Its own elements, not what is inside it: Plan's editors have their
  // button outside, tied by `form`.
  const button = [...(field.form?.elements ?? [])].find(
    (el): el is HTMLButtonElement =>
      el instanceof HTMLButtonElement && el.type === "submit",
  );
  return !button || button.disabled;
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

/** The amount as shown while typing: grouped (`1 250,5`), never padded. A
 * sum shows as typed. */
export function displayAmount(raw: string): string {
  if (!PLAIN.test(raw)) return raw;
  const { whole, comma, dec } = parts(raw);
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, NARROW_NBSP);
  return comma ? `${grouped},${dec}` : grouped;
}

/** The raw amount in cents, a sum its total; null when it is worth nothing
 * yet. */
export function rawCents(raw: string): Cents | null {
  return readSum(raw).cents;
}

/** The amount to save, or the message under it (09-content § Errors). */
export function readAddAmount(
  raw: string,
): { cents: Cents } | { error: string } {
  if (raw.trim() === "") return { error: SCHEMA_MESSAGES.amountMissing };
  if (hasTooManyDecimals(raw)) {
    return { error: "Deux chiffres après la virgule au maximum" };
  }
  const cents = rawCents(raw);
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
      : prefill !== null && raw === ""
        ? spokenMoney(prefill, { planned: true })
        : "aucun";
  return `Montant${NBSP}: ${said}`;
}
