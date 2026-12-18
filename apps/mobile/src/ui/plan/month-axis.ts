// Plan's month slide (plan.months.choose; 06 § Transitions, Month switching):
// which month Plan shows for the shared pick, and the slide's direction,
// written the moment the pick changes. The leaving content's `exiting`
// worklet reads that direction on the UI thread when Fabric removes it; a
// write from an effect lands after that commit (AS-16), so the write happens
// in the store's listener, before React renders the change.
import type { MonthKey } from "@pocket/shared";
import type { SessionStore } from "../session-store";
import { monthDirection } from "./choreography";
import type { MonthBounds } from "./plan-data";

/** The month Plan shows for `picked`: within the bounds, else the current one. */
export function planMonth(
  bounds: MonthBounds | null,
  picked: MonthKey | null,
): MonthKey | null {
  if (!bounds) return null;
  return picked && picked >= bounds.first && picked <= bounds.last
    ? picked
    : bounds.current;
}

/**
 * Calls `write` with +1 or −1 when a new pick changes the month shown, at
 * the pick, from the month on screen (`shown`) to the one `resolve` gives.
 * Returns the unsubscribe.
 */
export function followMonthAxis(
  store: SessionStore<MonthKey | null>,
  shown: () => MonthKey | null,
  resolve: (picked: MonthKey | null) => MonthKey | null,
  write: (step: number) => void,
): () => void {
  return store.subscribe(() => {
    const from = shown();
    const to = resolve(store.get());
    if (!from || !to) return;
    const step = monthDirection(from, to);
    if (step !== 0) write(step);
  });
}
