// What the Plan list shows for a month (plan.md § Data, § States): the
// summary figures, the bands by kind with their subtotals (P2), the groups in
// each band with their totals, each line's amount for the month, the yearly
// lines not due this month (S3), and the lines that start later. Pure: the
// page builds it on the server from the services' data; setup step 5 reuses
// it for its margin.
import {
  type Account,
  type Cents,
  type Group,
  type Id,
  type IgnoredLine,
  ignoredLines,
  type Line,
  type LineKind,
  type LineOverride,
  type MonthClose,
  type MonthKey,
  type MonthStartRule,
  type NotDueLine,
  notDueLines,
  openingOf,
  PLAN_BAND_ORDER,
  type PlanContext,
  type PlanSummary,
  planBands,
  planFor,
  planSummary,
} from "@pocket/shared";
import { closedPlanAmounts } from "@/ui/close/close-view";

/**
 * A PlanContext from what Phase 1 stores. Nothing is carried yet and there
 * are no transactions, closes or pending transfers (Phases 2 to 5).
 */
export function planContext(input: {
  rules: MonthStartRule[];
  groups: Group[];
  lines: Line[];
  overrides: LineOverride[];
  /** Archived ones too: a line follows its account's month. */
  accounts: Account[];
}): PlanContext {
  return {
    ...input,
    transactions: [],
    carried: [],
    pendingTransfers: [],
    pots: [],
    closes: [],
  };
}

export type PlanRow = {
  line: Line;
  /** Planned for the month, carry included; 0 when the line doesn't occur. */
  amount: Cents;
  /** The month's override, if any. */
  override: Cents | null;
  carried: Cents;
  /** Whether the schedule has an occurrence this month. */
  occurs: boolean;
  /** Archived, but still planned in its archive month. */
  archived: boolean;
  /**
   * A yearly line listed in a month it isn't due (S3): what it plans and
   * the month it next falls in. Its `amount` is 0: it counts nowhere.
   */
  notDue: NotDueLine | null;
  /**
   * The month's payment is in the first month's opening already
   * (`ignoredLines`): what it would have planned, shown _avant Pocket_. Its
   * `amount` is 0: it counts nowhere. Null with a payment that counts as well:
   * an ordinary line at 0.
   */
  ignored?: Cents | null;
};

export type PlanGroupView = { group: Group; total: Cents; rows: PlanRow[] };

/** A band by kind (P2): its subtotal (`planSummary`'s rule) and its groups. */
export type PlanBandView = {
  kind: LineKind;
  subtotal: Cents;
  groups: PlanGroupView[];
};

export type PlanView = {
  summary: PlanSummary;
  /** _Revenus_, _Dépenses à date fixe_, _Épargne_, _Dépenses au fil du mois_: they add up to the summary. */
  bands: PlanBandView[];
  /** Every group shown, band by band: the list's reading order. */
  groups: PlanGroupView[];
  /** Lines hidden because they start after the month, and the first month one starts. */
  notStarted: { count: number; month: MonthKey } | null;
};

/**
 * The groups placed in their bands (`planBands`' rule: a group goes with its
 * first line's kind), each band with its subtotal; a band with no group
 * shown and nothing planned is left out.
 */
function banded(
  groups: PlanGroupView[],
  placement: { kind: LineKind; groupIds: Id[] }[],
  subtotals: Record<LineKind, Cents>,
): PlanBandView[] {
  const byId = new Map(groups.map((g) => [g.group.id, g]));
  return PLAN_BAND_ORDER.map((kind) => ({
    kind,
    subtotal: subtotals[kind],
    groups: (placement.find((b) => b.kind === kind)?.groupIds ?? []).flatMap(
      (id) => byId.get(id) ?? [],
    ),
  })).filter((b) => b.groups.length > 0 || b.subtotal !== 0);
}

/**
 * Groups band by band, in the owner's order in each (an archived one only in
 * a month it still plans); in each, the active lines planned in the month (a
 * month skipped by an override still shows, at 0), the yearly lines not due
 * this month (S3), and archived lines still planned in their archive month.
 * Lines that start later are hidden unless `showNotStarted`; lines that
 * already ended are hidden.
 */
export function buildPlanView({
  month,
  ctx,
  showNotStarted = false,
  showOffMonth = false,
  close = null,
  transactions = [],
}: {
  month: MonthKey;
  current: MonthKey;
  ctx: PlanContext;
  showNotStarted?: boolean;
  /** Also list lines the month doesn't plan (yearly, every N months), at 0: setup's step 5 shows every line entered. */
  showOffMonth?: boolean;
  /**
   * The month's live close: a closed month shows its snapshot's planned
   * amounts and only the lines the snapshot has (plan.md § States). A
   * totals-only snapshot keeps today's plan for the lines.
   */
  close?: MonthClose | null;
  /** The month's: with a payment made since the start, a line before it is an ordinary one at 0. */
  transactions?: PlanContext["transactions"];
}): PlanView {
  const snapshot = close ? closedPlanAmounts(close) : null;
  const ignored = new Map(
    ignoredLines(ctx.lines, month, { ...ctx, transactions }).map((i) => [
      i.lineId,
      i,
    ]),
  );
  if (close && snapshot) {
    return closedPlanView(close, snapshot, ctx, month, ignored);
  }
  const planned = planFor(month, ctx);
  const byLine = new Map(planned.map((p) => [p.line.id, p]));
  const summary = planSummary(planned, openingOf(month, ctx.rules));
  const notDue = new Map(
    notDueLines(ctx.lines, month, ctx).map((n) => [n.lineId, n]),
  );

  let notStartedCount = 0;
  let firstStart: MonthKey | null = null;

  // An archived group still shows in a month it plans something (its archive
  // month), like its lines, so the group totals add up to the summary.
  const plannedGroups = new Set(planned.map((p) => p.line.groupId));
  const groups = [...ctx.groups]
    .filter((g) => g.archivedAt === null || plannedGroups.has(g.id))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((group): PlanGroupView => {
      const rows: PlanRow[] = [];
      const lines = ctx.lines
        .filter((l) => l.groupId === group.id)
        .sort((a, b) => a.sortOrder - b.sortOrder);
      for (const line of lines) {
        const p = byLine.get(line.id);
        if (line.archivedAt !== null) {
          if (p) {
            rows.push({
              line,
              amount: p.planned + p.carried,
              override: p.override,
              carried: p.carried,
              occurs: true,
              archived: true,
              notDue: null,
            });
          }
          continue;
        }
        // A month planned past the stored end: a change of the account's day
        // moved the last payment there (`lastMonthOf`).
        if (!p && line.endMonth !== null && line.endMonth < month) continue;
        const startsLater =
          (line.frequency === "once"
            ? (line.anchorMonth ?? line.startMonth)
            : line.startMonth) > month;
        if (startsLater) {
          const start =
            line.frequency === "once"
              ? (line.anchorMonth ?? line.startMonth)
              : line.startMonth;
          // _2 lignes ne commencent qu’en mars_: those of that month alone.
          if (firstStart === null || start < firstStart) {
            firstStart = start;
            notStartedCount = 0;
          }
          if (start === firstStart) notStartedCount += 1;
          if (!showNotStarted) continue;
        }
        // A yearly line not due this month stays listed with the month it
        // falls in (S3); another line that doesn't fall in this month (every
        // N months, a one-off) isn't listed, but in setup's step 5.
        const off = p ? null : (notDue.get(line.id) ?? null);
        // The first month's opening holds its payment: it stays listed.
        const held = p ? null : (ignored.get(line.id) ?? null);
        if (held) {
          rows.push(heldRow(line, held));
          continue;
        }
        if (!p && !off && !startsLater && !showOffMonth) continue;
        rows.push({
          line,
          amount: p ? p.planned + p.carried : 0,
          override: p ? p.override : null,
          carried: p ? p.carried : 0,
          occurs: Boolean(p),
          archived: false,
          notDue: off,
          ignored: null,
        });
      }
      const total = rows.reduce((sum, r) => sum + r.amount, 0);
      return { group, total, rows };
    })
    .filter((g) => g.group.archivedAt === null || g.rows.length > 0);

  const placement = planBands({
    groups: ctx.groups,
    lines: ctx.lines,
    planned,
  });
  const subtotal = (kind: LineKind) =>
    placement.find((b) => b.kind === kind)?.subtotal ?? 0;
  const bands = banded(groups, placement, {
    income: subtotal("income"),
    bill: subtotal("bill"),
    savings: subtotal("savings"),
    spending: subtotal("spending"),
  });

  return {
    summary,
    bands,
    groups: bands.flatMap((b) => b.groups),
    notStarted:
      notStartedCount > 0 && firstStart !== null
        ? { count: notStartedCount, month: firstStart }
        : null,
  };
}

/** A line whose payment the first month's opening holds: in no total. */
function heldRow(line: Line, { amount, paid }: IgnoredLine): PlanRow {
  return {
    line,
    amount: 0,
    override: null,
    carried: 0,
    occurs: paid,
    archived: false,
    notDue: null,
    ignored: paid ? null : amount,
  };
}

/**
 * A closed month from its snapshot: each line it has, at its planned amount
 * (carry in included), in its group's order; the summary and the band
 * subtotals from the snapshot's planned totals. Nothing starts later in a
 * closed month, and only the snapshot's lines show (no line not due), with
 * the ones from before the first month's start (`ignored`), in no total.
 */
function closedPlanView(
  close: MonthClose,
  amounts: Map<Id, Cents>,
  ctx: PlanContext,
  month: MonthKey,
  ignored: ReadonlyMap<Id, IgnoredLine>,
): PlanView {
  const carriedIn = new Map<string, Cents>();
  for (const c of ctx.carried) {
    if (c.intoMonth === month && c.reason === "rollover" && c.lineId) {
      carriedIn.set(c.lineId, (carriedIn.get(c.lineId) ?? 0) + c.amount);
    }
  }
  const groups = [...ctx.groups]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((group): PlanGroupView => {
      const rows: PlanRow[] = ctx.lines
        .filter((l) => l.groupId === group.id)
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .flatMap((line): PlanRow[] => {
          const amount = amounts.get(line.id);
          const held = ignored.get(line.id);
          if (amount === undefined) return held ? [heldRow(line, held)] : [];
          return [
            {
              line,
              amount,
              override: null,
              carried: carriedIn.get(line.id) ?? 0,
              occurs: true,
              archived: line.archivedAt !== null,
              notDue: null,
            },
          ];
        });
      const total = rows.reduce((sum, r) => sum + r.amount, 0);
      return { group, total, rows };
    })
    .filter((g) => g.rows.length > 0);
  const { planned: p, opening } = close.snapshot;
  const expenses = p.bills + p.savings + p.spending;
  // The groups' bands from the lines (the same every month), the subtotals
  // from the snapshot, so they add up to its summary.
  const placement = planBands({
    groups: ctx.groups,
    lines: ctx.lines,
    planned: [],
  });
  const bands = banded(groups, placement, {
    income: p.income,
    bill: p.bills,
    savings: p.savings,
    spending: p.spending,
  });
  return {
    summary: {
      income: p.income,
      expenses,
      margin: (opening ?? 0) + p.income - expenses,
      ...(opening === undefined ? {} : { opening }),
    },
    bands,
    groups: bands.flatMap((b) => b.groups),
    notStarted: null,
  };
}
