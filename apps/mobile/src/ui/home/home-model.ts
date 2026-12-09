// Home on the phone (plan 2026-12-09, Task MH1, Decisions: the phone's
// figures). A cached month's figures come from the engine run on the phone's
// `MonthInput` (`summaryFromInput`, the same bundle the server answers for
// `GET months/:month/summary`); a past month outside the cache comes as the
// server's summary. Either way `homeModel` words it with the home-shared
// helpers (`@pocket/shared` ui/home), so the phone says what the web says.
// Pure: no clock, no React.
import {
  type BreakdownView,
  breakdownRows,
  budgetMonthOf,
  type CarriedEntry,
  type Cents,
  type DueItem,
  dueItems,
  formatMoney,
  type Group,
  type HeroView,
  HOME_COPY,
  type HomeMonthKind,
  heroView,
  homeMonthKind,
  type Id,
  type IsoDate,
  type Line,
  type LineProgressView,
  leftToSpend,
  lineProgress,
  lineProgressView,
  type MonthClose,
  type MonthInput,
  type MonthKey,
  type MonthStartRule,
  type MonthSummary,
  type MoveSheetView,
  monthName,
  moveSheetView,
  moveSources,
  NBSP,
  planFor,
  planSummary,
  type Settings,
  type UnplannedSummary,
  type UnplannedView,
  type UpcomingView,
  unplannedView,
  upcomingView,
} from "@pocket/shared";
import type { LocalData } from "@/data/view";
import { resumeTarget, rulesForSetup, setupStateOf } from "../setup/route";
import { SETUP_PHASE_STEPS, setupSteps } from "../setup/steps";

// ---- the bundle, from the phone's input ----

function activeClose(closes: MonthClose[], month: MonthKey): MonthClose | null {
  return closes.find((c) => c.month === month && c.reopenedAt === null) ?? null;
}

function lateChangeOf(carried: CarriedEntry[], month: MonthKey): Cents | null {
  const late = carried.filter(
    (c) => c.reason === "lateChange" && c.fromMonth === month,
  );
  return late.length === 0 ? null : late.reduce((s, c) => s + c.amount, 0);
}

/** _Hors plan_: expenses − refunds with no line this month (pot-paid left out), and how many expenses. */
function unplannedOf(input: MonthInput): UnplannedSummary {
  const lineIds = new Set(input.lines.map((l) => l.id));
  let amount = 0;
  let count = 0;
  for (const tx of input.transactions) {
    if (tx.deletedAt !== null || tx.paidFromPotId !== null) continue;
    if (tx.lineId !== null && lineIds.has(tx.lineId)) continue;
    const counted = tx.countsFor ?? budgetMonthOf(tx.date, input.rules);
    if (counted !== input.month) continue;
    if (tx.type === "expense") {
      amount += tx.amount;
      count += 1;
    } else if (tx.type === "refund") {
      amount -= tx.amount;
    }
  }
  return { amount, count };
}

/**
 * The Home bundle for `input`, as the server's `getMonthSummary` builds it
 * (apps/web/src/server/services/months.ts): the same engine calls on the
 * same input, so the two agree to the cent.
 */
export function summaryFromInput(
  input: MonthInput,
  today: IsoDate,
): MonthSummary {
  const close = activeClose(input.closes, input.month);
  return {
    month: input.month,
    range: input.range,
    status: close ? "closed" : "open",
    current: input.month === budgetMonthOf(today, input.rules),
    today,
    figures: leftToSpend(input, today),
    plannedMargin: planSummary(planFor(input.month, input)).margin,
    lines: lineProgress(input, today),
    due: dueItems(input, today),
    unplanned: unplannedOf(input),
    close,
    lateChange: lateChangeOf(input.carried, input.month),
  };
}

// ---- what Home shows ----

export type HomeContext = {
  today: IsoDate;
  rules: MonthStartRule[];
  lines: Line[];
  groups: Group[];
  pots: { id: Id; name: string }[];
  defaultAccountId: Id | null;
};

export function homeContext(data: LocalData, today: IsoDate): HomeContext {
  return {
    today,
    rules: data.rules,
    lines: data.lines,
    groups: data.groups,
    pots: data.pots.map((p) => ({ id: p.id, name: p.name })),
    defaultAccountId: data.settings.defaultAccountId,
  };
}

export type HomeLineRow = {
  line: Line;
  group: Group | null;
  view: LineProgressView;
};

export type HomeUpcomingRow = {
  item: DueItem;
  line: Line;
  group: Group | null;
  view: UpcomingView;
};

export type HomeModel = {
  month: MonthKey;
  kind: HomeMonthKind;
  hero: HeroView;
  /** _D’où vient ce chiffre_; null where the hero isn't a sum (future, closed). */
  breakdown: BreakdownView | null;
  lines: HomeLineRow[];
  /** _Aucune dépense courante prévue._ */
  noLines: boolean;
  upcoming: HomeUpcomingRow[];
  /** A closed month replaces À venir by nothing (all settled). */
  showUpcoming: boolean;
  /** _Tout est passé ce mois-ci_. */
  nothingDue: boolean;
  unplanned: UnplannedView;
};

export function homeModel(summary: MonthSummary, ctx: HomeContext): HomeModel {
  const kind = homeMonthKind(
    summary.month,
    { current: summary.current, status: summary.status },
    ctx.today,
  );
  const lineById = new Map(ctx.lines.map((l) => [l.id, l]));
  const groupById = new Map(ctx.groups.map((g) => [g.id, g]));
  const groupOf = (line: Line) => groupById.get(line.groupId) ?? null;

  const hero = heroView({
    month: summary.month,
    range: summary.range,
    figures: summary.figures,
    plannedMargin: summary.plannedMargin,
    close: summary.close,
    lateChange: summary.lateChange,
    kind,
    pots: ctx.pots,
  });

  const lines: HomeLineRow[] = [];
  for (const progress of summary.lines) {
    const line = lineById.get(progress.lineId);
    if (!line) continue;
    lines.push({
      line,
      group: groupOf(line),
      view: lineProgressView(progress, line, { kind, month: summary.month }),
    });
  }

  const showUpcoming = kind !== "closed";
  const upcoming: HomeUpcomingRow[] = [];
  if (showUpcoming) {
    for (const item of summary.due) {
      if (item.status !== "due" && item.status !== "upcoming") continue;
      const line = lineById.get(item.lineId);
      if (!line) continue;
      upcoming.push({
        item,
        line,
        group: groupOf(line),
        view: upcomingView(item, line, ctx.today),
      });
    }
  }

  const breakdown =
    kind === "current" || kind === "pastOpen"
      ? breakdownRows(summary.figures, summary.month, { kind })
      : null;

  return {
    month: summary.month,
    kind,
    hero,
    breakdown,
    lines,
    noLines: lines.length === 0,
    upcoming,
    showUpcoming,
    nothingDue: showUpcoming && upcoming.length === 0,
    unplanned: unplannedView(summary.unplanned),
  };
}

// ---- before setup ----

/**
 * Home's empty state while setup isn't done (home.md § States): _Commencer_
 * when it never started, _Reprendre les premiers pas_ at the resume step
 * when it was left; null once done.
 */
export function setupPrompt(
  settings: Pick<Settings, "setupStep" | "setupDoneAt">,
  rules: MonthStartRule[],
  today: IsoDate,
): { label: string; target: string } | null {
  const state = setupStateOf(settings);
  const target = resumeTarget(
    state,
    setupSteps(today, rulesForSetup(rules, today)),
  );
  if (target === null) return null;
  return {
    label:
      state.step === SETUP_PHASE_STEPS[0] ? HOME_COPY.start : HOME_COPY.resume,
    target,
  };
}

// ---- the Valider sheet ----

export type ValidateDefaults = {
  amount: Cents;
  /** The due date if it's today or past, today when validating early. */
  date: IsoDate;
  accountId: Id | null;
  /** _Prévu : 68 €_, in pencil under the field. */
  planned: string;
};

/** The confirm sheet's starting values (patterns § À valider). */
export function validateDefaults(
  item: DueItem,
  ctx: HomeContext,
): ValidateDefaults {
  const line = ctx.lines.find((l) => l.id === item.lineId);
  return {
    amount: item.planned,
    // biome-ignore lint/complexity/useMathMinMax: ISO dates, compared as strings
    date: item.dueDate <= ctx.today ? item.dueDate : ctx.today,
    accountId: line?.defaultAccountId ?? ctx.defaultAccountId,
    planned: `Prévu${NBSP}: ${formatMoney(item.planned)}`,
  };
}

/**
 * _Compte pour novembre_: shown when the chosen date falls in another budget
 * month than the item's (a validated item always counts for its month).
 */
export function countsForText(
  item: Pick<DueItem, "month">,
  date: IsoDate,
  ctx: Pick<HomeContext, "rules">,
): string | null {
  if (ctx.rules.length === 0) return null;
  if (budgetMonthOf(date, ctx.rules) === item.month) return null;
  const [, m] = item.month.split("-").map(Number) as [number, number];
  return `Compte pour ${monthName(m, "long")}`;
}

// ---- the Move money sheet ----

export type MoveTarget = { lineId: Id | null; amount: Cents };

export type MoveSheetModel = {
  view: MoveSheetView;
  /** Every source, for the radio rows (in the sections' order). */
  sources: Id[];
};

/** A savings line whose pot pays a bill: named _la provision_ when the label is too long. */
function isProvision(line: Line, lines: Line[]): boolean {
  return (
    line.kind === "savings" &&
    line.potId !== null &&
    lines.some((l) => l.kind === "bill" && l.paidFromPotId === line.potId)
  );
}

/** The sheet's text for a target (an over line, or the hero's shortfall). */
export function moveSheetInput(
  input: MonthInput,
  ctx: HomeContext,
  target: MoveTarget,
  choice: { selected: Id | null; amount: Cents | null } = {
    selected: null,
    amount: target.amount,
  },
): MoveSheetModel {
  const sources = moveSources(input, ctx.today, target);
  const kind = homeMonthKind(
    input.month,
    {
      current: input.month === budgetMonthOf(ctx.today, input.rules),
      status: activeClose(input.closes, input.month) ? "closed" : "open",
    },
    ctx.today,
  );
  const named = ctx.lines.map((l) => ({
    id: l.id,
    name: l.name,
    provision: isProvision(l, ctx.lines),
  }));
  const targetLine =
    target.lineId === null
      ? null
      : (ctx.lines.find((l) => l.id === target.lineId) ?? null);
  const view = moveSheetView({
    kind,
    month: input.month,
    target: targetLine ? { name: targetLine.name } : null,
    over: target.amount,
    sources,
    lines: named,
    selected: choice.selected,
    amount: choice.amount,
  });
  return {
    view,
    sources: [
      ...(view.spending?.rows ?? []),
      ...(view.savings?.rows ?? []),
    ].map((r) => r.lineId),
  };
}
