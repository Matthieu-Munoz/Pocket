// The budget-month calendar (docs/spec/02-concepts.md, "Budget month" and "Week").
// Pure: no Date, no Intl, no I/O.
import {
  addDays,
  diffDays,
  type IsoDate,
  isoWeekday,
  lastDayOfMonth,
  type MonthKey,
  makeIsoDate,
  makeMonthKey,
  parseIsoDate,
  parseMonthKey,
} from "../domain/primitives";
import { NotImplementedError } from "./types";

/** From `fromMonth` on, budget months start on `startDay` (1–31). */
export type MonthStartRule = { fromMonth: MonthKey; startDay: number };

export type DateRange = { start: IsoDate; end: IsoDate };
export type BudgetMonthRange = DateRange & { days: number };

export function addMonths(month: MonthKey, n: number): MonthKey {
  const [y, m] = parseMonthKey(month);
  const index = y * 12 + (m - 1) + n;
  return makeMonthKey(Math.floor(index / 12), (index % 12) + 1);
}

/** b − a, in months. */
export function monthsBetween(a: MonthKey, b: MonthKey): number {
  const [ya, ma] = parseMonthKey(a);
  const [yb, mb] = parseMonthKey(b);
  return (yb - ya) * 12 + (mb - ma);
}

/** The start day the rules set for a month, before the day 29–31 clamp: the latest rule from that month or earlier, else the earliest rule. */
export function startDayFor(month: MonthKey, rules: MonthStartRule[]): number {
  let found: MonthStartRule | undefined;
  for (const rule of rules) {
    if (
      rule.fromMonth <= month &&
      (!found || rule.fromMonth > found.fromMonth)
    ) {
      found = rule;
    }
  }
  if (!found) {
    // Before the first rule, months follow the earliest one.
    found = [...rules].sort((a, b) => (a.fromMonth < b.fromMonth ? -1 : 1))[0];
  }
  if (!found) throw new Error("No month start rule");
  return found.startDay;
}

function monthStart(month: MonthKey, rules: MonthStartRule[]): IsoDate {
  const [y, m] = parseMonthKey(month);
  // Day 29–31 rule: a start day past the month's end starts on its last day.
  const day = Math.min(startDayFor(month, rules), lastDayOfMonth(y, m));
  return makeIsoDate(y, m, day);
}

export function budgetMonthRange(
  month: MonthKey,
  rules: MonthStartRule[],
): BudgetMonthRange {
  const start = monthStart(month, rules);
  const end = addDays(monthStart(addMonths(month, 1), rules), -1);
  return { start, end, days: diffDays(start, end) + 1 };
}

export function budgetMonthOf(
  date: IsoDate,
  rules: MonthStartRule[],
): MonthKey {
  const [y, m] = parseIsoDate(date);
  const calendar = makeMonthKey(y, m);
  // A date belongs to its calendar month's budget month or the one before.
  return date >= monthStart(calendar, rules)
    ? calendar
    : addMonths(calendar, -1);
}

/**
 * A new start day takes effect from the next budget month: the current month
 * keeps its dates and the next one is the transition month, so the new rule
 * starts two budget months after the current one. A pending change is replaced.
 *
 * The rule at `current + 1` sets where the current month ends, so it is always
 * kept: a second change made during a transition month leaves that month's
 * dates alone and starts the new day at `current + 2`, like any other change.
 */
export function changeStartDay(
  rules: MonthStartRule[],
  today: IsoDate,
  startDay: number,
): MonthStartRule[] {
  if (!Number.isInteger(startDay) || startDay < 1 || startDay > 31) {
    throw new RangeError(`Start day must be 1–31, got ${startDay}`);
  }
  const current = budgetMonthOf(today, rules);
  const fromMonth = addMonths(current, 2);
  const kept = rules.filter((r) => r.fromMonth <= addMonths(current, 1));
  return [...kept, { fromMonth, startDay }];
}

/**
 * How many dates of the range (start and end included) fall on `weekDay`
 * (ISO, 1 Monday … 7 Sunday). Owner round, Task S1.
 */
export function occurrencesOfWeekday(
  _range: DateRange,
  _weekDay: number,
): number {
  throw new NotImplementedError("occurrencesOfWeekday");
}

/** Monday to Sunday. */
export function weekOf(date: IsoDate): DateRange {
  const start = addDays(date, 1 - isoWeekday(date));
  return { start, end: addDays(start, 6) };
}

/** Days from today to the end of the range, today included (0 if past). */
export function daysLeft(range: DateRange, today: IsoDate): number {
  if (today > range.end) return 0;
  const from = today < range.start ? range.start : today;
  return diffDays(from, range.end) + 1;
}
