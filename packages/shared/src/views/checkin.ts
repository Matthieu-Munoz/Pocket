// The weekly check-in's data from the local state. Stub until Task P5.
import type { IsoDate } from "../domain/primitives";
import type { LocalState } from "../local/types";

/** The shape `load-checkin.ts` returns today; Task P5 pins it. */
export type CheckInBundle = unknown;

export function checkInBundle(
  _state: LocalState,
  _args: { today: IsoDate; week?: IsoDate },
): CheckInBundle {
  throw new Error("not implemented");
}
