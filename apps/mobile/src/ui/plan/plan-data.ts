// What the Plan tab reads and computes (plan.md § Data): the stored plan from
// the API, the engine's PlanContext built from it, and the month's view
// (summary figures, then groups with their totals and lines).
//
// Phase 1 reads the plan online only. Transactions, carried entries and
// closes stay empty until Phase 2 brings the phone's cache, so a rollover
// carry doesn't show yet and every month is computed, none from a snapshot.
import {
  type ApiClient,
  addMonths,
  budgetMonthOf,
  type Cents,
  type Group,
  type IsoDate,
  type Line,
  type LineOverride,
  type MonthKey,
  type MonthStartRule,
  monthOf,
  type PlanContext,
  type PlannedLine,
  type PlanSummary,
  planFor,
  planSummary,
} from "@pocket/shared";

/** The stored plan: everything the Plan tab loads. */
export type PlanSource = {
  rules: MonthStartRule[];
  /** Active and archived: an archived line still plans the month it was archived in. */
  groups: Group[];
  lines: Line[];
  overrides: LineOverride[];
  setupDone: boolean;
};

const ARCHIVED = { query: { archived: "true" as const } };

/** Reads settings, groups and lines (active, then archived) in parallel. */
export async function loadPlanSource(
  client: Pick<ApiClient, "settingsGet" | "groupsList" | "linesList">,
): Promise<PlanSource> {
  const [settings, groups, archivedGroups, lines, archivedLines] =
    await Promise.all([
      client.settingsGet(),
      client.groupsList(),
      client.groupsList(ARCHIVED),
      client.linesList(),
      client.linesList(ARCHIVED),
    ]);
  return {
    rules: settings.rules,
    groups: [...groups.groups, ...archivedGroups.groups],
    lines: [...lines.lines, ...archivedLines.lines],
    overrides: [...lines.overrides, ...archivedLines.overrides],
    setupDone: settings.settings.setupDoneAt !== null,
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
    transactions: [],
    carried: [],
    pendingTransfers: [],
    pots: [],
    accounts: [],
    closes: [],
  };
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

/**
 * The month's plan by group, in plan order. A group shows when it plans
 * something this month, or when it is active and has no active line at all
 * (_Aucune ligne dans ce groupe_). A group whose lines all skip the month
 * (a yearly bill, a line not started yet) is hidden with them. `reveal`
 * adds the lines the footer counts to their groups (the footer's button).
 */
export function planView(
  month: MonthKey,
  ctx: PlanContext,
  opts: { reveal?: boolean } = {},
): PlanView {
  const planned = planFor(month, ctx);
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
