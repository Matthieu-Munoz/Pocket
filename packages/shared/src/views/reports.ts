// Reports' data from the local state (the service `reports.ts`): report 1,
// the monthly totals, and report 2, a month's spending by group (a closed
// month from its snapshot, `closedGroups`). Pure.
import type {
  GroupSpending,
  ReportsGroupsResponse,
  ReportsMonthlyResponse,
} from "../api/reports";
import { SCHEMA_MESSAGES } from "../domain/messages";
import type { MonthClose } from "../domain/months";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { addMonths, budgetMonthOf } from "../engine/calendar";
import { closePreview, liveClose } from "../engine/close";
import { firstMonthOf } from "../engine/first-month";
import {
  lateChangeRows,
  monthlyTotals,
  plannedByGroup,
  spendingByGroup,
} from "../engine/reports";
import type { MonthInput } from "../engine/types";
import type { Cents } from "../format/money";
import type { LocalState } from "../local/types";
import { sinceLabel } from "../ui/first-month";
import {
  derivedLateChanges,
  firstOpenMonth,
  monthInputWithRules,
} from "./month-input";
import { inReadScope } from "./read-scope";
import { firstBudgetMonth } from "./rows";
import { lateChangeOf } from "./services";
import { invalid, notFound, type Refusal, rulesOf } from "./support";

/** Report 1's default range: the last 6 months. */
const DEFAULT_MONTHS = 6;

function monthsBetween(from: MonthKey, to: MonthKey): MonthKey[] {
  const months: MonthKey[] = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) months.push(m);
  return months;
}

/**
 * GET reports/monthly. `from` before the first month starts at it; `to`
 * after today's month, or `from` after `to`, is a 400; null before setup's
 * start day.
 */
export function monthlyReportOf(
  state: LocalState,
  query: { from?: MonthKey; to?: MonthKey },
  today: IsoDate,
): ReportsMonthlyResponse | Refusal | null {
  const rules = rulesOf(state);
  if (rules.length === 0) return null;
  const current = budgetMonthOf(today, rules);
  const first = firstBudgetMonth(rules);
  const to = query.to ?? current;
  let from = query.from ?? addMonths(to, 1 - DEFAULT_MONTHS);
  if (from < first) from = first;
  if (to > current || (query.from !== undefined && query.from > to)) {
    return invalid(SCHEMA_MESSAGES.invalidRequest);
  }
  const months = from <= to ? monthsBetween(from, to) : [];
  const ctx = monthInputWithRules(state, rules, current);
  // Derived once for every month (Phase 7, F1).
  const derived =
    months.length === 0
      ? []
      : derivedLateChanges(state, firstOpenMonth(state, rules));
  return {
    months:
      months.length === 0
        ? []
        : monthlyTotals(ctx, from, to).map((t) => ({
            ...t,
            leftover: liveClose(ctx.closes, t.month)?.snapshot.leftover ?? null,
            lateChange: lateChangeOf(
              state,
              rules,
              t.month,
              derived,
              ctx.closes,
            ),
            current: t.month === current,
          })),
  };
}

/**
 * GET reports/groups. 404 for a month before the first one; 400 for one
 * after today's; null before setup's start day.
 */
export function groupsReportOf(
  state: LocalState,
  query: { month?: MonthKey },
  today: IsoDate,
): ReportsGroupsResponse | Refusal | null {
  const rules = rulesOf(state);
  if (rules.length === 0) return null;
  const current = budgetMonthOf(today, rules);
  const first = firstBudgetMonth(rules);
  const lastEnded = addMonths(current, -1);
  const month = query.month ?? (lastEnded < first ? current : lastEnded);
  if (month < first) return notFound();
  if (month > current) return invalid(SCHEMA_MESSAGES.invalidRequest);
  const input = monthInputWithRules(state, rules, month);
  const close = liveClose(input.closes, month);
  if (close) return { month, ...closedGroups(close, input) };
  const planned = new Map(
    plannedByGroup(input).map((g) => [g.groupId, g.amount]),
  );
  return {
    month,
    groups: spendingByGroup(input).map((g) => ({
      groupId: g.groupId,
      amount: g.amount,
      planned: planned.get(g.groupId) ?? 0,
    })),
    unplanned: closePreview(input, []).unplanned,
  };
}

/**
 * Report 2 on a closed month, from its snapshot (the service's
 * `closedGroups`, moved here as it is): per group in plan order, real =
 * Σ the lines' `actual` (what a pot paid comes off the pot-paid bills first,
 * then the others), planned = Σ their `planned` except bills paid from a
 * pot; then the late change by what it is (`lateChangeRows`), so reports 1
 * and 2 agree.
 */
export function closedGroups(
  close: MonthClose,
  input: MonthInput,
): { groups: GroupSpending[]; unplanned: Cents } {
  const { lines, groups } = input;
  const s = close.snapshot;
  const byId = new Map(lines.map((l) => [l.id, l]));
  const rows = s.lines.flatMap((r) => {
    const line = byId.get(r.lineId);
    if (!line || (line.kind !== "bill" && line.kind !== "spending")) return [];
    return [{ ...r, line, amount: r.actual }];
  });
  let covered =
    rows
      .filter((r) => r.line.kind === "bill")
      .reduce((a, r) => a + r.actual, 0) - s.bills;
  const potPaid = (r: (typeof rows)[number]) =>
    r.line.kind === "bill" && r.line.paidFromPotId !== null;
  for (const pass of [true, false]) {
    for (const r of rows) {
      if (covered <= 0) break;
      if (r.line.kind !== "bill" || potPaid(r) !== pass) continue;
      const part = Math.min(covered, Math.max(r.amount, 0));
      r.amount -= part;
      covered -= part;
    }
  }
  const late = lateChangeRows(close, input);
  const figures = new Map<Id, GroupSpending>();
  const groupOf = (groupId: Id) => {
    const g = figures.get(groupId) ?? { groupId, amount: 0, planned: 0 };
    figures.set(groupId, g);
    return g;
  };
  for (const r of rows) {
    const g = groupOf(r.line.groupId);
    g.amount += r.amount;
    if (!potPaid(r)) g.planned += r.planned;
  }
  for (const [lineId, amount] of late.onLines) {
    const line = byId.get(lineId);
    if (line) groupOf(line.groupId).amount += amount;
  }
  const rank = new Map(
    [...groups]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((g, i) => [g.id, i]),
  );
  const order = (id: Id) => rank.get(id) ?? Number.MAX_SAFE_INTEGER;
  return {
    groups: [...figures.values()].sort(
      (a, b) => order(a.groupId) - order(b.groupId),
    ),
    unplanned: s.unplanned + late.unplanned - late.rest,
  };
}

export type ReportsBundle = {
  monthly: ReportsMonthlyResponse | Refusal;
  groups: ReportsGroupsResponse | Refusal;
  /** The first month, when it started from its balances: _depuis le 15 décembre_. */
  partial: { month: MonthKey; since: string } | null;
} | null;

/** Both reports for the reports page; null before setup's start day. */
export function reportsBundle(
  state: LocalState,
  options: Parameters<typeof reportsBundleOnce>[1],
): ReportsBundle {
  return inReadScope(state, () => reportsBundleOnce(state, options));
}

// reportsBundle, outside its read scope.
function reportsBundleOnce(
  state: LocalState,
  {
    today,
    from,
    to,
    month,
  }: { today: IsoDate; from?: MonthKey; to?: MonthKey; month?: MonthKey },
): ReportsBundle {
  const monthly = monthlyReportOf(state, { from, to }, today);
  const groups = groupsReportOf(state, { month }, today);
  if (monthly === null || groups === null) return null;
  const first = firstMonthOf(rulesOf(state));
  return {
    monthly,
    groups,
    partial: first && {
      month: first.month,
      since: sinceLabel(first.start.day),
    },
  };
}
