// Which month Plan shows for the pick it shares with Activité
// (plan.months.choose). Its slide is `SharedAxis`'s, by `monthDirection`.
import type { MonthKey } from "@pocket/shared";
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
