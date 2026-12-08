// What Activity keeps while the app runs (patterns § Search and filter: on
// Android, query and filters survive leaving and coming back within the
// session and reset on a cold start; § Month navigation: the selected month
// is shared between Activity and Plan). Module stores, so a cold start (a new
// JS context) clears them; both tabs stay mounted, so each subscribes and
// hears the other's changes.
import type { MonthKey } from "@pocket/shared";
import { useSyncExternalStore } from "react";
import { type ActivityFilters, NO_FILTERS } from "./filters";

export type SessionStore<T> = {
  get: () => T;
  set: (value: T) => void;
  subscribe: (listener: () => void) => () => void;
};

function sessionStore<T>(initial: T): SessionStore<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      if (Object.is(next, value)) return;
      value = next;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** A session value as React state; the setter is stable. */
function useSessionStore<T>(store: SessionStore<T>): [T, (value: T) => void] {
  return [useSyncExternalStore(store.subscribe, store.get), store.set];
}

/** The month Activity and Plan show (null: the current month). */
export const sharedMonth = sessionStore<MonthKey | null>(null);
const filters = sessionStore<ActivityFilters>(NO_FILTERS);
const searchOpen = sessionStore(false);

export function useSharedMonth() {
  return useSessionStore(sharedMonth);
}

/** The search view's query and filters. */
export function useSessionFilters() {
  return useSessionStore(filters);
}

/** The search view is open (the `search` icon). */
export function useSessionSearchOpen() {
  return useSessionStore(searchOpen);
}
