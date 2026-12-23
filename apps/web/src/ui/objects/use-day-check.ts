import { useRef, useState } from "react";

/**
 * A sheet's date behind _Date et compte_. A day the field refuses is still on
 * screen while the form holds the last valid one: saving then goes to the
 * field and its message instead of keeping another day than the one shown.
 */
export function useDayCheck() {
  const row = useRef<HTMLDetailsElement>(null);
  const [refused, setRefused] = useState(false);
  return {
    row,
    refused,
    onInvalidChange: (error: string | null) => setRefused(error !== null),
    /** Whether the day shown can be saved; else its field takes the focus. */
    accepted: () => {
      const details = row.current;
      if (!refused || !details) return !refused;
      details.open = true;
      details.querySelector<HTMLElement>("input[type=date]")?.focus();
      return false;
    },
  };
}
