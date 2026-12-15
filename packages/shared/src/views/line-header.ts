// A line's header in Activity from the local state: what
// `load-line-header.ts` reads, the same shapes, `planned` included. Pure.
import type { LineProgress } from "../api/months";
import { ledgerCalendar } from "../commands/late-changes";
import type { Group } from "../domain/groups";
import type { Line } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { lineMonthOf } from "../engine/account-months";
import type { MonthStartRule } from "../engine/calendar";
import { lineProgress } from "../engine/month";
import { planFor } from "../engine/schedule";
import type { Cents } from "../format/money";
import type { LocalState } from "../local/types";
import type { HomeMonthKind } from "../ui/home";
import { monthInputWithRules } from "./month-input";
import {
  lineMonthKind,
  lineMoveOf,
  type MoveOffer,
  shownMonth,
} from "./months";
import { inReadScope } from "./read-scope";
import { listGroupsOf, listLinesOf, settingsResponseOf } from "./services";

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
  const lines = [
    ...listLinesOf(state).lines,
    ...listLinesOf(state, { archived: true }).lines,
  ];
  const line = lines.find((l) => l.id === lineId);
  if (!line) return null;
  // With no month asked for, the one the line is in: its account's own.
  const calendar = ledgerCalendar(state, rules);
  const shown = shownMonth(
    state,
    today,
    month ?? lineMonthOf(line, today, calendar),
  );
  if (!shown) return null;
  const { month: shownKey } = shown.info;
  const input = monthInputWithRules(state, rules, shownKey);
  const progress = lineProgress(input, today).find((p) => p.lineId === lineId);
  if (!progress) return null;
  const kind = lineMonthKind(line, shown.info, today, calendar);
  const row = planFor(shownKey, input).find((p) => p.line.id === lineId);
  const provisionPots = new Set(
    lines.flatMap((l) => (l.paidFromPotId ? [l.paidFromPotId] : [])),
  );
  return {
    month: shownKey,
    current: shown.current,
    kind,
    rules,
    progress,
    line,
    planned: row ? row.planned + row.carried : 0,
    group: [
      ...listGroupsOf(state),
      ...listGroupsOf(state, { archived: true }),
    ].find((g) => g.id === line.groupId),
    move: lineMoveOf(state, progress, line, kind, today),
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
