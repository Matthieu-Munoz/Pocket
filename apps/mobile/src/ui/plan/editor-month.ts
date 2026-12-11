// The line editor and the Plan row it was opened from (plan.md § Line
// editor; audit P10 and P4). The editor reads the month as Plan does
// (`planView` over the cache, or the server's summary for a month older than
// the cache), so its sentence names the month's amount when a rollover or an
// override changes it (_120 € tous les mois ; 150 € en décembre, dont 30 €
// reportés de novembre_), and its menu carries the group's actions when the
// line is its group's only row (the group then has no header of its own).
import type { EditorMonthAmount } from "@pocket/shared";
import type { LineForm } from "./line-form";
import type { PlanView } from "./plan-data";

export type EditorMonth = {
  /** The month's planned line, for `editorSummary`; null when not planned (not due, not in the month). */
  monthAmount: EditorMonthAmount | null;
  /** The line is its group's only row this month: one row, no header (P4). */
  onlyRow: boolean;
};

export function editorMonth(view: PlanView, lineId: string): EditorMonth {
  for (const section of view.sections) {
    const row = section.rows.find((r) => r.planned.line.id === lineId);
    if (!row) continue;
    const p = row.planned;
    return {
      monthAmount: row.notDue
        ? null
        : {
            month: p.month,
            planned: p.planned,
            carried: p.carried,
            override: p.override,
          },
      onlyRow: section.rows.length === 1,
    };
  }
  return { monthAmount: null, onlyRow: false };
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
