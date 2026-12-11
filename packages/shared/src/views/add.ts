// Add's data from the local state. Stub until Task P3.
import type { Id, IsoDate } from "../domain/primitives";
import type { LocalState } from "../local/types";

/** The shape `load-add.ts` returns today; Task P3 pins it. */
export type AddBundle = unknown;

export function addBundle(
  _state: LocalState,
  _args: { today: IsoDate; editId?: Id },
): AddBundle {
  throw new Error("not implemented");
}
