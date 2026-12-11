// Setup's data from the local state. Stub until Task P3.
import type { IsoDate } from "../domain/primitives";
import type { LocalState } from "../local/types";

/** The shape setup's loaders returns today; Task P3 pins it. */
export type SetupBundle = unknown;

export function setupBundle(
  _state: LocalState,
  _args: { today: IsoDate },
): SetupBundle {
  throw new Error("not implemented");
}
