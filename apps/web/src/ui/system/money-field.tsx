"use client";

import { type Cents, MINUS } from "@pocket/shared";
import { useState } from "react";
import { preventJoinedAmounts } from "@/ui/add/amount";
import {
  formatMoneyInput,
  type MoneyInputOptions,
  readMoneyInput,
  restingMoneyText,
} from "./money-field-logic";
import { TextField, type TextFieldProps } from "./text-field";

export type MoneyFieldProps = Omit<
  TextFieldProps,
  "value" | "defaultValue" | "onChange" | "amount" | "suffix" | "inputMode"
> &
  MoneyInputOptions & {
    /** The amount in cents, or null when empty. */
    value: Cents | null;
    /** Called on every keystroke with the cents read so far (null while unreadable) and the message to show on save. */
    onValueChange: (cents: Cents | null, error: string | null) => void;
    /** The form's main amount: `headlineSmall` size instead of `titleLarge` (rebrand § Typography). */
    main?: boolean;
  };

/** A text field for an amount: decimal keyboard, `€` suffix in pencil, value in integer cents. */
export function MoneyField({
  value,
  onValueChange,
  allowZero,
  allowNegative,
  errorText,
  onBlur,
  main = false,
  ...field
}: MoneyFieldProps) {
  const [text, setText] = useState(() => formatMoneyInput(value));
  const [lastValue, setLastValue] = useState(value);
  const [blurError, setBlurError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);

  // A new value from outside (a reset, an undo) replaces the text.
  if (value !== lastValue) {
    setLastValue(value);
    const current = readMoneyInput(text, { allowZero, allowNegative });
    if (!("cents" in current) || current.cents !== value) {
      setText(formatMoneyInput(value));
    }
  }

  return (
    <TextField
      {...field}
      amount={main ? "main" : true}
      short
      suffix="€"
      inputMode="decimal"
      autoComplete="off"
      value={(focused ? text : restingMoneyText(text)).replace("-", MINUS)}
      errorText={errorText ?? blurError}
      {...preventJoinedAmounts(() => {
        setText("");
        setLastValue(null);
        setBlurError("Indique un montant");
        onValueChange(null, "Indique un montant");
      }, field)}
      onChange={(event) => {
        const next = event.target.value;
        setText(next);
        const result = readMoneyInput(next, { allowZero, allowNegative });
        const cents = "cents" in result ? result.cents : null;
        setLastValue(cents);
        if (blurError && "cents" in result) setBlurError(null);
        onValueChange(cents, "error" in result ? result.error : null);
      }}
      onFocus={(event) => {
        const input = event.currentTarget;
        setFocused(true);
        // Typing replaces the amount. After the render that takes the grouping
        // out: a new value drops the selection.
        queueMicrotask(() => {
          if (document.activeElement === input) input.select();
        });
        field.onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        // Validation runs on leaving a field already in error, never on a fresh one.
        if (blurError || errorText) {
          const result = readMoneyInput(text, { allowZero, allowNegative });
          setBlurError("error" in result ? result.error : null);
        }
        onBlur?.(event);
      }}
    />
  );
}
