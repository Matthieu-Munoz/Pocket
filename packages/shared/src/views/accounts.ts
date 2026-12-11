// Comptes' data from the local state. Stub until Task P3.
import type { IsoDate } from "../domain/primitives";
import type { LocalState } from "../local/types";

/** The shape `load-accounts.ts` returns today; Task P3 pins it. */
export type AccountsBundle = unknown;

export function accountsBundle(
  _state: LocalState,
  _args: { today: IsoDate },
): AccountsBundle {
  throw new Error("not implemented");
}
