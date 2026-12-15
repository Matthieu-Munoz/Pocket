// The rows Activity lists for the month shown (activity.md § States). The
// cache holds the current budget month, the 12 before it, and every
// transaction that already counts for a later month (bootstrap carries next
// month too), so a cached month and a future month both list from it; a
// future month with none shows the future empty state. A month older than
// the cache lists what was fetched for it, minus the rows deleted here.
import type { Id, MonthKey, RowContext, Transaction } from "@pocket/shared";
import { monthTransactions } from "./days";
import type { OlderMonth } from "./useOlderMonth";

export function isOlderMonth(
  month: MonthKey,
  current: MonthKey,
  cachedMonths: readonly MonthKey[],
): boolean {
  return month < current && !cachedMonths.includes(month);
}

/** The month's live rows, or null while an older month is loading (or failed). */
export function monthRows(i: {
  month: MonthKey;
  current: MonthKey;
  /** What a row's month is read from: rules, lines and accounts. */
  calendar: RowContext;
  cachedMonths: readonly MonthKey[];
  /** The phone's transactions (cache and queue). */
  transactions: Transaction[];
  older: OlderMonth;
  /** Fetched rows deleted here (the queue can't take them out of the list). */
  hidden: ReadonlySet<Id>;
}): Transaction[] | null {
  if (!isOlderMonth(i.month, i.current, i.cachedMonths))
    return monthTransactions(i.transactions, i.month, i.calendar);
  if (i.older.status !== "ready") return null;
  return monthTransactions(
    i.older.transactions.filter((t) => !i.hidden.has(t.id)),
    i.month,
    i.calendar,
  );
}

/**
 * The month switcher's note on Activity. _Mois à venir : seulement le plan._
 * predates listing a future month's rows (transactions that count for it):
 * once the month has some, the note would contradict the list, so it shows
 * only while the month has none.
 */
export function activityNote(
  note: string | null,
  future: boolean,
  rowCount: number,
): string | null {
  return future && rowCount > 0 ? null : note;
}
