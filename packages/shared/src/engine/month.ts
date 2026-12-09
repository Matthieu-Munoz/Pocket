// This month's figures (docs/spec/02-concepts.md#left-to-spend-this-month-one-pool,
// #line-progress, #rollover, #lines-on-their-day). Implemented in Phase 3
// (engine-month); the pot and loan parts in Phase 4 (engine-pots).
import type { Line } from "../domain/lines";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import { notImplemented } from "./stub";
import type {
  AutomaticEntry,
  DueItem,
  LeftToSpend,
  LineOverrideChange,
  LineProgress,
  MonthInput,
  MoveSources,
  PlanContext,
} from "./types";

/**
 * Left to spend = expected income + carried in − committed − spent; per day
 * and left this week as in the roadmap's rounding rules.
 */
export function leftToSpend(input: MonthInput, today: IsoDate): LeftToSpend {
  return notImplemented("month.leftToSpend", input, today);
}

/** Spending lines in plan order: planned (rollover and overrides included) vs spent, and the week for weekly lines. */
export function lineProgress(
  input: MonthInput,
  today: IsoDate,
): LineProgress[] {
  return notImplemented("month.lineProgress", input, today);
}

/** Dated lines' occurrences this month, by due date: upcoming, due, settled or skipped. */
export function dueItems(input: MonthInput, today: IsoDate): DueItem[] {
  return notImplemented("month.dueItems", input, today);
}

/**
 * Automatic lines due by today with no entry this month, live or deleted (a
 * deleted one comes back as a due item, never re-logged silently).
 */
export function automaticToLog(
  input: MonthInput,
  today: IsoDate,
): AutomaticEntry[] {
  return notImplemented("month.automaticToLog", input, today);
}

/** Subscription lines: what they cost per month and per year. */
export function subscriptionTotals(
  lines: Line[],
  month: MonthKey,
  ctx: PlanContext,
): { monthly: Cents; yearly: Cents } {
  return notImplemented("month.subscriptionTotals", lines, month, ctx);
}

/**
 * _Prendre sur une autre ligne_: the overrides to write for this month. A
 * monthly line gets its new planned amount; a weekly line an extra on top of
 * weekly × days ÷ 7. `to` is null for the move from a negative hero: only the
 * source's override is written.
 */
export function moveMoney(
  input: MonthInput,
  from: Id,
  to: Id | null,
  amount: Cents,
): LineOverrideChange[] {
  return notImplemented("month.moveMoney", input, from, to, amount);
}

/**
 * The lines money can be taken from for `target` this month: spending lines
 * with room (never the target itself), then unsettled savings lines due this
 * month; bills never. `target.lineId` null (a negative hero): savings only.
 */
export function moveSources(
  input: MonthInput,
  today: IsoDate,
  target: { lineId: Id | null; amount: Cents },
): MoveSources {
  return notImplemented("month.moveSources", input, today, target);
}
