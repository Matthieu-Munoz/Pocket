// The keypad's input rules (pocket-components § Keypad, § Amount entry;
// R28): the amount builds left to right as typed text (`12,4`), at most two
// decimals, at most 99 999,99 € for a transaction. Pure: the screen turns
// each outcome into a haptic (`KEYBOARD_TAP` on press, `REJECT` on a refused
// key) and the max helper.
import { type Cents, NARROW_NBSP, NBSP, spokenMoney } from "@pocket/shared";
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

/** Integer cents of the typed text; null when nothing is typed. */
export function keypadCents(text: string): Cents | null {
  if (text === "") return null;
  const { whole, fraction } = split(text);
  return Number(whole || "0") * 100 + Number((fraction ?? "").padEnd(2, "0"));
}

/** As typed, French grouping and `€`: `1 250,5 €` (no zeros invented). */
export function typedAmountText(text: string): string {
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
  if (i.prefill !== null)
    return ADD_COPY.amountSpoken(spokenMoney(i.prefill, { planned: true }));
  return ADD_COPY.amountNone;
}

/** True the first time in a session the cap is hit: show the helper then. */
export function maxHelperOnce(session: { shown: boolean }): boolean {
  if (session.shown) return false;
  session.shown = true;
  return true;
}
