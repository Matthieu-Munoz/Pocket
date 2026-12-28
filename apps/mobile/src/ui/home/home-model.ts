// What Home's sheets and the screens that list due items need beyond the
// shared views (`homeBundle`, `homeObjects`): the phone's data in one
// context, a due item as a row, and the starting values of _Valider_ and of
// the move money sheet. Pure: no clock, no React.
import {
  type Account,
  budgetMonthOf,
  type Cents,
  type DueItem,
  dueConfirmationError,
  dueDestinationError,
  dueItems,
  duePayer,
  type Group,
  HOME_COPY,
  homeMonthKind,
  type Id,
  type IsoDate,
  type Line,
  type LineProgressView,
  lineMonthKind,
  type MonthClose,
  type MonthInput,
  type MonthKey,
  type MonthStartRule,
  type MoveSheetView,
  moveSheetView,
  moveSources,
  type Settings,
  type UpcomingView,
  upcomingView,
} from "@pocket/shared";
import { monthInputFor } from "@/data/month-input";
import type { LocalData } from "@/data/view";
import { potChipLabel } from "../add/pot-payment";
import { resumeTarget, setupStateOf } from "../setup/route";
import { SETUP_PHASE_STEPS } from "../setup/steps";

// ---- the bundle, from the phone's input ----

function activeClose(closes: MonthClose[], month: MonthKey): MonthClose | null {
  return closes.find((c) => c.month === month && c.reopenedAt === null) ?? null;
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
  pots: LocalData["pots"];
  currentDue: (item: DueItem) => DueItem | undefined;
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
    pots: data.pots,
    currentDue: ({ lineId, month }) => {
      const input = monthInputFor(data, month, today);
      return input
        ? dueItems(input, today).find((d) => d.lineId === lineId)
        : undefined;
    },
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

// ---- before setup ----

/**
 * What Home's one slip opens while setup isn't done (`HomeBeforeSetup`): the
 * first step when it never began, the resume step when it was left; null once
 * done.
 */
export function setupPrompt(
  settings: Pick<Settings, "setupStep" | "setupDoneAt">,
): { begun: boolean; target: string } | null {
  const state = setupStateOf(settings);
  const target = resumeTarget(state, SETUP_PHASE_STEPS);
  if (target === null) return null;
  // Left on step 1, it has no step: nothing is saved.
  const begun = state.step !== null && state.step !== SETUP_PHASE_STEPS[0];
  return { begun, target };
}

// ---- the Valider sheet ----

export type ValidateDefaults = {
  current: DueItem | undefined;
  blocked: string | null;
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
  const current = ctx.currentDue(item);
  return {
    current,
    blocked:
      dueConfirmationError(current) ??
      (line ? dueDestinationError(line, ctx.pots, ctx.accounts) : null),
    amount: item.planned,
    // biome-ignore lint/complexity/useMathMinMax: ISO dates, compared as strings
    date: item.dueDate <= ctx.today ? item.dueDate : ctx.today,
    accountId: duePayer(
      ctx.accounts.filter((a) => a.archivedAt === null && a.kind !== "loan"),
      line?.defaultAccountId ?? null,
      ctx.defaultAccountId,
    ),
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
