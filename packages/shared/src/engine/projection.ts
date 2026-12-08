// Coming months and the year grid (docs/spec/02-concepts.md#coming-months,
// docs/design/screens/ahead.md). Implemented in Phase 5 (engine-close).
import type { IsoDate, MonthKey } from "../domain/primitives";
import { notImplemented } from "./stub";
import type { ComingMonth, Milestone, PlanContext, YearGridRow } from "./types";

/** `count` budget months from `from`, from the plan alone: margin, pot and loan balances at each month's end. */
export function comingMonths(
  ctx: PlanContext,
  from: MonthKey,
  count: number,
): ComingMonth[] {
  return notImplemented("projection.comingMonths", ctx, from, count);
}

/** Projection chips over the same months: pot targets, loan ends, pot-paid bills, pot shortfalls, over-planned months. */
export function milestones(
  ctx: PlanContext,
  from: MonthKey,
  count: number,
): Milestone[] {
  return notImplemented("projection.milestones", ctx, from, count);
}

/** The year view: a row per group, line and hors plan, planned and actual per month. */
export function yearGrid(
  ctx: PlanContext,
  year: number,
  today: IsoDate,
): YearGridRow[] {
  return notImplemented("projection.yearGrid", ctx, year, today);
}
