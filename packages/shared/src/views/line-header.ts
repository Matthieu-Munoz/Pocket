// A line's header in Activity from the local state: what
// `load-line-header.ts` reads, the same shapes, `planned` included. Pure.
import type { LineProgress } from "../api/months";
import type { Group } from "../domain/groups";
import type { Line } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { MonthStartRule } from "../engine/calendar";
import { planFor } from "../engine/schedule";
import type { Cents } from "../format/money";
import type { LocalState } from "../local/types";
import type { HomeMonthKind } from "../ui/home";
import { monthInputWithRules } from "./month-input";
import { type MoveOffer, movesOf, shownMonth } from "./months";
import { inReadScope } from "./read-scope";
import {
  listGroupsOf,
  listLinesOf,
  listPotsOf,
  monthSummaryOf,
  settingsResponseOf,
} from "./services";

export type LineHeaderBundle = {
  month: MonthKey;
  current: MonthKey;
  kind: HomeMonthKind;
  rules: MonthStartRule[];
  progress: LineProgress;
  line: Line;
  /** What the line plans for the month (its override or its amount, carried included). */
  planned: Cents;
  group: Group | undefined;
  move: MoveOffer | null;
  /** Savings lines filling a pot a bill is paid from (_Provision_). */
  provisions: Id[];
} | null;

/** Null when setup isn't done, the month unknown, or the line has no progress (not spending). */
export function lineHeaderBundle(
  state: LocalState,
  options: Parameters<typeof lineHeaderBundleOnce>[1],
): LineHeaderBundle {
  return inReadScope(state, () => lineHeaderBundleOnce(state, options));
}

// lineHeaderBundle, outside its read scope.
function lineHeaderBundleOnce(
  state: LocalState,
  {
    today,
    lineId,
    month,
  }: { today: IsoDate; lineId: Id; month?: MonthKey | null },
): LineHeaderBundle {
  const { settings, rules } = settingsResponseOf(state);
  if (settings.setupDoneAt === null || rules.length === 0) return null;
  const shown = shownMonth(state, today, month);
  if (!shown) return null;
  const summary = monthSummaryOf(state, shown.info.month, today);
  if (!summary) return null;
  const lines = [
    ...listLinesOf(state).lines,
    ...listLinesOf(state, { archived: true }).lines,
  ];
  const line = lines.find((l) => l.id === lineId);
  const progress = summary.lines.find((p) => p.lineId === lineId);
  if (!line || !progress) return null;
  const pots = listPotsOf(state).map((p) => ({ id: p.id, name: p.name }));
  const moves = movesOf(state, shown, summary, lines, pots, today, lineId);
  const plan = planFor(
    shown.info.month,
    monthInputWithRules(state, rules, shown.info.month),
  );
  const row = plan.find((p) => p.line.id === lineId);
  const provisionPots = new Set(
    lines.flatMap((l) => (l.paidFromPotId ? [l.paidFromPotId] : [])),
  );
  return {
    month: shown.info.month,
    current: shown.current,
    kind: shown.kind,
    rules,
    progress,
    line,
    planned: row ? row.planned + row.carried : 0,
    group: [
      ...listGroupsOf(state),
      ...listGroupsOf(state, { archived: true }),
    ].find((g) => g.id === line.groupId),
    move: moves[lineId] ?? null,
    provisions: lines
      .filter(
        (l) =>
          l.kind === "savings" &&
          l.potId !== null &&
          provisionPots.has(l.potId),
      )
      .map((l) => l.id),
  };
}
