// Ahead's data from the local state. Stub until Task P5.
import type { IsoDate } from "../domain/primitives";
import type { LocalState } from "../local/types";

/** The shape `load-ahead.ts` returns today; Task P5 pins it. */
export type AheadBundle = unknown;

export function aheadBundle(
  _state: LocalState,
  _args: { today: IsoDate },
): AheadBundle {
  throw new Error("not implemented");
}
