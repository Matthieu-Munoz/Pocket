// Reports (docs/design/screens/reports.md). Implemented in Phase 5
// (engine-close).
import type { MonthKey } from "../domain/primitives";
import { notImplemented } from "./stub";
import type { GroupTotal, MonthInput, MonthTotals, PlanContext } from "./types";

/** Entrées, Dépenses, Épargné per budget month, `from` to `to` included. */
export function monthlyTotals(
  ctx: PlanContext,
  from: MonthKey,
  to: MonthKey,
): MonthTotals[] {
  return notImplemented("reports.monthlyTotals", ctx, from, to);
}

/** Spending per group this month (expenses − refunds on its spending lines), in plan order. */
export function spendingByGroup(input: MonthInput): GroupTotal[] {
  return notImplemented("reports.spendingByGroup", input);
}
