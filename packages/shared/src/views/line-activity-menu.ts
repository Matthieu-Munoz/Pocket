// The menu of Activité filtered by a line (activity.md § Filtered by a
// line), the same on both apps: _Ajouter une dépense_ on the line, _Modifier
// la ligne_, _Changer pour ce mois seulement_ (the override sheet, its month
// fixed on the one shown) and, when the line is over, _Prendre sur une autre
// ligne_. What can't be done in that month is left out: a closed month's
// amounts don't change, a month the line doesn't plan (`plannedIn`) has none
// to change, and nothing is recorded ahead of time. Pure.
import { ledgerCalendar } from "../commands/late-changes";
import type { Line } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { lineRules } from "../engine/account-months";
import { budgetMonthRange, type MonthStartRule } from "../engine/calendar";
import { plannedIn } from "../engine/schedule";
import type { Cents } from "../format/money";
import type { LocalState } from "../local/types";
import { HOME_COPY } from "../ui/home";
import { lineHeaderBundle } from "./line-header";

export type LineActivityAction =
  /** Add on the line; `date`: a past month's last day, null for today. */
  | { kind: "add"; type: "expense" | "income"; date: IsoDate | null }
  | { kind: "edit" }
  | { kind: "overrideMonth"; month: MonthKey }
  | { kind: "move"; amount: Cents };

export type LineActivityItem = { label: string; action: LineActivityAction };

/**
 * The day Add opens on from a month's page, so what it records lands in the
 * month shown: a past month's last day; null for the current month, where Add
 * opens on today, and for a month ahead, which takes none.
 */
export function addDateIn(
  month: MonthKey,
  rules: MonthStartRule[],
  today: IsoDate,
): IsoDate | null {
  const { end } = budgetMonthRange(month, rules);
  return end < today ? end : null;
}

/** The menu of `lineId` in `month`; null for a line that is gone. */
export function lineActivityMenu(
  state: LocalState,
  { lineId, month, today }: { lineId: Id; month: MonthKey; today: IsoDate },
): { line: Line; items: LineActivityItem[] } | null {
  const line = state.get("line", lineId);
  if (!line) return null;
  const calendar = ledgerCalendar(state);
  if (calendar.rules.length === 0) return null;
  const items: LineActivityItem[] = [];
  const rules = lineRules(line, calendar);
  const type =
    line.kind === "spending"
      ? "expense"
      : line.kind === "income"
        ? "income"
        : null;
  if (
    type &&
    line.archivedAt === null &&
    budgetMonthRange(month, rules).start <= today
  )
    items.push({
      label: type === "expense" ? "Ajouter une dépense" : "Ajouter un revenu",
      action: { kind: "add", type, date: addDateIn(month, rules, today) },
    });
  items.push({ label: HOME_COPY.editLine, action: { kind: "edit" } });
  const closed = state
    .all("monthClose")
    .some((c) => c.month === month && c.reopenedAt === null);
  if (!closed && plannedIn(line, month, calendar))
    items.push({
      label: "Changer pour ce mois seulement",
      action: { kind: "overrideMonth", month },
    });
  const over = lineHeaderBundle(state, { today, month, lineId })?.move?.over;
  if (!closed && over)
    items.push({
      label: HOME_COPY.move,
      action: { kind: "move", amount: over },
    });
  return { line, items };
}
