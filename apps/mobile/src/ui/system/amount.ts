// The amount field's text ↔ cents round trip (same rules as the web's
// MoneyField): the field holds text, the form holds integer cents.
import {
  type Cents,
  hasTooManyDecimals,
  MAX_CENTS,
  parseMoney,
} from "@pocket/shared";
import { COPY } from "../copy";

/** `785,65`, `155`, `-12,40`: no grouping and no `€` (the field shows its suffix). */
export function amountInputText(cents: Cents | null | undefined): string {
  if (cents === null || cents === undefined) return "";
  const abs = Math.abs(cents);
  const euros = Math.floor(abs / 100);
  const rest = abs % 100;
  const text =
    rest === 0 ? `${euros}` : `${euros},${String(rest).padStart(2, "0")}`;
  return cents < 0 ? `-${text}` : text;
}

export type AmountInputOptions = {
  allowZero?: boolean;
  allowNegative?: boolean;
};

export type AmountInputResult = { cents: Cents } | { error: string };

export function readAmountInput(
  text: string,
  opts: AmountInputOptions = {},
): AmountInputResult {
  if (hasTooManyDecimals(text)) return { error: COPY.field.amountDecimals };
  const cents = parseMoney(text);
  if (cents === null) return { error: COPY.field.amountMissing };
  if (Math.abs(cents) > MAX_CENTS) return { error: COPY.field.amountTooLarge };
  if (cents < 0 && !opts.allowNegative) return { error: COPY.field.amountZero };
  if (cents === 0 && !opts.allowZero) return { error: COPY.field.amountZero };
  return { cents };
}
