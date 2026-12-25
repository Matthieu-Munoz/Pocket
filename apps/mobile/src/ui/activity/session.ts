// What Activity keeps while the app runs (patterns § Search and filter: on
// Android, query and filters survive leaving and coming back within the
// session and reset on a cold start). Module stores, so a cold start (a new
// JS context) clears them. The month shared with Plan is in
// `../shared-month`.
import { onBudgetRemoved } from "@/data/signed-out";
import { sessionSet, sessionStore, useSessionStore } from "../session-store";
import { type ActivityFilters, NO_FILTERS } from "./filters";

const filters = sessionStore<ActivityFilters>(NO_FILTERS);
const searchOpen = sessionStore(false);

/** The search view's query and filters. */
export function useSessionFilters() {
  return useSessionStore(filters);
}

/** The search view is open (the `search` icon). */
export function useSessionSearchOpen() {
  return useSessionStore(searchOpen);
}

export function closeActivitySearch() {
  searchOpen.set(false);
  filters.set(NO_FILTERS);
}

export const activityReturn = sessionStore<{
  id: string;
  repeat: boolean;
} | null>(null);
export const keptDuplicates = sessionSet<string>();

// Nothing of the search outlives the budget on this phone.
onBudgetRemoved(() => {
  closeActivitySearch();
  activityReturn.set(null);
  keptDuplicates.clear();
});
