// The two reports (roadmap §2.4 reports; phase 5 plan, Task AH1 and
// Decisions, Reports; docs/design/screens/reports.md § Data).
//
// - GET reports/monthly: `monthlyTotals` from `from` to `to` (default: the 6
//   months up to today's, from the first month on), with each closed month's
//   leftover and late change. The context is today's month input with every
//   row counting for the range, read in one query.
// - GET reports/groups: one month's `spendingByGroup` beside
//   `plannedByGroup`, and its hors plan (default: the last ended month).
//   Real figures come from the month's rows, so a closed month's late changes
//   show on the group or the hors plan they changed (novembre's 12 €).
import "server-only";
import type { Db } from "@pocket/db";
import {
  addMonths,
  budgetMonthOf,
  type CarriedEntry,
  type Cents,
  closePreview,
  type IsoDate,
  liveClose,
  type MonthKey,
  monthlyTotals,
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
