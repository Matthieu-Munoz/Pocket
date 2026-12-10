// What the Plan list shows for a month (plan.md § Data, § States): groups in
// order with their totals, each line's amount for the month, the summary
// figures, and the lines that start later. Pure: the page builds it on the
// server from the services' data; setup step 5 reuses it for its margin.
import {
  type Cents,
  type Group,
  type Id,
  type Line,
  type LineOverride,
  type MonthClose,
  type MonthKey,
  type MonthStartRule,
  type PlanContext,
  type PlanSummary,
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
}): PlanContext {
  return {
    ...input,
    transactions: [],
    carried: [],
    pendingTransfers: [],
    pots: [],
    accounts: [],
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
};

export type PlanGroupView = { group: Group; total: Cents; rows: PlanRow[] };

export type PlanView = {
  summary: PlanSummary;
  groups: PlanGroupView[];
  /** Lines hidden because they start after the month, and the first month one starts. */
  notStarted: { count: number; month: MonthKey } | null;
};

/**
 * Groups in order (an archived one only in a month it still plans); in each, the active lines planned in the month (a
 * month skipped by an override still shows, at 0), and archived lines still planned
 * in their archive month. Lines that start later are hidden unless
 * `showNotStarted`; lines that already ended are hidden.
 */
export function buildPlanView({
  month,
  ctx,
  showNotStarted = false,
  showOffMonth = false,
  close = null,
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
}): PlanView {
  const snapshot = close ? closedPlanAmounts(close) : null;
  if (close && snapshot) return closedPlanView(close, snapshot, ctx, month);
  const planned = planFor(month, ctx);
  const byLine = new Map(planned.map((p) => [p.line.id, p]));
  const summary = planSummary(planned);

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
            });
          }
          continue;
        }
        if (line.endMonth !== null && line.endMonth < month) continue;
        const startsLater =
          (line.frequency === "once"
            ? (line.anchorMonth ?? line.startMonth)
            : line.startMonth) > month;
        if (startsLater) {
          notStartedCount += 1;
          const start =
            line.frequency === "once"
              ? (line.anchorMonth ?? line.startMonth)
              : line.startMonth;
          if (firstStart === null || start < firstStart) firstStart = start;
          if (!showNotStarted) continue;
        }
        // A line that doesn't fall in this month (a yearly bill, every N
        // months, a one-off) isn't listed: plan.md's décembre shows
        // Transport with Carburant only.
        if (!p && !startsLater && !showOffMonth) continue;
        rows.push({
          line,
          amount: p ? p.planned + p.carried : 0,
          override: p ? p.override : null,
          carried: p ? p.carried : 0,
          occurs: Boolean(p),
          archived: false,
        });
      }
      const total = rows.reduce((sum, r) => sum + r.amount, 0);
      return { group, total, rows };
    })
    .filter((g) => g.group.archivedAt === null || g.rows.length > 0);

  return {
    summary,
    groups,
    notStarted:
      notStartedCount > 0 && firstStart !== null
        ? { count: notStartedCount, month: firstStart }
        : null,
  };
}

/**
 * A closed month from its snapshot: each line it has, at its planned amount
 * (carry in included), in its group's order; the summary from the
 * snapshot's planned totals. Nothing starts later in a closed month.
 */
function closedPlanView(
  close: MonthClose,
  amounts: Map<Id, Cents>,
  ctx: PlanContext,
  month: MonthKey,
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
        .filter((l) => l.groupId === group.id && amounts.has(l.id as Id))
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((line) => ({
          line,
          amount: amounts.get(line.id as Id) ?? 0,
          override: null,
          carried: carriedIn.get(line.id) ?? 0,
          occurs: true,
          archived: line.archivedAt !== null,
        }));
      const total = rows.reduce((sum, r) => sum + r.amount, 0);
      return { group, total, rows };
    })
    .filter((g) => g.rows.length > 0);
  const p = close.snapshot.planned;
  const expenses = p.bills + p.savings + p.spending;
  return {
    summary: { income: p.income, expenses, margin: p.income - expenses },
    groups,
    notStarted: null,
  };
}
