// An amount input's text, kept beside the form's cents (`AmountField`,
// `AmountEntry`): what is typed stays as typed, and each keystroke gives the
// cents read so far with the message to show on save. A sum is worth its
// total, and gives way to it when the field is left. A paste that is no
// amount changes nothing: `refused` says why until the next key.
import type { Cents } from "@pocket/shared";
import { useState } from "react";
import { type AmountInputOptions, amountInputText } from "./amount";
import { haptic } from "./haptics";
import {
  readTypedAmount,
  refusedPaste,
  settledAmountText,
} from "./typed-amount";

export function useAmountText(
  value: Cents | null,
  onChange: (cents: Cents | null, error: string | null) => void,
  options: AmountInputOptions & { optional?: boolean } = {},
): [
  text: string,
  type: (next: string) => void,
  field: { refused: string | null; settle: () => void },
] {
  const [text, setText] = useState(() => amountInputText(value));
  const [lastValue, setLastValue] = useState(value);
  const [refused, setRefused] = useState<string | null>(null);
  // A new value from outside (a reset, an undo) replaces the text.
  if (value !== lastValue) {
    setLastValue(value);
    const read = readTypedAmount(text, options);
    if (!("cents" in read) || read.cents !== value)
      setText(amountInputText(value));
  }
  const type = (next: string) => {
    const refusal = refusedPaste(text, next);
    setRefused(refusal);
    if (refusal) {
      haptic("reject");
      return;
    }
    setText(next);
    const read = readTypedAmount(next, options);
    const cents = "cents" in read ? read.cents : null;
    setLastValue(cents);
    // A deliberate clear is valid for an optional field. Invalid text still
    // needs its message even when it also parses as null.
    const cleared = options.optional && next.trim() === "";
    onChange(cents, !cleared && "error" in read ? read.error : null);
  };
  return [text, type, { refused, settle: () => setText(settledAmountText) }];
}
