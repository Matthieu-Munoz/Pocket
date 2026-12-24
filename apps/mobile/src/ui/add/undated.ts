// A purchase with no date (_Sans date fixe_) in Add: what its line plans and
// waits for, so choosing it fills the amount (add.md § Defaults). Pure.
import {
  type Cents,
  type IsoDate,
  isUndated,
  type Line,
  lineMonthOf,
  lineProgress,
  undatedWaiting,
} from "@pocket/shared";
import { monthInputFor } from "@/data/month-input";
import type { LocalData } from "@/data/view";

/**
 * What the purchase was planned at in the month `date` falls in, that of the
 * line's own account; null once it is made, and for any other line.
 */
export function undatedPlan(
  data: LocalData | null,
  line: Line,
  date: IsoDate,
  today: IsoDate,
): Cents | null {
  if (!data || data.rules.length === 0 || !isUndated(line)) return null;
  const input = monthInputFor(data, lineMonthOf(line, date, data), today);
  if (!input) return null;
  return (
    undatedWaiting(input, lineProgress(input, today)).find(
      (w) => w.lineId === line.id,
    )?.planned ?? null
  );
}
