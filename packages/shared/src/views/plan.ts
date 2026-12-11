// Plan's data from the local state. Stub until Task P3.
import type { IsoDate, MonthKey } from "../domain/primitives";
import type { LocalState } from "../local/types";

/** The shape `load-plan.ts` (carried included) returns today; Task P3 pins it. */
export type PlanBundle = unknown;

export function planBundle(
  _state: LocalState,
  _args: { today: IsoDate; month: MonthKey },
): PlanBundle {
  throw new Error("not implemented");
}
