// What several bundles share: the month a screen shows (`homeMonth` on the
// web: the asked month when it exists, today's otherwise) and the moves a
// month offers (Home and a line's header). Pure.
import type { LineProgress, MonthInfo } from "../api/months";
import { ledgerCalendar } from "../commands/late-changes";
import type { Line } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import {
  type CalendarContext,
  lineMonthOf,
  lineRules,
} from "../engine/account-months";
import { moveSources } from "../engine/month";
import type { MoveSources } from "../engine/types";
import type { Cents } from "../format/money";
import type { LocalState } from "../local/types";
import {
  type HomeMonthKind,
  heroView,
  homeMonthKind,
  lineProgressView,
} from "../ui/home";
import { monthInputWithRules } from "./month-input";
import { scoped } from "./read-scope";
import { listMonthsOf, type ShownMonthSummary } from "./services";
import { rulesOf } from "./support";

/** The key of the negative hero's move in `moves` (`HERO_MOVE` on the web). */
export const HERO_MOVE = "hero";

/** A move a screen offers: its target, the amount to prefill, its sources. */
export type MoveOffer = {
  target: Id | null;
  /** The month the money moves in: the target line's own, else the one shown. */
  month: MonthKey;
  over: Cents;
  sources: MoveSources;
};

export type ShownMonth = {
  months: MonthInfo[];
  info: MonthInfo;
  /** Today's budget month. */
  current: MonthKey;
  kind: HomeMonthKind;
};

/** The month shown: `month` when listed, today's otherwise; null before setup's start day. */
export function shownMonth(
  state: LocalState,
  today: IsoDate,
  month?: MonthKey | null,
): ShownMonth | null {
  const list = listMonthsOf(state, today);
  if (!list) return null;
  const { months } = list;
  const info =
    (month ? months.find((m) => m.month === month) : undefined) ??
    months.find((m) => m.current);
  if (!info) return null;
  const current = months.find((m) => m.current)?.month ?? info.month;
  return {
    months,
    info,
    current,
    kind: homeMonthKind(info.month, info, today),
  };
}

/**
 * Which month `month` is for the line: its account's, when it has one of its
 * own (on 3 January, janvier is the current month of a line on an account on
 * the 2nd), else the budget's (`homeMonthKind`).
 */
export function lineMonthKind(
  line: Pick<Line, "defaultAccountId">,
  info: Pick<MonthInfo, "month" | "current" | "status">,
  today: IsoDate,
  ctx: CalendarContext,
): HomeMonthKind {
  if (lineRules(line, ctx) === ctx.rules || info.status === "closed") {
    return homeMonthKind(info.month, info, today);
  }
  const current = lineMonthOf(line, today, ctx);
  if (info.month === current) return "current";
  return info.month > current ? "future" : "pastOpen";
}

/**
 * Each line's `lineMonthKind`, by line id, in the month its figures are for
 * (`progress.month`): another one than the month shown when its account has
 * its own, with that month's own status.
 */
export function lineKindsOf(
  shown: Pick<ShownMonth, "months">,
  progress: readonly LineProgress[],
  lines: readonly Line[],
  today: IsoDate,
  ctx: CalendarContext,
): Record<Id, HomeMonthKind> {
  const kinds: Record<Id, HomeMonthKind> = {};
  for (const { lineId, month } of progress) {
    const line = lines.find((l) => l.id === lineId);
    if (!line) continue;
    const info = shown.months.find((m) => m.month === month) ?? {
      month,
      current: false,
      status: "open" as const,
    };
    kinds[lineId] = lineMonthKind(line, info, today, ctx);
  }
  return kinds;
}

/** Each move the month offers, by target line id and `HERO_MOVE` (load-home.ts). */
export function movesOf(
  state: LocalState,
  shown: ShownMonth,
  summary: ShownMonthSummary,
  lines: readonly Line[],
  pots: { id: Id; name: string }[],
  today: IsoDate,
): Record<string, MoveOffer> {
  if (shown.kind === "closed") return {};
  const { month } = shown.info;
  const moves: Record<string, MoveOffer> = {};
  const calendar = ledgerCalendar(state, rulesOf(state));
  const kinds = lineKindsOf(shown, summary.lines, lines, today, calendar);
  for (const progress of summary.lines) {
    const line = lines.find((l) => l.id === progress.lineId);
    const kind = kinds[progress.lineId];
    const offer =
      line && kind ? lineMoveOf(state, progress, line, kind, today) : null;
    if (offer) moves[progress.lineId] = offer;
  }
  const hero = heroView({ ...summary, kind: shown.kind, pots });
  if (hero.button === "move") {
    moves[HERO_MOVE] = offerOf(state, month, null, hero.shortfall, today);
  }
  return moves;
}

/**
 * A line's move in the month its figures are for (`kind` is that month's), or
 * null when it isn't over or that month is closed.
 */
export function lineMoveOf(
  state: LocalState,
  progress: LineProgress,
  line: Line,
  kind: HomeMonthKind,
  today: IsoDate,
): MoveOffer | null {
  const { month } = progress;
  const over = lineProgressView(progress, line, { kind, month }).move;
  return over === null ? null : offerOf(state, month, line.id, over, today);
}

function offerOf(
  state: LocalState,
  month: MonthKey,
  target: Id | null,
  over: Cents,
  today: IsoDate,
): MoveOffer {
  const input = scoped(state, `moveInput:${month}`, () =>
    monthInputWithRules(state, rulesOf(state), month),
  );
  return {
    target,
    month,
    over,
    sources: moveSources(input, today, { lineId: target, amount: over }),
  };
}
