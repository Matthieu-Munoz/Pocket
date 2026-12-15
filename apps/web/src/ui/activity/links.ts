// The links a figure opens Activity with. Their own file: Reports and the
// year read them without Activity's query. Pure.
import type { MonthKey } from "@pocket/shared";

/**
 * _Hors plan_ of a month (Home, the close, Rapports, the year): its rows by
 * the month they count for (`period=counted`), as the figure counts them.
 * Dates can't say it: an account may start its month on its own day, and
 * _Compte pour_ may name another month.
 */
export function unplannedActivityHref(month: MonthKey): string {
  return `/activity?month=${month}&period=counted&unplanned=1`;
}
