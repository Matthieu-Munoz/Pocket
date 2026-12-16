// An amount input's text, kept beside the form's cents (`AmountField`,
// `AmountEntry`): what is typed stays as typed, and each keystroke gives the
// cents read so far with the message to show on save.
import type { Cents } from "@pocket/shared";
import { useState } from "react";
import {
  type AmountInputOptions,
  amountInputText,
  readAmountInput,
} from "./amount";

export function useAmountText(
  value: Cents | null,
  onChange: (cents: Cents | null, error: string | null) => void,
  options: AmountInputOptions = {},
): [text: string, type: (next: string) => void] {
  const [text, setText] = useState(() => amountInputText(value));
  const [lastValue, setLastValue] = useState(value);
  // A new value from outside (a reset, an undo) replaces the text.
  if (value !== lastValue) {
    setLastValue(value);
    const read = readAmountInput(text, options);
    if (!("cents" in read) || read.cents !== value)
      setText(amountInputText(value));
  }
  const type = (next: string) => {
    setText(next);
    const read = readAmountInput(next, options);
    const cents = "cents" in read ? read.cents : null;
    setLastValue(cents);
    onChange(cents, "error" in read ? read.error : null);
  };
  return [text, type];
}
