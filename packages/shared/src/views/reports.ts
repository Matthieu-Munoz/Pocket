// Reports' data from the local state. Stub until Task P5.
import type { IsoDate } from "../domain/primitives";
import type { LocalState } from "../local/types";

/** The shape the reports routes returns today; Task P5 pins it. */
export type ReportsBundle = unknown;

export function reportsBundle(
  _state: LocalState,
  _args: { today: IsoDate },
): ReportsBundle {
  throw new Error("not implemented");
}
