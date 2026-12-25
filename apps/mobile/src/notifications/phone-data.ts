// The reminders' view of the phone's data (local-first, Task RMT1): the
// local store's state as `LocalData` (built once per change and shared with
// the screens, ui/home/store-data.ts), and its change events. The
// scheduler and a tap's link read it; a save or a pull reschedules.
import { localController } from "@/data/local-store/device";
import { deviceToday } from "@/data/today";
import type { LocalData } from "@/data/view";
import { cachedLocalData } from "@/ui/home/store-data";

/**
 * The phone's data now (the store opened first), or null while it has none
 * (first run, restore, a failed open). A store that settled on not opening
 * is left alone: opening it again sets its phase again, which tells
 * `onDataChange`, which reschedules, which would open it again.
 */
export async function phoneData(): Promise<LocalData | null> {
  const c = localController();
  const now = c.getPhase().phase;
  if (now !== "opening" && now !== "ready") return null;
  const phase = await c.open();
  if (phase.phase !== "ready") return null;
  return cachedLocalData(phase.store.state, deviceToday());
}

/** No budget on this phone (signed out, its data deleted). */
export const budgetGone = (): boolean =>
  localController().getPhase().phase === "noKey";

/**
 * Told after each change to the store's state (a local save, a pull, the
 * store opening), not on a sync status change. Returns the unsubscribe.
 */
export function onDataChange(listener: () => void): () => void {
  const c = localController();
  let seen = c.getStateVersion();
  return c.subscribe(() => {
    const now = c.getStateVersion();
    if (now === seen) return;
    seen = now;
    listener();
  });
}
