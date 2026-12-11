// Whether something was logged today (patterns.md § Notifications: _Rappel du
// soir_ only if nothing was logged that day on this phone or synced from the
// web; Phase 6 plan, Task D2). Pure: the reminders lane reads it from the
// phone's data after each save and each sync.
import type { IsoDate, Transaction } from "@pocket/shared";
import { dayOf } from "./today";

/** A row the person wrote (not one that logged itself), still there. */
function written(tx: Transaction): boolean {
  return tx.deletedAt === null && tx.source !== "automatic";
}

/**
 * Something was logged on `today` (Paris): a live row the person wrote dated
 * today, or created today (a row dated yesterday, logged this morning). The
 * data is the cache with the queue applied, so a save on this phone counts at
 * once and a web save once a bootstrap brings it.
 */
export function loggedToday(
  data: { transactions: readonly Transaction[] },
  today: IsoDate,
): boolean {
  return data.transactions.some(
    (tx) => written(tx) && (tx.date === today || dayOf(tx.createdAt) === today),
  );
}
