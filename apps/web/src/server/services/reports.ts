// The two reports (roadmap §2.4 reports; phase 5 plan, Task AH1 and
// Decisions, Reports; docs/design/screens/reports.md § Data).
//
// - GET reports/monthly: `monthlyTotals` from `from` to `to` (default: the 6
//   months up to today's, from the first month on), with each closed month's
//   leftover and late change. The context is today's month input with every
//   row counting for the range, read in one query.
// - GET reports/groups: one month's `spendingByGroup` beside
//   `plannedByGroup`, and its hors plan (default: the last ended month).
//   An open month's real figures come from its rows. A closed month reads
//   its close's snapshot (Phase 5 plan, wave 5d, decision 3): each group's
//   real is Σ its lines' `actual` (less what a pot paid), its plan the
//   snapshot's, and the late change by what it is: a late expense in its
//   group or the hors plan, a late income in neither (novembre: 2 106,43 €
//   sur 1 663,48 €).
import "server-only";
import type { Db } from "@pocket/db";
import {
  addMonths,
  budgetMonthOf,
  type CarriedEntry,
  type Cents,
  closePreview,
  type GroupSpending,
  type Id,
  type IsoDate,
  type Line,
  liveClose,
  type MonthClose,
  type MonthInput,
  type MonthKey,
  monthlyTotals,
  potCovered,
  plannedByGroup,
  type ReportsGroupsResponse,
  type ReportsMonthlyResponse,
  SCHEMA_MESSAGES,
  spendingByGroup,
} from "@pocket/shared";
import { invalid, notFound } from "@/server/api";
import { ensureAutomaticLogged } from "./automatic";
import { firstBudgetMonth, loadWithRules } from "./months";
import { requireRules } from "./settings";
import { transactionsForMonths } from "./transactions";

const READ = {
  isolationLevel: "repeatable read",
  accessMode: "read only",
} as const;

/** Report 1's default range: the last 6 months. */
const DEFAULT_MONTHS = 6;

/** _Modifié après clôture_: Σ the month's `lateChange` entries; null when none. */
function lateChangeOf(carried: CarriedEntry[], month: MonthKey): Cents | null {
  const late = carried.filter(
    (c) => c.reason === "lateChange" && c.fromMonth === month,
  );
  return late.length === 0 ? null : late.reduce((s, c) => s + c.amount, 0);
}

function monthsBetween(from: MonthKey, to: MonthKey): MonthKey[] {
  const months: MonthKey[] = [];
  for (let m = from; m <= to; m = addMonths(m, 1)) months.push(m);
  return months;
}

/**
 * GET reports/monthly. `from` before the first month starts at it; `to` after
 * today's month, or `from` after `to`, is a 400.
 */
export async function getMonthlyReport(
  db: Db,
  query: { from?: MonthKey; to?: MonthKey },
  today: IsoDate,
): Promise<ReportsMonthlyResponse> {
  await ensureAutomaticLogged(db, today);
  return db.transaction(async (tx) => {
    const rules = await requireRules(tx);
    const current = budgetMonthOf(today, rules);
    const first = firstBudgetMonth(rules);
    const to = query.to ?? current;
    // No earlier than the first month (month keys compare as strings).
    let from = query.from ?? addMonths(to, 1 - DEFAULT_MONTHS);
    if (from < first) from = first;
    if (to > current || (query.from !== undefined && query.from > to)) {
      throw invalid(SCHEMA_MESSAGES.invalidRequest);
    }
    const months = from <= to ? monthsBetween(from, to) : [];
    const input = await loadWithRules(tx, rules, current, today);
    const ctx = {
      ...input,
      transactions: await transactionsForMonths(tx, months, rules),
    };
    return {
      months:
        months.length === 0
          ? []
          : monthlyTotals(ctx, from, to).map((t) => ({
              ...t,
              leftover:
                liveClose(ctx.closes, t.month)?.snapshot.leftover ?? null,
              lateChange: lateChangeOf(ctx.carried, t.month),
              current: t.month === current,
            })),
    };
  }, READ);
}

/**
 * GET reports/groups. 404 for a month before the first one (as GET
 * months/:month/summary); 400 for one after today's.
 */
export async function getGroupsReport(
  db: Db,
  query: { month?: MonthKey },
  today: IsoDate,
): Promise<ReportsGroupsResponse> {
  await ensureAutomaticLogged(db, today);
  return db.transaction(async (tx) => {
    const rules = await requireRules(tx);
    const current = budgetMonthOf(today, rules);
    const first = firstBudgetMonth(rules);
    const lastEnded = addMonths(current, -1);
    const month = query.month ?? (lastEnded < first ? current : lastEnded);
    if (month < first) throw notFound();
    if (month > current) throw invalid(SCHEMA_MESSAGES.invalidRequest);
    const input = await loadWithRules(tx, rules, month, today);
    const close = liveClose(input.closes, month);
    if (close) {
      return {
        month,
        ...closedGroups(close, input),
      };
    }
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
  }, READ);
}

/**
 * Report 2 on a closed month, from its snapshot (decision 3). Per group, in
 * plan order, the groups with a bill or spending line in the snapshot:
 * real = Σ the lines' `actual`, planned = Σ their `planned` except bills
 * paid from a pot. The snapshot keeps the part a pot paid only in its bills
 * total (Σ bill `actual` − `bills`): it comes off the pot-paid bills first,
 * in plan order, then off the others, so Σ real = `bills` + `spending`.
 *
 * Then the late change, by what it is (`lateRows`): a row of the month
 * added after the close counts as it would have (an expense or refund on a
 * bill or spending line in its group, one with no line in the hors plan; an
 * income or a saving spends nothing), a row deleted since takes its part
 * back out. What the month's `lateChange` entries hold beyond those rows
 * (an edit to a row from before the close, whose old amount isn't kept)
 * counts in the hors plan, as report 1 counts it (a −12 € change is 12 €
 * more spent).
 */
export function closedGroups(
  close: MonthClose,
  input: MonthInput,
): { groups: GroupSpending[]; unplanned: Cents } {
  const { lines, groups, carried } = input;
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

  const late = lateRows(close, input);
  const figures = new Map<Id, GroupSpending>();
  for (const r of rows) {
    const g = figures.get(r.line.groupId) ?? {
      groupId: r.line.groupId,
      amount: 0,
      planned: 0,
    };
    g.amount += r.amount;
    if (!potPaid(r)) g.planned += r.planned;
    figures.set(r.line.groupId, g);
  }
  for (const [lineId, amount] of late.onLines) {
    const line = byId.get(lineId);
    if (!line) continue;
    const g = figures.get(line.groupId) ?? {
      groupId: line.groupId,
      amount: 0,
      planned: 0,
    };
    g.amount += amount;
    figures.set(line.groupId, g);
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
    unplanned:
      s.unplanned +
      late.unplanned -
      ((lateChangeOf(carried, close.month) ?? 0) - late.leftToSpend),
  };
}

/**
 * The closed month's rows added after its close (live) or deleted since
 * (from before it), each signed by what it changed: `onLines`, the spending
 * on bill and spending lines (expenses less what a pot paid, refunds back
 * out); `unplanned`, the same with no line; `leftToSpend`, their whole
 * effect on the month's left to spend (incomes in, savings out), the part of
 * the late change they explain.
 */
function lateRows(
  close: MonthClose,
  input: MonthInput,
): { onLines: Map<Id, Cents>; unplanned: Cents; leftToSpend: Cents } {
  const closedAt = Date.parse(close.closedAt);
  const after = (at: string | null | undefined) =>
    at != null && Date.parse(at) > closedAt;
  const lines = new Map(input.lines.map((l) => [l.id, l]));
  const onLines = new Map<Id, Cents>();
  let unplanned = 0;
  let leftToSpend = 0;
  for (const tx of input.transactions) {
    if ((tx.countsFor ?? budgetMonthOf(tx.date, input.rules)) !== close.month) {
      continue;
    }
    const added = after(tx.createdAt);
    const sign =
      tx.deletedAt === null
        ? added
          ? 1
          : 0
        : !added && after(tx.deletedAt)
          ? -1
          : 0;
    if (sign === 0) continue;
    const spent =
      tx.type === "expense"
        ? tx.amount - potCovered(tx, input.pendingTransfers)
        : tx.type === "refund"
          ? -tx.amount
          : 0;
    const line = tx.lineId === null ? undefined : lines.get(tx.lineId);
    if (!line) {
      unplanned += sign * spent;
      leftToSpend += sign * (tx.type === "income" ? tx.amount : -spent);
    } else if (line.kind === "bill" || line.kind === "spending") {
      onLines.set(line.id, (onLines.get(line.id) ?? 0) + sign * spent);
      leftToSpend -= sign * spent;
    } else if (tx.type !== "adjustment") {
      // Income and savings lines: their rows move the left to spend only.
      const amount = tx.type === "refund" ? -tx.amount : tx.amount;
      leftToSpend += sign * (line.kind === "income" ? amount : -amount);
    }
  }
  return { onLines, unplanned, leftToSpend };
}
