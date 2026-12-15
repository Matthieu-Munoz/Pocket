// What the Plan tab reads and computes (plan.md § Data): the stored plan and
// its actuals from the local store (local-first: every month is on the
// phone, offline included), the engine's PlanContext built from them
// (`planContextOf` over `planBundle`), and the month's view (summary
// figures, then groups with their totals and lines).
import {
  addMonths,
  type BootstrapResponse,
  budgetMonthOf,
  type Cents,
  type Group,
  type IsoDate,
  ignoredIn,
  ignoredLines,
  type Line,
  type LineOverride,
  liveClose,
  type MonthClose,
  type MonthKey,
  type MonthStartRule,
  monthOf,
  notDueLines,
  openingOf,
  PLAN_BAND_TITLES,
  type PlanBand,
  type PlanBundle,
  type PlanContext,
  type PlannedLine,
  type PlanSummary,
  planBands,
  planFor,
  planSummary,
  scheduledIn,
  snapshotPlanned,
} from "@pocket/shared";

/** What the Plan tab plans with: the stored plan, and what happened. */
export type PlanSource = {
  rules: MonthStartRule[];
  /** Active and archived: an archived line still plans the month it was archived in. */
  groups: Group[];
  lines: Line[];
  overrides: LineOverride[];
  setupDone: boolean;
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

/** The Plan tab's source from the phone's data (`localDataOf`, ui/home/local-data.ts). */
export function planSourceFrom(
  data: Pick<
    BootstrapResponse,
    | "settings"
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
 * The month as Plan reads it from the store (`planBundle`): the plan with the
 * entries carried into the month, and a closed month's live close, whose
 * snapshot `planView` then reads. `transactions` are the phone's: a first
 * month's line with a payment that counts isn't an ignored one, but planned at 0.
 */
export function planContextOf(
  bundle: PlanBundle,
  transactions: PlanContext["transactions"] = [],
): PlanContext {
  return {
    ...bundle.ctx,
    transactions,
    closes: bundle.close ? [bundle.close] : [],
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

/**
 * One row of a group in Plan: a line planned this month; a yearly line not
 * due this month (`notDue`, S3), still listed with the amount it plans in
 * `dueMonth` (its `planned`), counted in no total; or in the first month a
 * line whose payment the balances already held (`ignored`, _avant Pocket_),
 * with its usual amount, in no total either.
 */
export type PlanRow = {
  planned: PlannedLine;
  notDue: { dueMonth: MonthKey } | null;
  ignored: boolean;
};

export type GroupSection = {
  group: Group;
  /** Σ planned + carried of its lines this month (the header's figure). */
  total: Cents;
  /** The lines planned this month (they make the total). */
  lines: PlannedLine[];
  /**
   * What the group lists, in line order: its planned lines and its yearly
   * lines not due this month. One row: the group is that row, no header (P4).
   */
  rows: PlanRow[];
};

/** A band of Plan (P2): its kind, its subtotal and its groups in the owner's order. */
export type BandSection = Omit<PlanBand, "groupIds"> & {
  sections: GroupSection[];
};

/**
 * The band's one group when it is named like the band (_Revenus_ in
 * _Revenus_, _Épargne_ in _Épargne_; audit question 8, decided 15 December):
 * its header isn't drawn, the band row takes its chevron and menu, and the
 * band's subtotal is the group's total. Null with a second group, another
 * name, or a group of one row (that row stands for the group, P4: there is
 * no header to leave out).
 */
export function bandAlone(band: BandSection): GroupSection | null {
  const [only, ...rest] = band.sections;
  if (!only || rest.length > 0 || only.rows.length === 1) return null;
  const same = (name: string) => name.trim().toLocaleLowerCase("fr-FR");
  return same(only.group.name) === same(PLAN_BAND_TITLES[band.kind])
    ? only
    : null;
}

export type PlanView = {
  summary: PlanSummary;
  /** Every group shown, in the owner's order. */
  sections: GroupSection[];
  /**
   * The same groups banded by kind (_Revenus_, _Dépenses à date fixe_, _Épargne_,
   * _Dépenses au fil du mois_), each band's subtotal adding up to the receipt.
   */
  bands: BandSection[];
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
 * A closed month's lines as it closed (Phase 5 plan, Decisions: Closed months
 * in Plan and Home): each line's planned amount from the snapshot (`planned`,
 * its rollover carry in included, so `carried` is 0); a line the snapshot
 * doesn't have doesn't show. Lines the snapshot has that today's plan no
 * longer plans that month come back, in plan order.
 */
function fromSnapshot(
  month: MonthKey,
  close: MonthClose,
  ctx: PlanContext,
): PlannedLine[] {
  const scheduled = new Map(planFor(month, ctx).map((p) => [p.line.id, p]));
  return ctx.lines.flatMap((line): PlannedLine[] => {
    const planned = snapshotPlanned(close, line.id);
    if (planned === null) return [];
    const base = scheduled.get(line.id);
    return [
      {
        line,
        month,
        planned,
        override: base?.override ?? null,
        carried: 0,
        dueDate: base?.dueDate ?? null,
      },
    ];
  });
}

/**
 * The month's plan by group, in plan order. A group shows when it plans
 * something this month, or when it is active and has no active line at all
 * (_Aucune ligne dans ce groupe_). A yearly line not due this month stays
 * listed as a not-due row counted nowhere (S3), so a group of only such
 * lines shows with those rows; a group whose lines all start later (or end
 * before) is hidden with them. `reveal`
 * adds the lines the footer counts to their groups (the footer's button).
 * A closed month (a live close in `ctx.closes`) reads its snapshot instead
 * (`fromSnapshot`).
 */
export function planView(
  month: MonthKey,
  ctx: PlanContext,
  opts: {
    reveal?: boolean;
    /** Internal: the live close whose snapshot the month reads. */
    snapshot?: MonthClose;
  } = {},
): PlanView {
  const close = liveClose(ctx.closes, month);
  if (close) {
    // A closed month: as it closed.
    return planView(
      month,
      { ...ctx, closes: [] },
      {
        ...opts,
        snapshot: close,
      },
    );
  }
  const planned = opts.snapshot
    ? fromSnapshot(month, opts.snapshot, ctx)
    : planFor(month, ctx);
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
  // In no total but still listed: yearly lines not due this month (S3) and,
  // in the first month, the lines from before its start.
  const listed = new Set(shown.map((p) => p.line.id));
  const uncounted = new Map<string, PlanRow[]>();
  const addUncounted = (line: Line, row: PlanRow) => {
    const list = uncounted.get(line.groupId) ?? [];
    list.push(row);
    uncounted.set(line.groupId, list);
    listed.add(line.id);
  };
  for (const { lineId, amount } of ignoredLines(ctx.lines, month, ctx)) {
    const line = ctx.lines.find((l) => l.id === lineId);
    if (!line || listed.has(line.id)) continue;
    addUncounted(line, {
      planned: { ...notPlanned(line, month), planned: amount },
      notDue: null,
      ignored: true,
    });
  }
  // One of them with a payment that counts as well: an ordinary line, whose
  // month plans nothing more. At 0, as the month's close keeps it.
  for (const line of ctx.lines) {
    if (line.archivedAt !== null || listed.has(line.id)) continue;
    if (!scheduledIn(line, month, ctx) || !ignoredIn(line, month, ctx))
      continue;
    addUncounted(line, {
      planned: notPlanned(line, month),
      notDue: null,
      ignored: false,
    });
  }
  for (const n of notDueLines(ctx.lines, month, ctx)) {
    const line = ctx.lines.find((l) => l.id === n.lineId);
    if (!line || listed.has(line.id)) continue;
    addUncounted(line, {
      planned: { ...notPlanned(line, month), planned: n.amount },
      notDue: { dueMonth: n.dueMonth },
      ignored: false,
    });
  }
  const groupsWithActiveLines = new Set(
    ctx.lines.filter((l) => l.archivedAt === null).map((l) => l.groupId),
  );
  const sections = [...ctx.groups]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .flatMap((group): GroupSection[] => {
      const lines = byGroup.get(group.id) ?? [];
      const rows: PlanRow[] = [
        ...lines.map((planned) => ({ planned, notDue: null, ignored: false })),
        ...(uncounted.get(group.id) ?? []),
      ].sort((a, b) => a.planned.line.sortOrder - b.planned.line.sortOrder);
      const emptyGroup =
        group.archivedAt === null && !groupsWithActiveLines.has(group.id);
      if (rows.length === 0 && !emptyGroup) return [];
      const total = lines.reduce((sum, p) => sum + p.planned + p.carried, 0);
      return [{ group, total, lines, rows }];
    });
  const byId = new Map(sections.map((s) => [s.group.id as string, s]));
  const bands = planBands({
    groups: sections.map((s) => s.group),
    lines: ctx.lines,
    planned,
  }).map(({ groupIds, ...band }) => ({
    ...band,
    sections: groupIds.flatMap((id) => byId.get(id) ?? []),
  }));
  const empty =
    !ctx.groups.some((g) => g.archivedAt === null) &&
    !ctx.lines.some((l) => l.archivedAt === null);
  return {
    summary: planSummary(planned, openingOf(month, ctx.rules)),
    sections,
    bands,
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
