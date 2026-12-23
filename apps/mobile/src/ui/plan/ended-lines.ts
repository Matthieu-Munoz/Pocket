// The lines whose last month is over, listed with the archived ones (plan.md
// § Archive and delete), as on the web (`ui/plan/ended-lines.ts`). Pure.
import {
  type CalendarContext,
  type Line,
  lastMonthOf,
  type MonthKey,
} from "@pocket/shared";

export type EndedLine = { line: Line; last: MonthKey };

/** The live lines that ended before `current`, the latest first. */
export function endedLines(
  lines: readonly Line[],
  current: MonthKey,
  calendar: CalendarContext,
): EndedLine[] {
  return lines
    .flatMap((line): EndedLine[] => {
      if (line.archivedAt !== null) return [];
      const last =
        line.frequency === "once"
          ? (line.anchorMonth ?? line.startMonth)
          : lastMonthOf(line, calendar);
      return last !== null && last < current ? [{ line, last }] : [];
    })
    .sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : 0));
}
