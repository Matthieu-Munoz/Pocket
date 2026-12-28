"use client";

import { type Cents, MAX_CENTS, MINUS } from "@pocket/shared";
import { useRef, useState } from "react";
import { enterSettles, preventJoinedAmounts, wasLeft } from "@/ui/add/amount";
import {
  formatMoneyInput,
  type MoneyInputOptions,
  pasteRefusal,
  readMoneyInput,
  restingMoneyText,
  settledMoneyText,
} from "./money-field-logic";
import { SumTotal, useSumTotal } from "./money-field-total";
import { TextField, type TextFieldProps } from "./text-field";

export type MoneyFieldProps = Omit<
  TextFieldProps,
  "value" | "defaultValue" | "onChange" | "amount" | "suffix" | "inputMode"
> &
  MoneyInputOptions & {
    /** The amount in cents, or null when empty. */
    value: Cents | null;
    /**
     * Called on every keystroke with the cents read so far (null while
     * unreadable) and the message to show on save. `field`: what stands in
     * it, and whether a refused paste keeps that from being saved.
     */
    onValueChange: (
      cents: Cents | null,
      error: string | null,
      field: { text: string; refused: boolean },
    ) => void;
    /** The form's main amount: `headlineSmall` size instead of `titleLarge` (rebrand § Typography). */
    main?: boolean;
  };

/** A text field for an amount: decimal keyboard, `€` suffix in pencil, value
 * in integer cents. A sum shows as typed with its total in the line below,
 * and gives way to it once the field is left. A paste that is no amount
 * leaves the text there, worth nothing until the next edit (KD3): what was
 * to be replaced is not what the person asks to save. */
export function MoneyField({
  value,
  onValueChange,
  allowZero,
  allowNegative,
  errorText,
  supportingText,
  onBlur,
  onKeyDown,
  main = false,
  ...field
}: MoneyFieldProps) {
  const [text, setText] = useState(() => formatMoneyInput(value));
  const [lastValue, setLastValue] = useState(value);
  const [blurError, setBlurError] = useState<string | null>(null);
  // What was pasted wasn't an amount: said until the next edit, or until the
  // amount is changed from outside.
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  // The window lost the focus, not the field: it comes back as it was.
  const away = useRef(false);

  // A new value from outside (a reset, an undo) replaces the text.
  if (value !== lastValue) {
    setLastValue(value);
    setPasteError(null);
    // Said of the text it replaces.
    setBlurError(null);
    const current = readMoneyInput(text, { allowZero, allowNegative });
    if (!("cents" in current) || current.cents !== value) {
      setText(formatMoneyInput(value));
    }
  }

  const error = pasteError ?? errorText ?? blurError;
  const sum = useSumTotal(focused ? text : "");
  // Over the maximum there is no total to give, only the message on save.
  const total = sum !== null && sum <= MAX_CENTS ? sum : null;
  const settle = () => setText(settledMoneyText);
  const refuse = (message: string) => {
    setPasteError(message);
    setLastValue(null);
    onValueChange(null, message, { text, refused: true });
  };
  const accept = (next: string) => {
    setPasteError(null);
    setText(next);
    const result = readMoneyInput(next, { allowZero, allowNegative });
    const cents = "cents" in result ? result.cents : null;
    setLastValue(cents);
    if (blurError && "cents" in result) setBlurError(null);
    onValueChange(cents, "error" in result ? result.error : null, {
      text: next,
      refused: false,
    });
  };

  return (
    <TextField
      {...field}
      amount={main ? "main" : true}
      short
      suffix="€"
      inputMode="decimal"
      autoComplete="off"
      value={(focused ? text : restingMoneyText(text)).replace("-", MINUS)}
      errorText={error}
      supportingText={
        total === null ? supportingText : <SumTotal cents={total} />
      }
      {...preventJoinedAmounts(() => refuse("Indique un montant"), field)}
      onInput={(event) => {
        // The amount still there, put back over itself: no change to React,
        // and it counts again.
        if (
          pasteError !== null &&
          event.currentTarget.value === text.replace("-", MINUS)
        )
          accept(text);
      }}
      onChange={(event) => {
        const next = event.target.value;
        const { inputType = "" } = event.nativeEvent as InputEvent;
        const refused = pasteRefusal(next, inputType);
        if (refused) refuse(refused);
        else accept(next);
      }}
      onFocus={(event) => {
        const input = event.currentTarget;
        if (away.current) {
          away.current = false;
          return;
        }
        setFocused(true);
        // Typing replaces the amount. After the render that takes the grouping
        // out: a new value drops the selection.
        queueMicrotask(() => {
          if (document.activeElement === input) input.select();
        });
        field.onFocus?.(event);
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        // Nothing left to erase, so no edit would say so.
        if (
          pasteError !== null &&
          text === "" &&
          (event.key === "Backspace" || event.key === "Delete")
        )
          accept("");
        if (
          event.key === "Enter" &&
          !event.nativeEvent.isComposing &&
          enterSettles(event.currentTarget)
        )
          settle();
      }}
      onBlur={(event) => {
        away.current = document.activeElement === event.currentTarget;
        if (away.current) return;
        if (!wasLeft(event.currentTarget)) {
          onBlur?.(event);
          return;
        }
        setFocused(false);
        settle();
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
