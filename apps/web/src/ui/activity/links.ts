// The links a figure opens Activity with. Their own file: Reports and the
// year read them without Activity's query. Pure.
//
// A figure's rows are those that count for its month (`period=counted`), as
// the figure counts them. Dates can't say it: an account may start its month
// on its own day, and _Compte pour_ may name another month.
import type { Id, MonthKey } from "@pocket/shared";

const countedIn = (month: MonthKey) =>
  `/activity?month=${month}&period=counted`;

/** _Hors plan_ of a month (Home, the close, Rapports, the year). */
export function unplannedActivityHref(month: MonthKey): string {
  return `${countedIn(month)}&unplanned=1`;
}

/**
 * A line's month (Home, the check-in, the close; findings ledger WT2): the
 * pocket's one-line state, as a press on the line's part of the bar opens
 * it, its rows those that count for the month (keys in `activityHref`'s
 * order).
 */
export function lineActivityHref(lineId: Id, month: MonthKey): string {
  return `/activity?month=${month}&focus=${lineId}&period=counted`;
}

/**
 * Several lines' month: a group (Rapports, the year), a search on those
 * lines. One line: its one-line state. None: the month.
 */
export function linesActivityHref(
  lineIds: readonly Id[],
  month: MonthKey,
): string {
  const [only] = lineIds;
  if (lineIds.length === 0 || !only) return `/activity?month=${month}`;
  if (lineIds.length === 1) return lineActivityHref(only, month);
  return `${countedIn(month)}${lineIds.map((id) => `&line=${id}`).join("")}`;
}
