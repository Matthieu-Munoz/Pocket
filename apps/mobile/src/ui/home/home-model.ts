// Home on the phone (plan 2026-12-09, Task MH1, Decisions: the phone's
// figures). A cached month's figures come from the engine run on the phone's
// `MonthInput` (`summaryFromInput`, the same bundle the server answers for
// `GET months/:month/summary`); a past month outside the cache comes as the
// server's summary. Either way `homeModel` words it with the home-shared
// helpers (`@pocket/shared` ui/home), so the phone says what the web says.
// Pure: no clock, no React.
import {
  type Account,
  type BreakdownView,
  bannerFor,
  breakdownRows,
  budgetMonthOf,
  type CarriedEntry,
  type Cents,
  type CheckInBanner,
  countedMonthOf,
  type DueItem,
  type Group,
  type HeroView,
  HOME_COPY,
  type HomeBanner,
  type HomeMonthKind,
  heroView,
  homeMonthKind,
  type Id,
  type IsoDate,
  type Line,
  type LineProgressView,
  leftToSpend,
  lineMonthKind,
  lineProgressView,
  type MonthClose,
  type MonthInput,
  type MonthKey,
  type MonthStartRule,
  type MoveSheetView,
  monthOverAfter,
  monthRowsOf,
  moveSheetView,
  moveSources,
  openingOf,
  pendingTransfersKey,
  planFor,
  planSummary,
  potCovered,
  type Settings,
  type ShownMonthSummary,
  type UnplannedSummary,
  type UnplannedView,
  type UpcomingView,
  unplannedView,
  upcomingView,
} from "@pocket/shared";
import { monthToCloseFor } from "@/data/close";
import type { LocalData } from "@/data/view";
import { type PendingItem, pendingItem } from "../accounts/comptes-model";
import { potChipLabel } from "../add/pot-payment";
import { closeLabel } from "../close/close-model";
import { rulesOrDefault } from "../plan/plan-data";
import { resumeTarget, setupStateOf } from "../setup/route";
import { SETUP_PHASE_STEPS } from "../setup/steps";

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

/**
 * _Hors plan_: expenses − refunds with no line this month, and how many
 * expenses, as the server counts them (`months.ts`): a pot payment counts
 * only what its pot didn't cover (`potCovered`); one its pot covers whole
 * isn't counted.
 */
function unplannedOf(input: MonthInput): UnplannedSummary {
  const lineIds = new Set(input.lines.map((l) => l.id));
  let amount = 0;
  let count = 0;
  for (const tx of input.transactions) {
    if (tx.deletedAt !== null) continue;
    if (tx.lineId !== null && lineIds.has(tx.lineId)) continue;
    const counted = countedMonthOf(tx, input);
    if (counted !== input.month) continue;
    if (tx.type === "expense") {
      const uncovered = tx.amount - potCovered(tx, input.pendingTransfers);
      if (uncovered <= 0) continue;
      amount += uncovered;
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
): ShownMonthSummary {
  const close = activeClose(input.closes, input.month);
  return {
    month: input.month,
    range: input.range,
    status: close ? "closed" : "open",
    current: input.month === budgetMonthOf(today, input.rules),
    today,
    figures: leftToSpend(input, today),
    plannedMargin: planSummary(
      planFor(input.month, input),
      openingOf(input.month, input.rules),
    ).margin,
    ...monthRowsOf(input, today),
    unplanned: unplannedOf(input),
    close,
    lateChange: lateChangeOf(input.carried, input.month),
    // Home's banner reads the check-in from the cache (`homeCheckIn`, the
    // check-ins and the clock), not from the month's input.
    checkIn: null,
  };
}

// ---- what Home shows ----

export type HomeContext = {
  today: IsoDate;
  rules: MonthStartRule[];
  /** For the accounts with a month of their own. */
  accounts: Account[];
  closes: MonthClose[];
  lines: Line[];
  groups: Group[];
  pots: { id: Id; name: string }[];
  defaultAccountId: Id | null;
};

export function homeContext(data: LocalData, today: IsoDate): HomeContext {
  return {
    today,
    rules: data.rules,
    accounts: data.accounts,
    closes: data.closes,
    lines: data.lines,
    groups: data.groups,
    pots: data.pots.map((p) => ({ id: p.id, name: p.name })),
    defaultAccountId: data.settings.defaultAccountId,
  };
}

export type HomeLineRow = {
  line: Line;
  group: Group | null;
  /** The month the figures are for: the line's account may be in another. */
  month: MonthKey;
  view: LineProgressView;
};

export type HomeUpcomingRow = {
  item: DueItem;
  line: Line;
  group: Group | null;
  view: UpcomingView;
  /** A pot-paid bill: _Payé avec la poche Provision assurance auto_ under the name. */
  potNote: string | null;
  /** The row's sentence, the pot note included. */
  spoken: string;
};

export type HomeModel = {
  month: MonthKey;
  kind: HomeMonthKind;
  /** Over for every active account too (`monthOverAfter`): it can be closed. */
  over: boolean;
  hero: HeroView;
  /** _D’où vient ce chiffre_; null where the hero isn't a sum (future, closed). */
  breakdown: BreakdownView | null;
  lines: HomeLineRow[];
  /** _Aucune dépense au fil du mois prévue._ */
  noLines: boolean;
  upcoming: HomeUpcomingRow[];
  /** A closed month replaces À venir by nothing (all settled). */
  showUpcoming: boolean;
  /** _Tout est passé ce mois-ci_. */
  nothingDue: boolean;
  unplanned: UnplannedView;
};

/** A due item as an Upcoming row (Home's À venir, the close's step 1); null for an unknown line. */
export function upcomingRowFor(
  item: DueItem,
  ctx: Pick<HomeContext, "lines" | "groups" | "pots" | "today">,
  /** Home's month: an item of another one says its own (_· janvier_). */
  shown?: MonthKey,
): HomeUpcomingRow | null {
  const line = ctx.lines.find((l) => l.id === item.lineId);
  if (!line) return null;
  const view = upcomingView(item, line, ctx.today, shown);
  const pot =
    line.paidFromPotId === null
      ? undefined
      : ctx.pots.find((p) => p.id === line.paidFromPotId);
  const potNote = pot ? potChipLabel(pot.name) : null;
  return {
    item,
    line,
    group: ctx.groups.find((g) => g.id === line.groupId) ?? null,
    view,
    potNote,
    spoken: potNote
      ? `${view.spoken.replace(/\.$/, "")}, ${potNote.charAt(0).toLocaleLowerCase("fr-FR")}${potNote.slice(1)}.`
      : view.spoken,
  };
}

/** What `homeMonthKind` and `lineMonthKind` read of a month. */
function monthInfoOf(
  month: MonthKey,
  data: Pick<HomeContext, "rules" | "closes" | "today">,
) {
  return {
    month,
    current: month === budgetMonthOf(data.today, data.rules),
    status: activeClose(data.closes, month)
      ? ("closed" as const)
      : ("open" as const),
  };
}

export function homeModel(
  summary: ShownMonthSummary,
  ctx: HomeContext,
): HomeModel {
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
    // A negative current month names its biggest contributor (M1).
    lines: summary.lines,
    monthLines: summary.monthLines,
    unplanned: summary.unplanned,
    lineNames: ctx.lines.map((l) => ({ id: l.id, name: l.name })),
  });

  const lines: HomeLineRow[] = [];
  for (const progress of summary.lines) {
    const line = lineById.get(progress.lineId);
    if (!line) continue;
    lines.push({
      line,
      group: groupOf(line),
      month: progress.month,
      view: lineProgressView(progress, line, {
        home: true,
        kind: lineMonthKind(
          line,
          monthInfoOf(progress.month, ctx),
          ctx.today,
          ctx,
        ),
        month: progress.month,
        shown: summary.month,
      }),
    });
  }

  const showUpcoming = kind !== "closed";
  const upcoming: HomeUpcomingRow[] = [];
  if (showUpcoming) {
    for (const item of summary.due) {
      if (item.status !== "due" && item.status !== "upcoming") continue;
      const row = upcomingRowFor(item, ctx, summary.month);
      if (row) upcoming.push(row);
    }
  }

  const breakdown =
    kind === "current" || kind === "pastOpen"
      ? breakdownRows(summary.figures, summary.month, {
          kind,
          rules: ctx.rules,
        })
      : null;

  return {
    month: summary.month,
    kind,
    over: ctx.today > monthOverAfter(summary.month, ctx),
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
): { label: string; target: string } | null {
  const state = setupStateOf(settings);
  const target = resumeTarget(state, SETUP_PHASE_STEPS);
  if (target === null) return null;
  return {
    label:
      state.step === SETUP_PHASE_STEPS[0] ? HOME_COPY.start : HOME_COPY.resume,
    target,
  };
}

// ---- the banner ----

/**
 * Home's one banner (home.md § Banners): sync failed, then the month to
 * close (_Novembre est terminé_, the earliest past month without a live
 * close; _Clôturer_ opens its close), then the pending transfers (_180 € à
 * reprendre de la poche Voyage_, _2 virements à faire_; _Voir_ opens Comptes
 * there). The check-in comes in Phase 6. ✕ hides one until its own state
 * changes: the sync-failed banner until its count changes, the month to
 * close for that month until the app starts again (Home's state), the
 * pending one until the set of pending transfers changes, the check-in
 * (_Le point de la semaine_, priority 3; `homeCheckIn` from the cache, Phase
 * 6) for its week until the app starts again. Each kind keeps
 * its own dismissed key (`BannersDismissed`), so closing one never brings
 * another back.
 *
 * With one pending transfer the banner carries its row (`row`, Comptes'
 * `pendingItem`): it is settled on Home with the row's _Ignorer_ and _C’est
 * fait_ (owner round 2, item 9).
 */
export function homeBanner(
  data: Pick<
    LocalData,
    | "pendingTransfers"
    | "closes"
    | "pots"
    | "accounts"
    | "lines"
    | "groups"
    | "transactions"
  >,
  ctx: Pick<HomeContext, "pots" | "rules" | "today">,
  state: {
    failed: number;
    dismissed: BannersDismissed;
    /** The check-in banner due now (`homeCheckIn`), or null. */
    checkIn?: CheckInBanner | null;
  },
): ShownBanner | null {
  const due = state.checkIn ?? null;
  const checkIn =
    due !== null && state.dismissed.checkIn !== due.week ? due : null;
  const failedKey = String(state.failed);
  const pendingKey = pendingTransfersKey(data.pendingTransfers);
  const toClose = monthToCloseFor(
    { closes: data.closes, rules: ctx.rules, accounts: data.accounts },
    ctx.today,
  );
  const banner = bannerFor({
    syncFailed:
      state.failed > 0 && state.dismissed.syncFailed !== failedKey
        ? state.failed
        : 0,
    monthToClose:
      toClose !== null && state.dismissed.monthToClose !== toClose
        ? toClose
        : null,
    checkIn: checkIn === null ? null : { spent: checkIn.spent },
    pendingTransfers:
      state.dismissed.pending === pendingKey ? [] : data.pendingTransfers,
    pots: ctx.pots,
  });
  if (!banner) return null;
  if (banner.kind === "syncFailed")
    return {
      banner,
      slot: "syncFailed",
      dismissKey: failedKey,
      month: null,
      row: null,
    };
  if (banner.kind === "monthToClose" && toClose !== null)
    return {
      banner,
      slot: "monthToClose",
      dismissKey: toClose,
      month: toClose,
      row: null,
    };
  if (banner.kind === "checkIn" && checkIn !== null)
    return {
      banner,
      slot: "checkIn",
      dismissKey: checkIn.week,
      month: null,
      row: null,
    };
  const one = banner.pending?.one ?? null;
  const current = budgetMonthOf(
    ctx.today,
    rulesOrDefault(ctx.rules, ctx.today),
  );
  return {
    banner,
    slot: "pending",
    dismissKey: pendingKey,
    month: null,
    row: one === null ? null : pendingItem(one, data, current),
  };
}

/** Per banner kind, the state its ✕ was pressed on (null: never closed). */
export type BannersDismissed = {
  /** The failed count when closed. */
  syncFailed: string | null;
  /** The month the close banner named when closed. */
  monthToClose: string | null;
  /** `pendingTransfersKey` of the set when closed. */
  pending: string | null;
  /** The check-in's week (its Monday) when closed. */
  checkIn: string | null;
};

export const NONE_DISMISSED: BannersDismissed = {
  syncFailed: null,
  monthToClose: null,
  pending: null,
  checkIn: null,
};

export type ShownBanner = {
  banner: HomeBanner;
  slot: keyof BannersDismissed;
  dismissKey: string;
  /** The month to close, for _Clôturer_ (null on the other kinds). */
  month: MonthKey | null;
  /** The one pending transfer, as its row reads (null on the other kinds and with several). */
  row: PendingItem | null;
};

/** ✕ on the banner shown: only its own kind's key changes. */
export function dismissBanner(
  dismissed: BannersDismissed,
  shown: ShownBanner,
): BannersDismissed {
  return { ...dismissed, [shown.slot]: shown.dismissKey };
}

// ---- the hero's button ----

export type HeroAction = {
  /** _Clôturer novembre_, _Voir la clôture_, _Voir les mois à venir_. */
  label: string;
  /** The month close (`/close/[month]`) or Plan's _À venir_. */
  target: { kind: "close" | "ahead"; month: MonthKey };
};

/**
 * The text button inside the hero card on a month other than the current
 * one (home.md § States): a past unclosed month _Clôturer [mois]_, a closed
 * one _Voir la clôture_, a future one _Voir les mois à venir_. The current
 * month has none (its _Prendre sur une autre ligne_ is the hero's own), nor
 * has a past month not `over` for every active account yet (`HomeModel`).
 */
export function heroAction(
  kind: HomeMonthKind,
  month: MonthKey,
  over: boolean,
): HeroAction | null {
  switch (kind) {
    case "pastOpen":
      if (!over) return null;
      return { label: closeLabel(month), target: { kind: "close", month } };
    case "closed":
      return { label: "Voir la clôture", target: { kind: "close", month } };
    case "future":
      return {
        label: "Voir les mois à venir",
        target: { kind: "ahead", month },
      };
    default:
      return null;
  }
}

// ---- the Valider sheet ----

export type ValidateDefaults = {
  amount: Cents;
  /** The due date if it's today or past, today when validating early. */
  date: IsoDate;
  accountId: Id | null;
  /** _Prévu : 68 €_, in pencil under the field. */
  planned: string;
  /**
   * A pot-paid bill (a provision's): its pot, already set; the sheet shows
   * it and its shortfall, it doesn't change it.
   */
  pot: { id: Id; name: string; label: string } | null;
};

/** The confirm sheet's starting values (patterns § À valider). */
export function validateDefaults(
  item: DueItem,
  ctx: HomeContext,
): ValidateDefaults {
  const line = ctx.lines.find((l) => l.id === item.lineId);
  const pot =
    line?.kind === "bill" && line.paidFromPotId !== null
      ? ctx.pots.find((p) => p.id === line.paidFromPotId)
      : undefined;
  return {
    amount: item.planned,
    // biome-ignore lint/complexity/useMathMinMax: ISO dates, compared as strings
    date: item.dueDate <= ctx.today ? item.dueDate : ctx.today,
    accountId: line?.defaultAccountId ?? ctx.defaultAccountId,
    planned: HOME_COPY.planned(item.planned),
    pot: pot
      ? { id: pot.id, name: pot.name, label: potChipLabel(pot.name) }
      : null,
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
  return HOME_COPY.countsFor(item.month);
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
  const named = ctx.lines.map((l) => ({
    id: l.id,
    name: l.name,
    provision: isProvision(l, ctx.lines),
  }));
  const targetLine =
    target.lineId === null
      ? null
      : (ctx.lines.find((l) => l.id === target.lineId) ?? null);
  const info = monthInfoOf(input.month, { ...input, today: ctx.today });
  const kind = targetLine
    ? lineMonthKind(targetLine, info, ctx.today, input)
    : homeMonthKind(input.month, info, ctx.today);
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
