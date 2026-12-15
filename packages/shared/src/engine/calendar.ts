// The budget-month calendar (docs/spec/02-concepts.md, "Budget month" and "Week").
// Pure: no Date, no Intl, no I/O.
import type { FirstMonthStart, PaidOccurrence } from "../domain/months";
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

/** From `fromMonth` on, budget months start on `startDay` (1–31). */
export type MonthStartRule = {
  fromMonth: MonthKey;
  startDay: number;
  /** What the budget's first month starts from (`firstMonthOf`), on its first rule. */
  start?: FirstMonthStart;
  /** The payments that opening holds, by the month they count for now (`withPaid`). */
  paid?: PaidOccurrence[];
};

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

/**
 * What a rules array has answered already (Phase 7, F1: every view asks the
 * budget month of each row, again and again). Keyed by the array itself:
 * rules are data, never changed in place (`changeStartDay` makes a new
 * array), so an answer stays true for as long as its array lives.
 */
type CalendarMemo = {
  starts: Map<MonthKey, IsoDate>;
  months: Map<IsoDate, MonthKey>;
};
const memos = new WeakMap<readonly MonthStartRule[], CalendarMemo>();

function memoOf(rules: readonly MonthStartRule[]): CalendarMemo {
  let memo = memos.get(rules);
  if (!memo) {
    memo = { starts: new Map(), months: new Map() };
    memos.set(rules, memo);
  }
  return memo;
}

function monthStart(month: MonthKey, rules: MonthStartRule[]): IsoDate {
  const memo = memoOf(rules);
  const known = memo.starts.get(month);
  if (known !== undefined) return known;
  const [y, m] = parseMonthKey(month);
  // Day 29–31 rule: a start day past the month's end starts on its last day.
  const day = Math.min(startDayFor(month, rules), lastDayOfMonth(y, m));
  const start = makeIsoDate(y, m, day);
  memo.starts.set(month, start);
  return start;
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
  const memo = memoOf(rules);
  const known = memo.months.get(date);
  if (known !== undefined) return known;
  const [y, m] = parseIsoDate(date);
  const calendar = makeMonthKey(y, m);
  // A date belongs to its calendar month's budget month or the one before.
  const month =
    date >= monthStart(calendar, rules) ? calendar : addMonths(calendar, -1);
  memo.months.set(date, month);
  return month;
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
 * (ISO, 1 Monday … 7 Sunday); 0 for an empty range. Day arithmetic, no walk:
 * the first such date on or after the start, then one every 7 days.
 */
export function occurrencesOfWeekday(
  range: DateRange,
  weekDay: number,
): number {
  if (!Number.isInteger(weekDay) || weekDay < 1 || weekDay > 7) {
    throw new RangeError(`Week day must be 1–7, got ${weekDay}`);
  }
  const days = diffDays(range.start, range.end) + 1;
  if (days <= 0) return 0;
  const toFirst = (((weekDay - isoWeekday(range.start)) % 7) + 7) % 7;
  if (toFirst >= days) return 0;
  return Math.floor((days - 1 - toFirst) / 7) + 1;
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
