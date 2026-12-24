// The logging rules both apps share: likely lines in Add, day totals and the
// filter summary in Activity, and when a line is settled
// (docs/design/components/pocket-components.md#line-picker,
// docs/design/patterns.md#likely-lines, docs/design/screens/activity.md#data,
// docs/spec/02-concepts.md#the-numbers). Implemented in Phase 2
// (engine-logging).
import { isUndated, type Line, type LineKind } from "../domain/lines";
import {
  type Cents,
  diffDays,
  type Id,
  type IsoDate,
  type MonthKey,
} from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import {
  countedMonthOf,
  lineMonthOf,
  ownMonthAccounts,
} from "./account-months";
import { budgetMonthOf } from "./calendar";
import { planOrder, purchasedLines } from "./month";
import { planFor } from "./schedule";
import type { PlanContext, PlannedLine } from "./types";

/** Add's mode: the type switch, with _Remboursement_ as its own mode. */
export type LikelyMode = "expense" | "refund" | "income" | "transfer";

/** A line offered in Add's line picker. */
export type LikelyLine = {
  line: Line;
  /** Due for one tap: shown first, with its planned amount in pencil. */
  due: boolean;
  /** A purchase with no date not made yet: its planned amount waits in pencil. */
  undone?: true;
  /** One already made: after every other line. */
  made?: true;
  /** `plannedAmount` for the month (overrides included, rollover carry not). */
  planned: Cents;
};

/** Days of use the ranking looks back over, today included. */
const RECENCY_DAYS = 30;

/** Purchases with no date put first at most, so they never hide the daily lines. */
const UNDATED_FIRST = 2;

/**
 * lcm(7…36): every day's weight `1 ÷ (1 + daysAgo ÷ 7)` = `7 ÷ (7 + daysAgo)`
 * is a whole number of `7 ÷ RECENCY_DENOMINATOR`, so weights are summed exactly
 * (as bigint) and equal fractions tie. `BigInt(…)`, not a literal: the web
 * app compiles to a target below ES2020.
 */
const RECENCY_DENOMINATOR = BigInt("144403552893600");
const NO_USE = BigInt(0);

/** The kind whose lines can be due in each mode (refunds settle nothing). */
const DUE_KIND: Record<LikelyMode, LineKind | null> = {
  expense: "bill",
  refund: null,
  income: "income",
  transfer: "savings",
};

/**
 * All candidate lines in chip order (the UI shows the first five).
 *
 * Offered: expense mode, spending lines plus the bills that are due; refund
 * mode, spending lines; income mode, income lines; transfer mode, savings
 * lines not yet settled this month. Never archived lines or lines that don't
 * occur in the month; a line planned at zero this month is still offered.
 *
 * Due (first, by due date, then plan order): a line of the mode's dated kind
 * (bill, income, savings), automatic off, planned > 0, its due date this
 * month on or before `today`, not settled.
 *
 * On today's budget month, a line whose account is in another month today is
 * read in that month: the one the operation will count for.
 *
 * Then, for an expense, the purchases with no date (`isUndated`) not made yet,
 * in plan order: the first two, due as well. One already made goes last.
 *
 * Then by use: each live operation on the line over the last 30 days (today
 * included) weighs `1 ÷ (1 + daysAgo ÷ 7)`; before-Pocket entries don't count.
 * Ties, unused lines included, in plan order.
 */
export function likelyLines(input: {
  mode: LikelyMode;
  month: MonthKey;
  today: IsoDate;
  ctx: PlanContext;
  /**
   * Transfer mode: the destination pot; only its savings lines are offered
   * (`null`, a destination with no pot: none). Left out: every pot's.
   */
  toPotId?: Id | null;
}): LikelyLine[] {
  const { mode, month, today, ctx, toPotId } = input;
  const plan = planToday(month, today, ctx);
  const settled = settledInTheirMonth(plan, ctx);
  const made = settledInTheirMonth(plan, ctx, purchasedIn);
  const use = recentUse(ctx.transactions, today);
  const dueKind = DUE_KIND[mode];
  let first = 0;

  const candidates = plan.flatMap((p, rank) => {
    const { line } = p;
    if (line.archivedAt !== null) return [];
    const undated = mode === "expense" && isUndated(line);
    const undone = undated && p.planned > 0 && !made.has(line.id);
    const due = undated
      ? undone && first++ < UNDATED_FIRST
      : line.kind === dueKind &&
        !line.automatic &&
        p.planned > 0 &&
        p.dueDate !== null &&
        p.dueDate <= today &&
        !settled.has(line.id);
    if (!offered(line, mode, due, settled, toPotId)) return [];
    return [
      {
        likely: {
          line,
          due,
          ...(undone && { undone }),
          ...(undated && made.has(line.id) && { made: true as const }),
          planned: p.planned,
        },
        rank,
        dueDate: p.dueDate,
        weight: use.get(line.id) ?? NO_USE,
      },
    ];
  });

  candidates.sort((a, b) => {
    if (a.likely.due !== b.likely.due) return a.likely.due ? -1 : 1;
    if (a.likely.due) {
      if (a.dueDate !== b.dueDate) {
        // With no date: after the bills that are due.
        return (a.dueDate ?? "9") < (b.dueDate ?? "9") ? -1 : 1;
      }
      return a.rank - b.rank;
    }
    if (a.likely.made !== b.likely.made) return a.likely.made ? 1 : -1;
    if (a.weight !== b.weight) return a.weight < b.weight ? 1 : -1;
    return a.rank - b.rank;
  });
  return candidates.map((c) => c.likely);
}

/** The month's plan, each line in its own month when it is today's (`likelyLines`). */
function planToday(
  month: MonthKey,
  today: IsoDate,
  ctx: PlanContext,
): PlannedLine[] {
  const plan = planFor(month, ctx);
  if (
    !ownMonthAccounts(ctx.accounts) ||
    month !== budgetMonthOf(today, ctx.rules)
  ) {
    return plan;
  }
  const monthOf = (line: Line) => lineMonthOf(line, today, ctx);
  const others = new Set(ctx.lines.map(monthOf));
  others.delete(month);
  const order = planOrder(ctx);
  return [...plan, ...[...others].flatMap((other) => planFor(other, ctx))]
    .filter((p) => monthOf(p.line) === p.month)
    .sort((a, b) => order({ lineId: a.line.id }, { lineId: b.line.id }));
}

/** Ids of the planned lines `lineIds` finds settled in their month. */
function settledInTheirMonth(
  plan: PlannedLine[],
  ctx: PlanContext,
  lineIds = settledLineIds,
): Set<string> {
  const ids = new Set<string>();
  for (const month of new Set(plan.map((p) => p.month))) {
    const settled = lineIds(month, ctx);
    for (const p of plan) {
      if (p.month === month && settled.has(p.line.id)) ids.add(p.line.id);
    }
  }
  return ids;
}

function offered(
  line: Line,
  mode: LikelyMode,
  due: boolean,
  settled: Set<string>,
  toPotId: Id | null | undefined,
): boolean {
  switch (mode) {
    case "expense":
      return line.kind === "spending" || (line.kind === "bill" && due);
    case "refund":
      return line.kind === "spending";
    case "income":
      return line.kind === "income";
    case "transfer":
      return (
        line.kind === "savings" &&
        !settled.has(line.id) &&
        (toPotId === undefined || line.potId === toPotId)
      );
  }
}

/**
 * Recency-weighted use per line id: Σ 1 ÷ (1 + daysAgo ÷ 7) over the last 30
 * days, scaled by `RECENCY_DENOMINATOR ÷ 7` so every term is a whole bigint.
 * The sum is exact: it doesn't depend on the transactions' order (the
 * server's and the phone's differ), and equal fractions (7/12 + 7/36 and 7/9)
 * give equal weights, so plan order decides on both apps.
 */
function recentUse(txs: Transaction[], today: IsoDate): Map<string, bigint> {
  const use = new Map<string, bigint>();
  for (const tx of txs) {
    if (tx.deletedAt !== null || tx.beforePocket || tx.lineId === null) {
      continue;
    }
    const daysAgo = diffDays(tx.date, today);
    if (daysAgo < 0 || daysAgo >= RECENCY_DAYS) continue;
    const term = RECENCY_DENOMINATOR / BigInt(7 + daysAgo);
    use.set(tx.lineId, (use.get(tx.lineId) ?? NO_USE) + term);
  }
  return use;
}

/** Ids of the lines with a live transaction counting for `month`. */
function settledLineIds(month: MonthKey, ctx: PlanContext): Set<string> {
  const ids = new Set<string>();
  for (const tx of ctx.transactions) {
    if (tx.deletedAt !== null || tx.lineId === null) continue;
    if (countedMonthOf(tx, ctx) === month) ids.add(tx.lineId);
  }
  return ids;
}

/** Ids of the lines whose purchase was made in `month` (`purchasedLines`). */
function purchasedIn(month: MonthKey, ctx: PlanContext): Set<string> {
  return purchasedLines(
    ctx.transactions.filter((tx) => countedMonthOf(tx, ctx) === month),
  );
}

/**
 * Live transactions on line L that count for `month` (settles a due line).
 * Any type counts, before-Pocket entries included (setup step 6 records what
 * already happened). The month is the row's (`countedMonthOf`).
 */
export function isSettled(
  line: Line,
  month: MonthKey,
  ctx: PlanContext,
): boolean {
  return settledLineIds(month, ctx).has(line.id);
}

/** Spending that left: expenses − refunds, any line, not pot-paid. Skips deleted rows. */
function spentOf(txs: Transaction[]): Cents {
  let spent = 0;
  for (const tx of txs) {
    if (tx.deletedAt !== null || tx.paidFromPotId !== null) continue;
    if (tx.type === "expense") spent += tx.amount;
    else if (tx.type === "refund") spent -= tx.amount;
  }
  return spent;
}

/**
 * Money that left that day (expenses − refunds, any line; not pot-paid,
 * transfers, income, adjustments) and income. Deleted rows count for nothing.
 */
export function dayTotals(txs: Transaction[]): { spent: Cents; income: Cents } {
  let income = 0;
  for (const tx of txs) {
    if (tx.deletedAt === null && tx.type === "income") income += tx.amount;
  }
  return { spent: spentOf(txs), income };
}

export type ActivitySummary = {
  count: number;
  amount: Cents;
  /** total: only expenses/refunds; spending: others mixed in (_de dépenses_); income / transfers: only those. */
  form: "total" | "spending" | "income" | "transfers";
};

/**
 * Activity's filter summary (activity.md § Data): the count of live
 * operations and, by `form`, expenses − refunds (pot-paid ones left out, as
 * in a day total), or the sum of income or of transfers when the set holds
 * only those. No operations: 0 in total.
 */
export function activitySummary(txs: Transaction[]): ActivitySummary {
  const live = txs.filter((tx) => tx.deletedAt === null);
  const count = live.length;
  const only = (type: Transaction["type"]) =>
    count > 0 && live.every((tx) => tx.type === type);
  const sum = () => live.reduce((s, tx) => s + tx.amount, 0);
  if (only("income")) return { count, amount: sum(), form: "income" };
  if (only("transfer")) return { count, amount: sum(), form: "transfers" };
  const spendingOnly = live.every(
    (tx) => tx.type === "expense" || tx.type === "refund",
  );
  return {
    count,
    amount: spentOf(live),
    form: spendingOnly ? "total" : "spending",
  };
}
