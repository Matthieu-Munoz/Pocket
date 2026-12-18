// A dated line's due date (docs/spec/02-concepts.md#line). Its own module so
// first-month.ts and schedule.ts both import it without importing each other
// (AS-17: Metro warned about the require cycle at every start). `schedule.ts`
// re-exports `dueDate`, so every importer keeps working.
import { DATED_LINE_KINDS, type Line } from "../domain/lines";
import {
  type IsoDate,
  lastDayOfMonth,
  type MonthKey,
  makeIsoDate,
  parseMonthKey,
} from "../domain/primitives";
import { type CalendarContext, lineRules } from "./account-months";
import {
  addMonths,
  budgetMonthRange,
  type MonthStartRule,
  startDayFor,
} from "./calendar";

/**
 * The line's day in the budget month, before any clamp to its end: in the
 * calendar month the budget month starts in, or in the next one when the day
 * comes before the start day; a day past that calendar month's end is its
 * last day.
 */
export function dayIn(
  dueDay: number,
  month: MonthKey,
  rules: MonthStartRule[],
): IsoDate {
  const target =
    dueDay < startDayFor(month, rules) ? addMonths(month, 1) : month;
  const [y, m] = parseMonthKey(target);
  return makeIsoDate(y, m, Math.min(dueDay, lastDayOfMonth(y, m)));
}

export type DatedFields = Pick<Line, "kind" | "dueDay" | "defaultAccountId">;
export function isDated(
  line: DatedFields,
): line is DatedFields & { dueDay: number } {
  return DATED_LINE_KINDS.includes(line.kind) && line.dueDay !== null;
}

/**
 * A dated line's due date in the budget month: its due day in the calendar
 * month the budget month starts in, or in the next one when that day comes
 * before the start day; a day past a month's end falls on its last day. Null
 * for spending lines.
 *
 * "The start day" is the setting (the rule's day), not the day a short month
 * clamps it to: with start day 31, budget month février runs 28 Feb → 30 Mar
 * and due day 30 falls on 30 March, not on 28 February. With start days 29–31
 * a budget month can hold no such day at all (31 Jan → 27 Feb has no 30th):
 * the date then falls on the budget month's last day, so it always lies
 * within `budgetMonthRange(month, rules)`, `rules` being the line's own
 * (`lineRules`).
 */
export function dueDate(
  line: DatedFields,
  month: MonthKey,
  ctx: CalendarContext,
): IsoDate | null {
  if (!isDated(line)) return null;
  const rules = lineRules(line, ctx);
  const date = dayIn(line.dueDay, month, rules);
  // Never before the start (the start day is the rule's day, clamped the same
  // way); past the end only when the budget month has no such day.
  const { end } = budgetMonthRange(month, rules);
  if (date > end) return end;
  return date;
}
