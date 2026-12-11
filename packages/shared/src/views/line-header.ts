// A line's header in Activity from the local state. Stub until Task P3.
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { LocalState } from "../local/types";

/** The shape `load-line-header.ts` (with planned) returns today; Task P3 pins it. */
export type LineHeaderBundle = unknown;

export function lineHeaderBundle(
  _state: LocalState,
  _args: { today: IsoDate; lineId: Id; month: MonthKey },
): LineHeaderBundle {
  throw new Error("not implemented");
}
