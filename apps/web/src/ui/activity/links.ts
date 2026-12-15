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

/** A line's month (Home, the check-in, the close), with the line's header. */
export function lineActivityHref(lineId: Id, month: MonthKey): string {
  return linesActivityHref([lineId], month);
}

/** Several lines' month: a group (Rapports, the year). With none, the month. */
export function linesActivityHref(
  lineIds: readonly Id[],
  month: MonthKey,
): string {
  if (lineIds.length === 0) return `/activity?month=${month}`;
  return `${countedIn(month)}${lineIds.map((id) => `&line=${id}`).join("")}`;
}
