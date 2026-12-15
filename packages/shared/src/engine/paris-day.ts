// The Paris day of a stored timestamp, remembered (Phase 7, F1): the plan
// asks it of the same archived lines and overrides for every month it walks,
// and each answer goes through Intl.
import { type IsoDate, POCKET_TIME_ZONE, todayIn } from "../domain/primitives";

const MAX = 4096;
const days = new Map<string, IsoDate>();

/** `todayIn(POCKET_TIME_ZONE, new Date(at))`, remembered per timestamp. */
export function parisDayOf(at: string): IsoDate {
  const known = days.get(at);
  if (known !== undefined) return known;
  const day = todayIn(POCKET_TIME_ZONE, new Date(at));
  if (days.size >= MAX) days.clear();
  days.set(at, day);
  return day;
}
