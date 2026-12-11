// Derived late changes (design §5.3): for a closed month, its late change
// now less what later closes froze in `lateChangesIn`, carried into the
// first open month. Nothing stored. Stub until Task L3.
import type { CarriedEntry } from "../domain/months";
import type { MonthKey } from "../domain/primitives";
import type { LocalState } from "../local/types";

export function lateChangeCarries(
  _state: LocalState,
  _firstOpenMonth: MonthKey,
): CarriedEntry[] {
  throw new Error("not implemented");
}
