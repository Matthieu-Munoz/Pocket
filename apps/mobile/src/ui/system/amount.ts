// The amount field's text ↔ cents round trip (same rules as the web's
// MoneyField): the field holds text, the form holds integer cents.
import {
  type Cents,
  hasTooManyDecimals,
  MAX_CENTS,
  parseMoney,
} from "@pocket/shared";
import { COPY } from "../copy";

/**
 * `785,65`, `155`, `-12,40`: no `€` (the field shows its suffix). Plain while
 * typed; `grouped`, the field at rest, groups the thousands as read-only
 * amounts do (_2 400_, audit AS-25).
 */
export function amountInputText(
  cents: Cents | null | undefined,
  { grouped = false }: { grouped?: boolean } = {},
): string {
  if (cents === null || cents === undefined) return "";
  const abs = Math.abs(cents);
  const euros = Math.floor(abs / 100);
  const rest = abs % 100;
  const text =
    rest === 0 ? `${euros}` : `${euros},${String(rest).padStart(2, "0")}`;
  const signed = cents < 0 ? `-${text}` : text;
  return grouped ? groupedAmountText(signed) : signed;
}

/**
 * The thousands of a typed amount grouped, for the field at rest. A field
 * can't widen its separator in a span of its own as `MoneyText` does, and
 * the app fonts draw U+202F at about 0,11 em (separator.ts), so the field
 * groups with U+00A0, a word space wide: the widened separator's width.
 * `readAmountInput` reads it back. Text that isn't a typed amount stays.
 */
export function groupedAmountText(text: string): string {
  const m = /^(-?)(\d+)(,\d*)?$/.exec(text);
  if (!m) return text;
  const digits = (m[2] ?? "").replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
  return `${m[1]}${digits}${m[3] ?? ""}`;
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
