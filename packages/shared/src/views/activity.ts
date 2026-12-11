// Activity's data from the local state. Stub until Task P3.
import type { TransactionsListQuery } from "../api/transactions";
import type { IsoDate } from "../domain/primitives";
import type { LocalState } from "../local/types";

/** The shape `load-activity.ts` returns today; Task P3 pins it. */
export type ActivityBundle = unknown;

export function activityBundle(
  _state: LocalState,
  _args: { today: IsoDate; query: TransactionsListQuery },
): ActivityBundle {
  throw new Error("not implemented");
}
