// The keypad's input rules (pocket-components § Keypad, § Amount entry;
// R28): the amount builds left to right as typed text (`12,4`), at most two
// decimals, at most 99 999,99 € for a transaction. Pure: the screen turns
// each outcome into a haptic (`KEYBOARD_TAP` on press, `REJECT` on a refused
// key) and the max helper. A sum has no key: pasted, it shows as it stands
// until the amount is left, and the shared `readSum` says its total.
import {
  type Cents,
  hasTooManyDecimals,
  NARROW_NBSP,
  NBSP,
  readSum,
  spokenMoney,
} from "@pocket/shared";
import { COPY } from "../copy";
import { amountInputText } from "../system/amount";
import { ADD_COPY } from "./copy";

export type Digit = "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";
export type KeypadKey = Digit | "," | "00" | "back" | "clear";

/** `ok`: applied; `reject`: refused (`REJECT`); `max`: refused by the cap (the helper may show). */
export type KeyOutcome = "ok" | "reject" | "max";
export type KeyResult = { text: string; outcome: KeyOutcome };

/** Five digits before the comma: 99 999,99 € at most (R28). */
export const MAX_INTEGER_DIGITS = 5;
export const MAX_DECIMALS = 2;
export const MAX_TRANSACTION_CENTS = 9_999_999;
/** The helper _Montant maximum : 99 999,99 €_ shows this long. */
export const MAX_HELPER_MS = 3000;

function split(text: string): { whole: string; fraction: string | null } {
  const i = text.indexOf(",");
  return i < 0
    ? { whole: text, fraction: null }
    : { whole: text.slice(0, i), fraction: text.slice(i + 1) };
}

export function pressKey(text: string, key: KeypadKey): KeyResult {
  const keep = (outcome: KeyOutcome): KeyResult => ({ text, outcome });
  const to = (next: string): KeyResult => ({ text: next, outcome: "ok" });
  if (key === "clear") return to("");
  if (key === "back")
    return text === "" ? keep("reject") : to(text.slice(0, -1));
  // In a sum, the key goes on with its last term.
  const at = text.lastIndexOf("+") + 1;
  if (at > 0) {
    const term = pressKey(text.slice(at), key);
    if (term.outcome !== "ok") return keep(term.outcome);
    const next = text.slice(0, at) + term.text;
    return (keypadCents(next) ?? 0) > MAX_TRANSACTION_CENTS
      ? keep("max")
      : to(next);
  }
  const { whole, fraction } = split(text);
  if (key === ",") {
    if (fraction !== null) return keep("reject");
    return to(text === "" ? "0," : `${text},`);
  }
  // Digits and 00.
  const zeros = key === "00";
  if (fraction !== null) {
    const room = MAX_DECIMALS - fraction.length;
    if (room <= 0) return keep("reject");
    return to(text + (zeros ? "0".repeat(room) : key));
  }
  if (whole === "" || whole === "0") {
    if (key === "0" || zeros) return keep("reject");
    return to(key);
  }
  const room = MAX_INTEGER_DIGITS - whole.length;
  if (room <= 0) return keep("max");
  return to(text + (zeros ? "0".repeat(Math.min(2, room)) : key));
}

/** Integer cents of the typed text, a sum its total; null when it is worth nothing yet. */
export function keypadCents(text: string): Cents | null {
  return readSum(text).cents;
}

/** What was copied as the amount's text, or why it can't be one. `signed`: a
 * bank balance, which can be 0 € or below. */
export function readPaste(
  copied: string,
  { signed = false }: { signed?: boolean } = {},
): { text: string } | { error: string } {
  const { cents } = readSum(copied);
  if (cents === null)
    return {
      error: hasTooManyDecimals(copied)
        ? COPY.field.amountDecimals
        : COPY.field.amountMissing,
    };
  if (Math.abs(cents) > MAX_TRANSACTION_CENTS)
    return { error: COPY.field.amountTooLarge };
  if (signed) return { text: amountInputText(cents) };
  if (cents <= 0) return { error: COPY.field.amountZero };
  // A sum keeps its terms, without the signs and spaces they came with.
  const sum = copied.replace(/[\s€]/g, "");
  return {
    text:
      sum.includes("+") && keypadCents(sum) === cents
        ? sum
        : amountInputText(cents),
  };
}

/**
 * What the unseen field over the figure holds at rest (`AmountCatcher`): one
 * character with no width, for a keyboard's backspace to have one to erase.
 */
export const CATCHER = "\u200b";
/** Two changes this close are two keys: nobody opens a menu as fast. */
const BURST_MS = 150;

/**
 * What a change of that field was: a keyboard's keys, as the keypad's own
 * (null: no key of the amount), or a paste. `last` is the text of the change
 * before: a second key can land before the field is emptied.
 */
export function caught(
  next: string,
  last: { text: string; at: number },
  now: number,
): { keys: readonly (KeypadKey | null)[] } | { pasted: string } {
  if (next === "" || next === CATCHER) return { keys: ["back"] };
  const burst =
    last.text.length > CATCHER.length &&
    next.length > last.text.length &&
    now - last.at < BURST_MS &&
    next.startsWith(last.text);
  const typed = burst
    ? next.slice(last.text.length)
    : next.replace(CATCHER, "");
  if (typed.length > 1) return { pasted: typed };
  if (typed === "." || typed === ",") return { keys: [","] };
  return { keys: [/^\d$/.test(typed) ? (typed as Digit) : null] };
}

/** As typed, French grouping and `€`: `1 250,5 €` (no zeros invented). */
export function typedAmountText(text: string): string {
  if (text.includes("+")) return `${text}${NBSP}€`;
  const { whole, fraction } = split(text);
  const grouped = (whole || "0").replace(/\B(?=(\d{3})+(?!\d))/g, NARROW_NBSP);
  return `${grouped}${fraction === null ? "" : `,${fraction}`}${NBSP}€`;
}

/** TalkBack's label for the amount entry: _Montant : 42 euros 50_. */
export function amountLabel(i: {
  text: string;
  prefill: Cents | null;
}): string {
  const cents = keypadCents(i.text);
  if (cents !== null) return ADD_COPY.amountSpoken(spokenMoney(cents));
  if (i.prefill !== null && i.text === "")
    return ADD_COPY.amountSpoken(spokenMoney(i.prefill, { planned: true }));
  return ADD_COPY.amountNone;
}

/** True the first time in a session the cap is hit: show the helper then. */
export function maxHelperOnce(session: { shown: boolean }): boolean {
  if (session.shown) return false;
  session.shown = true;
  return true;
}
