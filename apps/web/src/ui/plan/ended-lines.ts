// The lines whose last month is over (plan.md § Archive and delete): nothing
// plans them any more and no month to come lists them, so they are listed
// with the archived ones, to extend, read or delete. Pure.
import {
  type CalendarContext,
  type IsoDate,
  type Line,
  lastMonthOf,
  lineMonthOf,
  type MonthKey,
} from "@pocket/shared";

export type EndedLine = { line: Line; last: MonthKey };

/** The live lines that ended before `current`, the latest first. */
export function endedLines(
  lines: readonly Line[],
  current: MonthKey,
  today: IsoDate,
  calendar: CalendarContext,
): EndedLine[] {
  return lines
    .flatMap((line): EndedLine[] => {
      if (line.archivedAt !== null) return [];
      const last =
        line.frequency === "once"
          ? (line.anchorMonth ?? line.startMonth)
          : lastMonthOf(line, calendar);
      // On an account whose month starts later than the budget's, the line's
      // own month may still be the one before (`lineRuns`).
      return last !== null &&
        last < current &&
        last < lineMonthOf(line, today, calendar)
        ? [{ line, last }]
        : [];
    })
    .sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : 0));
}
