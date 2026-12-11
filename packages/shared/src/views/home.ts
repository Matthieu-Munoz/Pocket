// Home's data from the local state. Stub until Task P3.
import type { IsoDate } from "../domain/primitives";
import type { LocalState } from "../local/types";

/** The shape `load-home.ts` (HeroInput with lines, unplanned, lineNames) returns today; Task P3 pins it. */
export type HomeBundle = unknown;

export function homeBundle(
  _state: LocalState,
  _args: { today: IsoDate },
): HomeBundle {
  throw new Error("not implemented");
}
