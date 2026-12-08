// What Activity keeps while the app runs (patterns § Search and filter: on
// Android, query and filters survive leaving and coming back within the
// session and reset on a cold start; § Month navigation: the month picked).
// Module state, so a cold start (a new JS context) clears it.
import type { MonthKey } from "@pocket/shared";
import { useState } from "react";

let month: MonthKey | null = null;

/** A value kept in the session, as React state. */
function useSessionState<T>(
  read: () => T,
  write: (value: T) => void,
): [T, (value: T) => void] {
  const [value, setValue] = useState(read);
  return [
    value,
    (next: T) => {
      write(next);
      setValue(next);
    },
  ];
}

export function useSessionMonth() {
  return useSessionState<MonthKey | null>(
    () => month,
    (v) => {
      month = v;
    },
  );
}
