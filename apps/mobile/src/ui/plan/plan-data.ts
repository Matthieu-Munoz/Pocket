// What the Plan tab reads and computes (plan.md § Data): the stored plan and
// its actuals from the phone's cache (`useLocalData`, readable offline), the
// engine's PlanContext built from them, and the month's view (summary
// figures, then groups with their totals and lines).
import {
  addMonths,
  type BootstrapResponse,
  budgetMonthOf,
  type Cents,
  type Group,
  type IsoDate,
  type Line,
  type LineOverride,
  type MonthKey,
  type MonthStartRule,
  type MonthSummary,
  monthOf,
  type PlanContext,
  type PlannedLine,
  type PlanSummary,
  planFor,
  planSummary,
} from "@pocket/shared";

/** What the Plan tab plans with: the stored plan, and what happened. */
export type PlanSource = {
  rules: MonthStartRule[];
  /** Active and archived: an archived line still plans the month it was archived in. */
  groups: Group[];
  lines: Line[];
  overrides: LineOverride[];
  setupDone: boolean;
  /** The budget months the cache holds (`GET bootstrap`'s `months`); absent: all. */
  months?: MonthKey[];
  /** The cache's transactions (soft-deleted ones included), carry, closes and balances. */
  actuals?: Pick<
    PlanContext,
    | "transactions"
    | "carried"
    | "pendingTransfers"
    | "pots"
    | "accounts"
    | "closes"
  >;
};

/** The Plan tab's source from the phone's cache (the bootstrap with the queue applied). */
export function planSourceFrom(
  data: Pick<
    BootstrapResponse,
    | "settings"
    | "months"
    | "rules"
    | "groups"
    | "lines"
    | "overrides"
    | "transactions"
    | "carried"
    | "pendingTransfers"
    | "pots"
    | "accounts"
    | "closes"
  >,
): PlanSource {
  return {
    rules: data.rules,
    groups: data.groups,
    lines: data.lines,
    overrides: data.overrides,
    setupDone: data.settings.setupDoneAt !== null,
    months: data.months,
    actuals: {
      transactions: data.transactions,
      carried: data.carried,
      pendingTransfers: data.pendingTransfers,
      pots: data.pots,
      accounts: data.accounts,
      closes: data.closes,
    },
  };
}

/** The rules, or months starting on the 1st while setup hasn't set a start day. */
export function rulesOrDefault(rules: MonthStartRule[], today: IsoDate) {
  return rules.length > 0
    ? rules
    : [{ fromMonth: monthOf(today), startDay: 1 }];
}

export function buildPlanContext(
  source: PlanSource,
  today: IsoDate,
): PlanContext {
  return {
    rules: rulesOrDefault(source.rules, today),
    groups: source.groups,
    lines: source.lines,
    overrides: source.overrides,
    transactions: source.actuals?.transactions ?? [],
    carried: source.actuals?.carried ?? [],
    pendingTransfers: source.actuals?.pendingTransfers ?? [],
    pots: source.actuals?.pots ?? [],
    accounts: source.actuals?.accounts ?? [],
    closes: source.actuals?.closes ?? [],
  };
}

/**
 * A past month older than the cache: its rollover carry (and, from Phase 5,
 * its close snapshot) isn't on the phone, and nothing fetches a month's plan
 * yet (the month route is Phase 3), so Plan says _Disponible en ligne_
 * instead of figures missing their carry.
 */
export function planNeedsOnline(
  month: MonthKey,
  source: PlanSource,
  today: IsoDate,
): boolean {
  if (source.months === undefined) return false;
  const { current } = monthBounds(source.rules, today);
  return month < current && !source.months.includes(month);
}

export type MonthBounds = {
  /** The budget month today falls in. */
  current: MonthKey;
  /** The first month the switcher reaches: the first rule's (setup's first month). */
  first: MonthKey;
  /** 12 months after the current one. */
  last: MonthKey;
};

export function monthBounds(
  rules: MonthStartRule[],
  today: IsoDate,
): MonthBounds {
  const effective = rulesOrDefault(rules, today);
  const current = budgetMonthOf(today, effective);
  // Month keys sort as strings: the first rule's month, or now if that's later.
  const [first = current] = [
    current,
    ...effective.map((r) => r.fromMonth),
  ].sort();
  return { current, first, last: addMonths(current, 12) };
}

export type GroupSection = {
  group: Group;
  /** Σ planned + carried of its lines this month (the header's figure). */
  total: Cents;
  lines: PlannedLine[];
};

export type PlanView = {
  summary: PlanSummary;
  sections: GroupSection[];
  /** No groups and no lines at all: _Ton plan est vide_. */
  empty: boolean;
  /**
   * The first month after this one in which a hidden active line starts, and
   * how many lines start in exactly that month: the future month's footer
   * _2 lignes ne commencent qu’en mars_ (plan.md § States). Lines starting
   * later aren't counted, so the footer stays true, and revealing shows
   * exactly the lines it counts. Null when none.
   */
  notStarted: { count: number; from: MonthKey } | null;
};

/** A line not started yet, as Plan shows it once revealed: nothing planned. */
function notPlanned(line: Line, month: MonthKey): PlannedLine {
  return { line, month, planned: 0, override: null, carried: 0, dueDate: null };
}

/** What a month's server summary says each line plans (a month older than the cache). */
export type PlanSummaryAmounts = Pick<MonthSummary, "lines" | "due">;

/**
 * The planned amounts and rollover carry of a month the phone can't compute
 * whole (older than the cache: its carry isn't on the phone), from the
 * server's summary: spending lines from `lines` (planned includes the carry),
 * dated lines from `due`.
 */
function withSummaryAmounts(
  planned: PlannedLine[],
  summary: PlanSummaryAmounts,
): PlannedLine[] {
  const spending = new Map(summary.lines.map((l) => [l.lineId, l]));
  const dated = new Map(summary.due.map((d) => [d.lineId, d]));
  return planned.map((p) => {
    const progress = spending.get(p.line.id);
    if (progress)
      return {
        ...p,
        planned: progress.planned - progress.carried,
        carried: progress.carried,
      };
    const due = dated.get(p.line.id);
    if (due) return { ...p, planned: due.planned, carried: 0 };
    return p;
  });
}

/**
 * The month's plan by group, in plan order. A group shows when it plans
 * something this month, or when it is active and has no active line at all
 * (_Aucune ligne dans ce groupe_). A group whose lines all skip the month
 * (a yearly bill, a line not started yet) is hidden with them. `reveal`
 * adds the lines the footer counts to their groups (the footer's button).
 * `summary` (a month older than the cache) gives the amounts the server
 * computed, carry included.
 */
export function planView(
  month: MonthKey,
  ctx: PlanContext,
  opts: { reveal?: boolean; summary?: PlanSummaryAmounts } = {},
): PlanView {
  const fromPlan = planFor(month, ctx);
  const planned = opts.summary
    ? withSummaryAmounts(fromPlan, opts.summary)
    : fromPlan;
  const later = ctx.lines.filter(
    (l) => l.archivedAt === null && l.startMonth > month,
  );
  const [from = null] = later.map((l) => l.startMonth).sort();
  const counted = later.filter((l) => l.startMonth === from);
  const shown = opts.reveal
    ? [...planned, ...counted.map((l) => notPlanned(l, month))]
    : planned;
  const byGroup = new Map<string, PlannedLine[]>();
  for (const p of shown) {
    const list = byGroup.get(p.line.groupId) ?? [];
    list.push(p);
    byGroup.set(p.line.groupId, list);
  }
  const groupsWithActiveLines = new Set(
    ctx.lines.filter((l) => l.archivedAt === null).map((l) => l.groupId),
  );
  const sections = [...ctx.groups]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .flatMap((group): GroupSection[] => {
      const lines = byGroup.get(group.id) ?? [];
      const emptyGroup =
        group.archivedAt === null && !groupsWithActiveLines.has(group.id);
      if (lines.length === 0 && !emptyGroup) return [];
      const total = lines.reduce((sum, p) => sum + p.planned + p.carried, 0);
      return [{ group, total, lines }];
    });
  const empty =
    !ctx.groups.some((g) => g.archivedAt === null) &&
    !ctx.lines.some((l) => l.archivedAt === null);
  return {
    summary: planSummary(planned),
    sections,
    empty,
    notStarted:
      from === null
        ? null
        : {
            count: counted.length,
            from,
          },
  };
}
