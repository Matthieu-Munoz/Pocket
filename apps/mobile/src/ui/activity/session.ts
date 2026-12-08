// What Activity keeps while the app runs (patterns § Search and filter: on
// Android, query and filters survive leaving and coming back within the
// session and reset on a cold start; § Month navigation: the month picked).
// Module state, so a cold start (a new JS context) clears it.
import type { MonthKey } from "@pocket/shared";
import { useState } from "react";
import { type ActivityFilters, NO_FILTERS } from "./filters";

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

let filters: ActivityFilters = NO_FILTERS;
let searchOpen = false;

/** The search view's query and filters. */
export function useSessionFilters() {
  return useSessionState<ActivityFilters>(
    () => filters,
    (v) => {
      filters = v;
    },
  );
}

/** The search view is open (the `search` icon). */
export function useSessionSearchOpen() {
  return useSessionState<boolean>(
    () => searchOpen,
    (v) => {
      searchOpen = v;
    },
  );
}
