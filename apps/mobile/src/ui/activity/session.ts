// What Activity keeps while the app runs (patterns § Search and filter: on
// Android, query and filters survive leaving and coming back within the
// session and reset on a cold start; § Month navigation: the selected month
// is shared between Activity and Plan). Module stores, so a cold start (a new
// JS context) clears them; both tabs stay mounted, so each subscribes and
// hears the other's changes.
import type { MonthKey } from "@pocket/shared";
import { sessionStore, useSessionStore } from "../session-store";
import { type ActivityFilters, NO_FILTERS } from "./filters";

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
