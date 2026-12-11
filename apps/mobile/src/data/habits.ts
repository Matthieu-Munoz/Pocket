// What the check-in and the reminders read (Phase 6 plan, lane
// mobile-habits-data): the week's review from the cache, offline as online,
// and the change events the reminders reschedule on. The writes are in
// mutations.ts; `loggedToday` (logged.ts) and `checkInInput` (checkin.ts)
// are pure.
import type { IsoDate, WeekReview } from "@pocket/shared";
import { useMemo } from "react";
import { localWeekReview } from "./checkin";
import { dataStore } from "./device";
import { useLocalData } from "./local";
import type { DataChangeCause } from "./store";
import { deviceToday } from "./today";

export { checkInDoneAt, checkInInput } from "./checkin";
export { loggedToday } from "./logged";
export type { DataChangeCause } from "./store";

/**
 * _Le point de la semaine_ for the week holding `day` (default: today's),
 * from the cache with the queue applied: it moves at once with a chip or
 * _Terminer_. Null before the first data, or before setup.
 */
export function useWeekReview(day?: IsoDate): WeekReview | null {
  const { data } = useLocalData();
  const today = deviceToday();
  return useMemo(
    () => (data ? localWeekReview(data, today, day ?? today) : null),
    [data, today, day],
  );
}

/**
 * Told after each local save and each sync answer or bootstrap, with which
 * one it was. Returns the unsubscribe.
 */
export function onDataChange(
  listener: (cause: DataChangeCause) => void,
): () => void {
  return dataStore().onChange(listener);
}
