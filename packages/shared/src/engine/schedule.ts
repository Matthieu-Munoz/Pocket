// Line schedules and the plan (docs/spec/02-concepts.md#line, #weekly-lines,
// #instalment-purchase, #plan). Implemented in Phase 1 (engine-schedule).
import type { Frequency, Line } from "../domain/lines";
import type { Cents, IsoDate, MonthKey } from "../domain/primitives";
import { type MonthStartRule, monthsBetween } from "./calendar";
import { notImplemented } from "./stub";
import type { PlanContext, PlannedLine, PlanSummary } from "./types";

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

/** Months between two occurrences, by frequency (`once` is handled apart). */
const EVERY_N_MONTHS: Record<Exclude<Frequency, "once">, number> = {
  monthly: 1,
  weekly: 1,
  every2: 2,
  every3: 3,
  every6: 6,
  yearly: 12,
};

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
  return notImplemented("schedule.plannedAmount", line, month, ctx);
}

/**
 * A dated line's due date in the budget month: its due day in the calendar
 * month the budget month starts in, or in the next one when that day comes
 * before the start day; a day past a month's end falls on its last day. Null
 * for spending lines.
 */
export function dueDate(
  line: Line,
  month: MonthKey,
  rules: MonthStartRule[],
): IsoDate | null {
  return notImplemented("schedule.dueDate", line, month, rules);
}

/**
 * Plan's summary figures from `planFor`'s result: _Revenus prévus_,
 * _Dépenses prévues_ (bills paid from a pot left out), _Marge prévue_.
 */
export function planSummary(planned: PlannedLine[]): PlanSummary {
  return notImplemented("schedule.planSummary", planned);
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

/** Every line occurring in the month, in plan order, with its planned amount. */
export function planFor(month: MonthKey, ctx: PlanContext): PlannedLine[] {
  return notImplemented("schedule.planFor", month, ctx);
}
