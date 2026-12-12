// What several bundles share: the month a screen shows (`homeMonth` on the
// web: the asked month when it exists, today's otherwise) and the moves a
// month offers (Home and a line's header). Pure.
import type { MonthInfo, MonthSummary } from "../api/months";
import type { Line } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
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
import { listMonthsOf } from "./services";
import { rulesOf } from "./support";

/** The key of the negative hero's move in `moves` (`HERO_MOVE` on the web). */
export const HERO_MOVE = "hero";

/** A move a screen offers: its target, the amount to prefill, its sources. */
export type MoveOffer = {
  target: Id | null;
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

/** Each move the month offers, by target line id and `HERO_MOVE` (load-home.ts). */
export function movesOf(
  state: LocalState,
  shown: ShownMonth,
  summary: MonthSummary,
  lines: readonly Line[],
  pots: { id: Id; name: string }[],
  today: IsoDate,
  only?: Id,
): Record<string, MoveOffer> {
  const wanted: { target: Id | null; over: Cents }[] = [];
  if (shown.kind === "closed") return {};
  const ctx = { kind: shown.kind, month: shown.info.month };
  for (const progress of summary.lines) {
    if (only !== undefined && progress.lineId !== only) continue;
    const line = lines.find((l) => l.id === progress.lineId);
    const over = line ? lineProgressView(progress, line, ctx).move : null;
    if (over !== null) wanted.push({ target: progress.lineId, over });
  }
  if (only === undefined) {
    const hero = heroView({ ...summary, kind: shown.kind, pots });
    if (hero.button === "move")
      wanted.push({ target: null, over: hero.shortfall });
  }
  const moves: Record<string, MoveOffer> = {};
  if (wanted.length === 0) return moves;
  const input = monthInputWithRules(state, rulesOf(state), shown.info.month);
  for (const offer of wanted) {
    moves[offer.target ?? HERO_MOVE] = {
      ...offer,
      sources: moveSources(input, today, {
        lineId: offer.target,
        amount: offer.over,
      }),
    };
  }
  return moves;
}
