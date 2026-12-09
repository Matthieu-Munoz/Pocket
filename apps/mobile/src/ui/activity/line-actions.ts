// What Activity filtered by a line does (activity.md § Filtered by a line),
// apart from drawing it: the overflow's items (`lineMenu`), the override
// sheet's save and the move sheet's callbacks. Plan writes and moving money
// go online: offline, _Disponible en ligne_ and nothing opens. _Changer pour
// ce mois seulement_ is the override sheet with the month fixed, and saving
// it writes that month's override, never the line. A move that may have
// landed (MoveSheet hid itself, then `onUncertain`) reloads the cache and
// says what went wrong, instead of offering to send it again. Pure, with its
// effects passed in.
import {
  type ApiClient,
  type Cents,
  HOME_COPY,
  type Id,
  type MonthKey,
} from "@pocket/shared";
import type { LineMenuAction } from "./line-menu";

/** The sheet open over the screen. */
export type LineSheet =
  | { kind: "override"; month: MonthKey; fixed: true }
  | { kind: "move"; amount: Cents };

export function lineActivityActions(deps: {
  lineId: Id;
  online: boolean;
  /** How far over plan the line is (what to take), or null when it isn't. */
  moveAmount: Cents | null;
  api: Pick<ApiClient, "lineOverridesPut">;
  refresh: () => Promise<unknown>;
  show: (snack: { message: string }) => void;
  edit: () => void;
  setSheet: (sheet: LineSheet | null) => void;
}) {
  const whenOnline = (go: () => void) => {
    if (deps.online) go();
    else deps.show({ message: HOME_COPY.onlineOnly });
  };
  return {
    onMenu(action: LineMenuAction): void {
      if (action.kind === "edit") deps.edit();
      else if (action.kind === "overrideMonth")
        whenOnline(() =>
          deps.setSheet({ kind: "override", month: action.month, fixed: true }),
        );
      else
        whenOnline(() => {
          if (deps.moveAmount !== null)
            deps.setSheet({ kind: "move", amount: deps.moveAmount });
        });
    },
    /** The override sheet's save: throws when refused, so the sheet says why. */
    async saveOverride(month: MonthKey, amount: Cents): Promise<void> {
      await deps.api.lineOverridesPut({
        params: { id: deps.lineId, month },
        body: { amount },
      });
      await deps.refresh().catch(() => {});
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
