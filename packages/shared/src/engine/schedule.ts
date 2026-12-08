// Line schedules and the plan (docs/spec/02-concepts.md#line, #weekly-lines,
// #instalment-purchase, #plan). Implemented in Phase 1 (engine-schedule).
import { DATED_LINE_KINDS, type Frequency, type Line } from "../domain/lines";
import {
  type Cents,
  type IsoDate,
  lastDayOfMonth,
  type MonthKey,
  makeIsoDate,
  POCKET_TIME_ZONE,
  parseMonthKey,
  todayIn,
} from "../domain/primitives";
import {
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  type MonthStartRule,
  monthsBetween,
} from "./calendar";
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
 * The amount planned for the month: 0 if it doesn't occur; the override when
 * there is one; weekly lines `Math.round(weekly × days ÷ 7)` plus the override
 * as an extra. Rollover carry not included.
 */
export function plannedAmount(
  line: Line,
  month: MonthKey,
  ctx: PlanContext,
): Cents {
  if (archivedBefore(line, month, ctx.rules) || !occursIn(line, month)) {
    return 0;
  }
  const override = overrideFor(line, month, ctx);
  if (line.frequency === "weekly") {
    const { days } = budgetMonthRange(month, ctx.rules);
    const weekly = Math.round((line.amount * days) / 7);
    return Math.max(0, weekly + (override ?? 0));
  }
  return override ?? line.amount;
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
 * `archivedAt`), and nothing after it; its schedule is untouched, so
 * unarchiving brings the later months back.
 */
function archivedBefore(
  line: Line,
  month: MonthKey,
  rules: MonthStartRule[],
): boolean {
  if (line.archivedAt === null) return false;
  const archivedOn = todayIn(POCKET_TIME_ZONE, new Date(line.archivedAt));
  return month > budgetMonthOf(archivedOn, rules);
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
 * within `budgetMonthRange(month, rules)`.
 */
export function dueDate(
  line: Line,
  month: MonthKey,
  rules: MonthStartRule[],
): IsoDate | null {
  if (!DATED_LINE_KINDS.includes(line.kind) || line.dueDay === null) {
    return null;
  }
  const target =
    line.dueDay < ruleStartDay(month, rules) ? addMonths(month, 1) : month;
  const [y, m] = parseMonthKey(target);
  const date = makeIsoDate(y, m, Math.min(line.dueDay, lastDayOfMonth(y, m)));
  // Never before the start (the start day is the rule's day, clamped the same
  // way); past the end only when the budget month has no such day.
  const { end } = budgetMonthRange(month, rules);
  if (date > end) return end;
  return date;
}

/**
 * The start day the rules set for a month, before the day 29–31 clamp. Same
 * lookup as `budgetMonthRange`: the latest rule from that month or earlier,
 * else the earliest rule.
 */
function ruleStartDay(month: MonthKey, rules: MonthStartRule[]): number {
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
    for (const rule of rules) {
      if (!found || rule.fromMonth < found.fromMonth) found = rule;
    }
  }
  if (!found) throw new Error("No month start rule");
  return found.startDay;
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
 * Plan order is group order, then line order in the group. `PlanContext`
 * carries no groups, so the group order is the order in which groups first
 * appear in `ctx.lines` (callers load lines sorted by group); within a group
 * lines sort by `sortOrder`.
 */
export function planFor(month: MonthKey, ctx: PlanContext): PlannedLine[] {
  const groupRank = new Map<string, number>();
  for (const line of ctx.lines) {
    if (!groupRank.has(line.groupId)) {
      groupRank.set(line.groupId, groupRank.size);
    }
  }
  const rank = (line: Line) => groupRank.get(line.groupId) ?? 0;
  return ctx.lines
    .filter(
      (line) =>
        occursIn(line, month) && !archivedBefore(line, month, ctx.rules),
    )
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
      dueDate: dueDate(line, month, ctx.rules),
    }));
}
