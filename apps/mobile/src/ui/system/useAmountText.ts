// An amount input's text, kept beside the form's cents (`AmountField`,
// `AmountEntry`): what is typed stays as typed, and each keystroke gives the
// cents read so far with the message to show on save. A sum is worth its
// total, and gives way to it when the field is left. A paste that is no
// amount leaves the text, and `refused` says why: it is worth nothing until
// the next edit, or until the form gives another (KD3).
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
  field: {
    refused: string | null;
    /** The big figure's own refusal (`EntryAmountField`). */
    refuse: (message: string) => void;
    settle: () => void;
  },
] {
  const [text, setText] = useState(() => amountInputText(value));
  const [lastValue, setLastValue] = useState(value);
  const [refused, setRefused] = useState<string | null>(null);
  // A new value from outside (a reset, an undo) replaces the text.
  if (value !== lastValue) {
    setLastValue(value);
    setRefused(null);
    const read = readTypedAmount(text, options);
    if (!("cents" in read) || read.cents !== value)
      setText(amountInputText(value));
  }
  const refuse = (message: string) => {
    haptic("reject");
    setRefused(message);
    setLastValue(null);
    onChange(null, message);
  };
  const type = (next: string) => {
    const refusal = refusedPaste(text, next);
    if (refusal) return refuse(refusal);
    setRefused(null);
    setText(next);
    const read = readTypedAmount(next, options);
    const cents = "cents" in read ? read.cents : null;
    setLastValue(cents);
    // A deliberate clear is valid for an optional field. Invalid text still
    // needs its message even when it also parses as null.
    const cleared = options.optional && next.trim() === "";
    onChange(cents, !cleared && "error" in read ? read.error : null);
  };
  const settle = () => setText(settledAmountText);
  return [text, type, { refused, refuse, settle }];
}
