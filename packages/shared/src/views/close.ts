// The close's data from the local state. Stub until Task P3.
import type { IsoDate, MonthKey } from "../domain/primitives";
import type { LocalState } from "../local/types";

/** The shape `load-close.ts` (with the month's overrides) returns today; Task P3 pins it. */
export type CloseBundle = unknown;

export function closeBundle(
  _state: LocalState,
  _args: { today: IsoDate; month: MonthKey },
): CloseBundle {
  throw new Error("not implemented");
}
