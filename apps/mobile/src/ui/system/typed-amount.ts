// What a key or a paste leaves in an amount's text field (`AmountField`,
// `EntryAmountField`), a sum included. Pure: the shared `readSum` decides
// every reading, and `readAmountInput` the field's limits and its words.
import { hasTooManyDecimals, readSum } from "@pocket/shared";
import { COPY } from "../copy";
import {
  type AmountInputOptions,
  type AmountInputResult,
  amountInputText,
  readAmountInput,
} from "./amount";
import { entryInput } from "./entry-amount";

/** `readAmountInput`, a sum as its total. */
export function readTypedAmount(
  text: string,
  options: AmountInputOptions = {},
): AmountInputResult {
  return readAmountInput(settledAmountText(text), options);
}

/** The text once the field is left: a sum gives way to its total. */
export function settledAmountText(text: string): string {
  const cents = text.includes("+") ? readSum(text).cents : null;
  return cents === null ? text : amountInputText(cents);
}

/** How much `next` has that `was` hadn't, in one piece. The big figure turns
 * a comma back into the point it was typed as: no more than the key. */
function added(before: string, after: string): number {
  const was = before.replaceAll(".", ",");
  const next = after.replaceAll(".", ",");
  let start = 0;
  while (start < was.length && was[start] === next[start]) start++;
  let end = 0;
  while (
    end < Math.min(was.length, next.length) - start &&
    was.at(-1 - end) === next.at(-1 - end)
  )
    end++;
  return next.length - start - end;
}

/** Why what was pasted can't stand there, or null: a paste must leave an
 * amount, while a key may only lead to one. */
export function refusedPaste(was: string, next: string): string | null {
  if (added(was, next) < 2 || readSum(next).cents !== null) return null;
  return hasTooManyDecimals(next)
    ? COPY.field.amountDecimals
    : COPY.field.amountMissing;
}

/**
 * The big figure's text after a key: a point is the comma (`entryInput`)
 * until more digits show it grouped thousands, `1.23` then `1.234,56`.
 * `dot`: the comma there was typed as a point.
 */
export function typedEntry(
  was: string,
  next: string,
  dot: boolean,
): { text: string; dot: boolean } {
  // A space typed after digits may start a group: dropped, `12 5` would
  // read 125.
  if (next.length === was.length + 1 && /\d\s$/.test(next))
    return { text: next, dot: false };
  let text = entryInput(next);
  if (dot && text === next && readSum(next).state === "refused") {
    const grouped = next.replace(",", ".");
    if (readSum(grouped).state !== "refused") text = grouped;
  }
  return {
    text,
    dot: text.includes(",") && (dot || /^\d*\.\d*$/.test(next)),
  };
}
