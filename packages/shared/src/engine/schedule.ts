// Line schedules and the plan (docs/spec/02-concepts.md#line, #weekly-lines,
// #instalment-purchase, #plan). Implemented in Phase 1 (engine-schedule).
import { DATED_LINE_KINDS, type Frequency, type Line } from "../domain/lines";
import {
  type Cents,
  type IsoDate,
  lastDayOfMonth,
  type MonthKey,
  makeIsoDate,
  parseMonthKey,
} from "../domain/primitives";
import { type CalendarContext, lineMonthOf, lineRules } from "./account-months";
import {
  addMonths,
  type BudgetMonthRange,
  budgetMonthRange,
  type MonthStartRule,
  monthsBetween,
  occurrencesOfWeekday,
  startDayFor,
} from "./calendar";
import { parisDayOf } from "./paris-day";
import type { PlanContext, PlannedLine, PlanSummary } from "./types";

/** Months between two occurrences, by frequency (`once` is handled apart). */
const EVERY_N_MONTHS: Record<Exclude<Frequency, "once">, number> = {
  monthly: 1,
  weekly: 1,
  every2: 2,
  every3: 3,
  every6: 6,
  yearly: 12,
};

/** Whether the line's schedule (frequency, anchor, start, end) has an occurrence in this budget month. */
export function occursIn(line: Line, month: MonthKey): boolean {
  if (month < line.startMonth) return false;
  if (line.endMonth !== null && month > line.endMonth) return false;
  if (line.frequency === "once") return month === line.anchorMonth;
  const every = EVERY_N_MONTHS[line.frequency];
  if (every === 1) return true;
  const anchor = line.anchorMonth ?? line.startMonth;
  const since = monthsBetween(anchor, month);
  return since >= 0 && since % every === 0;
}

/**
 * A weekly line's base for a budget month, before any extra: with a day,
 * `amount × occurrencesOfWeekday(range, weekDay)`; with none,
 * `Math.round(amount × days ÷ 7)` (docs/spec/02-concepts.md#weekly-lines).
 * The plan, moving money (`shifted`) and the editor's sentence all read it.
 */
export function weeklyBase(
  line: Pick<Line, "amount" | "weekDay">,
  range: BudgetMonthRange,
): Cents {
  // `== null`: a line built without the key (an `as` cast) has no day either.
  if (line.weekDay == null) return Math.round((line.amount * range.days) / 7);
  return line.amount * occurrencesOfWeekday(range, line.weekDay);
}

/**
 * The amount planned for the month: 0 if it doesn't occur; the override when
 * there is one; weekly lines their month base (`weeklyBase`) plus the
 * override as an extra, over the line's own month. Rollover carry not
 * included. An instalment line's last payment, with no override, is the
 * remainder (`instalmentRemainder`).
 */
export function plannedAmount(
  line: Line,
  month: MonthKey,
  ctx: PlanContext,
): Cents {
  if (!plannedIn(line, month, ctx)) return 0;
  const override = overrideFor(line, month, ctx);
  if (line.frequency === "weekly") {
    const base = weeklyBase(
      line,
      budgetMonthRange(month, lineRules(line, ctx)),
    );
    return Math.max(0, base + (override ?? 0));
  }
  if (override === null && isLastInstalment(line, month)) {
    return instalmentRemainder(line, ctx);
  }
  // A negative override only makes sense as a weekly extra; never plan below 0.
  return Math.max(0, override ?? line.amount);
}

/**
 * The months of an instalment line's payments: its first `instalmentCount`
 * occurrences from `startMonth` (one a month for the lines the instalment
 * route creates), none past `endMonth`. Fewer than the count when the end
 * month cuts the schedule short; empty for a line without a count.
 */
export function instalmentMonths(line: Line): MonthKey[] {
  const count = line.instalmentCount;
  if (count === null || count < 1) return [];
  const months: MonthKey[] = [];
  // Every frequency occurs at least once a year: 12 months a payment bound the walk.
  for (let i = 0; months.length < count && i < count * 12 + 12; i += 1) {
    const month = addMonths(line.startMonth, i);
    if (line.endMonth !== null && month > line.endMonth) break;
    if (occursIn(line, month)) months.push(month);
  }
  return months;
}

/** Whether the month is an instalment line's last payment (its count-th occurrence). */
function isLastInstalment(line: Line, month: MonthKey): boolean {
  if (line.instalmentCount === null || line.instalmentTotal === null) {
    return false;
  }
  const months = instalmentMonths(line);
  return months.length === line.instalmentCount && months.at(-1) === month;
}

/**
 * The last payment: the total less what the earlier payments plan (each its
 * override, else the line's amount). 899,99 € in 4 at 225 € → 224,99 €; with
 * _Chaque paiement_'s overrides on earlier months, still what makes the total.
 */
function instalmentRemainder(line: Line, ctx: PlanContext): Cents {
  const earlier = instalmentMonths(line).slice(0, -1);
  let planned = 0;
  for (const month of earlier) {
    planned += Math.max(0, overrideFor(line, month, ctx) ?? line.amount);
  }
  return Math.max(0, (line.instalmentTotal ?? 0) - planned);
}

/** The month's override amount for the line, or null. */
function overrideFor(
  line: Line,
  month: MonthKey,
  ctx: PlanContext,
): Cents | null {
  const found = ctx.overrides.find(
    (o) => o.lineId === line.id && o.month === month,
  );
  return found ? found.amount : null;
}

/**
 * Whether the line was archived in a budget month before this one. An archived
 * line still plans the month it was archived in (Europe/Paris civil date of
 * `archivedAt`, in the line's own calendar), and nothing after it; its
 * schedule is untouched, so unarchiving brings the later months back.
 */
function archivedBefore(
  line: Line,
  month: MonthKey,
  ctx: CalendarContext,
): boolean {
  if (line.archivedAt === null) return false;
  const archivedOn = parisDayOf(line.archivedAt);
  return month > lineMonthOf(line, archivedOn, ctx);
}

/**
 * Whether the line is planned in the month: it occurs there and wasn't
 * archived in an earlier budget month (as for `planFor`), nor is the month
 * one that a change of its account's start day left without its day
 * (`dayLeftOut`).
 */
export function plannedIn(
  line: Line,
  month: MonthKey,
  ctx: CalendarContext,
): boolean {
  return (
    occursIn(line, month) &&
    !archivedBefore(line, month, ctx) &&
    !dayLeftOut(line, month, ctx)
  );
}

/**
 * The line's day in the budget month, before any clamp to its end: the
 * calendar month it falls in, and the date there (a day past that calendar
 * month's end is its last day).
 */
function dayIn(
  dueDay: number,
  month: MonthKey,
  rules: MonthStartRule[],
): { date: IsoDate; exists: boolean } {
  const target =
    dueDay < startDayFor(month, rules) ? addMonths(month, 1) : month;
  const [y, m] = parseMonthKey(target);
  const last = lastDayOfMonth(y, m);
  return {
    date: makeIsoDate(y, m, Math.min(dueDay, last)),
    exists: dueDay <= last,
  };
}

/**
 * Whether a change of the account's start day cut this month short of the
 * line's day: from the 5th to the 2nd in janvier, décembre runs 5 December →
 * 1 January and the 3rd of January is janvier's. The line isn't planned in
 * the cut month, so it keeps one occurrence a month.
 *
 * Only for a month that is the account's own and that a lower start day after
 * it shortened: the budget's own change keeps its clamp (`dueDate`), and so
 * does a month short by the calendar alone (start days 29–31).
 */
function dayLeftOut(
  line: Line,
  month: MonthKey,
  ctx: CalendarContext,
): boolean {
  const rules = lineRules(line, ctx);
  if (rules === ctx.rules || !isDated(line)) return false;
  if (startDayFor(addMonths(month, 1), rules) >= startDayFor(month, rules)) {
    return false;
  }
  const { start, end } = budgetMonthRange(month, rules);
  const budget = budgetMonthRange(month, ctx.rules);
  if (start === budget.start && end === budget.end) return false;
  const day = dayIn(line.dueDay, month, rules);
  return day.exists && day.date > end;
}

function isDated(line: Line): line is Line & { dueDay: number } {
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
  line: Line,
  month: MonthKey,
  ctx: CalendarContext,
): IsoDate | null {
  if (!isDated(line)) return null;
  const rules = lineRules(line, ctx);
  const { date } = dayIn(line.dueDay, month, rules);
  // Never before the start (the start day is the rule's day, clamped the same
  // way); past the end only when the budget month has no such day.
  const { end } = budgetMonthRange(month, rules);
  if (date > end) return end;
  return date;
}

/**
 * Plan's summary figures from `planFor`'s result: _Revenus prévus_,
 * _Dépenses prévues_ (bills paid from a pot left out), _Marge prévue_.
 */
export function planSummary(planned: PlannedLine[]): PlanSummary {
  let income = 0;
  let expenses = 0;
  for (const { line, planned: amount, carried } of planned) {
    if (line.kind === "income") income += amount + carried;
    else if (!(line.kind === "bill" && line.paidFromPotId !== null)) {
      expenses += amount + carried;
    }
  }
  return { income, expenses, margin: income - expenses };
}

/** `ceil(total ÷ count)` each, the last payment takes the remainder. */
export function instalmentSchedule(total: Cents, count: number): Cents[] {
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError(`Instalment count must be 1 or more, got ${count}`);
  }
  if (!Number.isInteger(total)) {
    throw new RangeError(`Instalment total must be whole cents, got ${total}`);
  }
  const each = Math.ceil(total / count);
  const last = total - each * (count - 1);
  if (each <= 0 || last <= 0) {
    throw new RangeError(
      `${total} in ${count} payments leaves a payment of 0 or less`,
    );
  }
  return [...Array.from({ length: count - 1 }, () => each), last];
}

/**
 * Every line occurring in the month, in plan order, with its planned amount.
 * A month skipped by an override still shows, at 0; lines that don't occur or
 * were archived in an earlier budget month are left out.
 *
 * Plan order is group order (`ctx.groups` by `sortOrder`), then line order in
 * the group (`sortOrder`). A line whose group isn't in `ctx.groups` comes last.
 */
export function planFor(month: MonthKey, ctx: PlanContext): PlannedLine[] {
  const groupRank = new Map<string, number>(
    [...ctx.groups]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((g, i) => [g.id, i]),
  );
  const rank = (line: Line) =>
    groupRank.get(line.groupId) ?? Number.MAX_SAFE_INTEGER;
  return ctx.lines
    .filter((line) => plannedIn(line, month, ctx))
    .sort((a, b) => rank(a) - rank(b) || a.sortOrder - b.sortOrder)
    .map((line) => ({
      line,
      month,
      planned: plannedAmount(line, month, ctx),
      override: overrideFor(line, month, ctx),
      carried: ctx.carried
        .filter(
          (c) =>
            c.reason === "rollover" &&
            c.lineId === line.id &&
            c.intoMonth === month,
        )
        .reduce((sum, c) => sum + c.amount, 0),
      dueDate: dueDate(line, month, ctx),
    }));
}
