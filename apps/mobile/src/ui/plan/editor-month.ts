// The line editor and the Plan row it was opened from (plan.md § Line
// editor; audit P10 and P4). The editor reads the month as Plan does
// (`planView` over `planBundle`, every month from the local store), so its
// sentence names the month's amount when a rollover or an
// override changes it (_120 € tous les mois ; 150 € en décembre, dont 30 €
// reportés de novembre_), and its menu carries the group's actions when the
// line is its group's only row (the group then has no header of its own).
import {
  type Cents,
  type EditorMonthAmount,
  liveClose,
  type MonthKey,
  type PlanContext,
} from "@pocket/shared";
import { groupBands, movable } from "./group-order";
import type { LineForm } from "./line-form";
import type { PlanView } from "./plan-data";

export type EditorMonth = {
  /** The month's planned line, for `editorSummary`; null when not planned (not due, not in the month). */
  monthAmount: EditorMonthAmount | null;
  /** The line is its group's only row this month: one row, no header (P4). */
  onlyRow: boolean;
  /** Its group has another one in its band: _Déplacer_ has somewhere to go. */
  groupMoves: boolean;
};

export function editorMonth(
  view: PlanView,
  lineId: string,
  /** What the view was built from: every group's lines, a closed month's closes and carries. */
  ctx: Pick<PlanContext, "groups" | "lines" | "closes" | "carried">,
): EditorMonth {
  for (const section of view.sections) {
    const row = section.rows.find((r) => r.planned.line.id === lineId);
    if (!row) continue;
    const p = row.planned;
    return {
      monthAmount:
        row.notDue || row.ignored
          ? null
          : liveClose(ctx.closes, p.month)
            ? closedMonthAmount(p.month, lineId, p.planned + p.carried, ctx)
            : {
                month: p.month,
                planned: p.planned,
                carried: p.carried,
                override: p.override,
              },
      onlyRow: section.rows.length === 1,
      groupMoves: movable(groupBands(ctx), section.group.id),
    };
  }
  return { monthAmount: null, onlyRow: false, groupMoves: false };
}

/**
 * A closed month's amount as the web's editor reads it (its closed plan view
 * and `monthAmountFor`): Plan shows the snapshot's planned amount, which
 * holds the rollover carry in, so the carry is the month's rollover entries
 * for the line and the rest is its plan. The snapshot can't tell an override
 * from the plan, so none is named: with no carry the sentence keeps to the
 * usual schedule rather than say something wrong.
 */
function closedMonthAmount(
  month: MonthKey,
  lineId: string,
  total: Cents,
  ctx: Pick<PlanContext, "carried">,
): EditorMonthAmount {
  const carried = ctx.carried
    .filter(
      (c) =>
        c.intoMonth === month && c.reason === "rollover" && c.lineId === lineId,
    )
    .reduce((sum, c) => sum + c.amount, 0);
  return { month, planned: total - carried, carried, override: null };
}

/** The form fields that decide a month's amount. */
const AMOUNT_FIELDS = [
  "amount",
  "frequency",
  "weekDay",
  "yearMonth",
  "firstMonth",
  "onceMonth",
  "startMonth",
  "endMonth",
] as const satisfies readonly (keyof LineForm)[];

/**
 * Whether the month's amount Plan showed still holds: nothing that sets it
 * changed in the form. Once the amount or the schedule changes, the sentence
 * describes the new schedule alone.
 */
export function sameMonthAmount(start: LineForm, now: LineForm): boolean {
  return AMOUNT_FIELDS.every((f) => start[f] === now[f]);
}
