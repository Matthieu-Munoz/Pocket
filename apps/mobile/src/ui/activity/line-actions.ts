// What Activity filtered by a line does (activity.md § Filtered by a line),
// apart from drawing it: the overflow's items (`lineActivityMenu`), the override
// sheet's save and the move sheet's callbacks. The override and moving
// money are commands on the phone's store, offline too (local-first, Task
// RMT1). _Changer pour
// ce mois seulement_ is the override sheet with the month fixed, and saving
// it writes that month's override, never the line. A move that may have
// landed (MoveSheet hid itself, then `onUncertain`) reloads the cache and
// says what went wrong, instead of offering to send it again. Pure, with its
// effects passed in.
import type { Cents, Id, LineActivityAction, MonthKey } from "@pocket/shared";

/** The sheet open over the screen. */
export type LineSheet =
  | { kind: "override"; month: MonthKey; fixed: true }
  | { kind: "move"; amount: Cents };

export function lineActivityActions(deps: {
  lineId: Id;
  /** The month's override (`lineOverride.put`); rejects when refused. */
  putOverride: (lineId: Id, month: MonthKey, amount: Cents) => Promise<void>;
  refresh: () => Promise<unknown>;
  show: (snack: { message: string }) => void;
  edit: () => void;
  /** Add on the line, in the month shown. */
  add: (on: Extract<LineActivityAction, { kind: "add" }>) => void;
  setSheet: (sheet: LineSheet | null) => void;
}) {
  return {
    onMenu(action: LineActivityAction): void {
      if (action.kind === "edit") deps.edit();
      else if (action.kind === "add") deps.add(action);
      else if (action.kind === "overrideMonth")
        deps.setSheet({ kind: "override", month: action.month, fixed: true });
      else deps.setSheet({ kind: "move", amount: action.amount });
    },
    /** The override sheet's save: throws when refused, so the sheet says why. */
    async saveOverride(month: MonthKey, amount: Cents): Promise<void> {
      await deps.putOverride(deps.lineId, month, amount);
    },
    closeSheet(): void {
      deps.setSheet(null);
    },
    onUncertain(message: string): void {
      deps.refresh().catch(() => {});
      deps.show({ message });
    },
  };
}
