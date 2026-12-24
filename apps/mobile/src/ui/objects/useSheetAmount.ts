// A sheet's amount with its pastes (`AmountEntry`, `SheetKeypad`): the keys'
// own text, and the reason a paste was refused. The amount on screen stays,
// and is worth nothing until it is edited (AUDIT/keel/decisions.md KD3):
// what was to be replaced is not what the person asks to save.
import { useState } from "react";
import type { KeypadKey } from "../add/keypad-input";
import { useKeypadAmount } from "./SheetKeypad";

export function useSheetAmount(filled: number | null) {
  const keys = useKeypadAmount(filled);
  const [refused, setRefused] = useState<string | null>(null);
  const press = (key: KeypadKey) => {
    setRefused(null);
    keys.press(key);
  };
  return {
    ...keys,
    /** What may be saved: none while a refused paste shows its reason. */
    cents: refused === null ? keys.cents : null,
    press,
    refused,
    /** The amount's own change of sign is an edit too. */
    edited: () => setRefused(null),
    /** What `AmountEntry` shows and types. */
    entry: {
      text: keys.text,
      filled: keys.filled,
      refused,
      onKey: press,
      onRefused: setRefused,
    },
  };
}
