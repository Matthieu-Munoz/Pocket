// Months older than the old cache's 13 used to be fetched from the API when
// Activity showed them. On the local store every month is on the phone
// (local-first, Task RMT1): nothing is fetched any more, so no list waits on
// one. What is left is kept for the sync sheet (ui/sync/useRangeSync.tsx),
// which still asks for a fetched row: there are none.
import type { Id, Transaction } from "@pocket/shared";
import { sessionSet } from "../session-store";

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

/** Fetched rows deleted on this phone: none any more (kept for the sync sheet). */
export const hiddenFetched = sessionSet<Id>();
