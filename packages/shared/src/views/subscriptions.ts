// Abonnements' data from the local state. Stub until Task P3.
import type { IsoDate } from "../domain/primitives";
import type { LocalState } from "../local/types";

/** The shape `load-subscriptions.ts` returns today; Task P3 pins it. */
export type SubscriptionsBundle = unknown;

export function subscriptionsBundle(
  _state: LocalState,
  _args: { today: IsoDate },
): SubscriptionsBundle {
  throw new Error("not implemented");
}
