// Months older than the old cache's 13 used to be fetched from the API when
// Activity showed them. On the local store every month is on the phone
// (local-first, Task RMT1): an older month reads the store like any other,
// nothing is fetched, so no list waits on one. What is left is the idle
// state the lists still take, and the detail's lookup, which finds nothing.
import type { Id, Transaction } from "@pocket/shared";

export type OlderMonth =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; retrying: boolean }
  | { status: "ready"; transactions: Transaction[] };

/** No month is fetched: the list reads the store. */
export const NO_OLDER: OlderMonth = { status: "idle" };

/** A transaction from a fetched older month: none any more. */
export function fetchedTransaction(_id: Id): Transaction | undefined {
  return undefined;
}
