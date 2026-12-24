// Comptes, decision 6. Only a draft changes the plan read by potTargetPace.
import { MAX_CENTS } from "../domain/common";
import type { Line } from "../domain/lines";
import {
  type Cents,
  type Id,
  type IsoDate,
  LAST_MONTH,
  type MonthKey,
} from "../domain/primitives";
import { countedMonthOf, lineMonthOf } from "./account-months";
import { potBalance } from "./balances";
import { addMonths, budgetMonthOf, budgetMonthRange } from "./calendar";
import { parisDayOf } from "./paris-day";
import { potAvailable, potTargetPace } from "./pots";
import { lastMonthOf, lineRuns, plannedIn } from "./schedule";
import type { MonthInput, PotPace, PotWithBalance } from "./types";

/** − and + move by it, and it is the least a pot gets. */
export const POT_MONTHLY_STEP = 1000;

type MonthlyEditor = {
  lineId: Id;
  firstMonth: MonthKey;
  original: Cents;
  amount: Cents;
  delta: Cents;
  decrease: Cents | null;
  increase: Cents | null;
  aim: Cents | null;
};

export type PotPlan = {
  current: MonthKey;
  pace: PotPace;
  available: Cents;
  reached: boolean;
  lines: Line[];
  editor: MonthlyEditor | null;
  result: { kind: "projected" | "past"; month: MonthKey; amount: Cents } | null;
};

/** The first month a change in Plan can affect, even on a different account calendar. */
function firstAdjustable(
  line: Line,
  input: MonthInput,
  current: MonthKey,
  today: IsoDate,
): MonthKey | null {
  const own = lineMonthOf(line, today, input);
  const last = lastMonthOf(line, input);
  const fixed = new Set<MonthKey>();
  for (const row of input.transactions) {
    if (row.lineId === line.id && row.deletedAt === null)
      fixed.add(countedMonthOf(row, input));
  }
  for (const override of input.overrides) {
    if (override.lineId === line.id) fixed.add(override.month);
  }
  for (const close of input.closes) {
    if (close.reopenedAt === null) fixed.add(close.month);
  }
  let month = own < current ? own : current;
  if (month < line.startMonth) month = line.startMonth;
  const end = last ?? LAST_MONTH;
  while (month <= end) {
    if (!fixed.has(month) && plannedIn(line, month, input)) return month;
    month = addMonths(month, 1);
  }
  return null;
}

/** One extra cent per adjustable occurrence reveals how many there are. Overrides
 * and settled months stay constant, including a bill's own planned amount. */
function aimAtGoal(
  pace: PotPace,
  line: Line,
  firstMonth: MonthKey,
  preview: (amount: Cents) => PotPace,
): Cents | null {
  const { targetAmount, targetMonth, projectedAtTarget } = pace;
  if (
    targetAmount === null ||
    targetMonth === null ||
    firstMonth > targetMonth ||
    projectedAtTarget === null ||
    projectedAtTarget >= targetAmount ||
    line.amount >= MAX_CENTS
  )
    return null;
  const more = preview(line.amount + 1).projectedAtTarget;
  if (more === null || more <= projectedAtTarget) return null;
  const payments = more - projectedAtTarget;
  const fixed = projectedAtTarget - payments * line.amount;
  const amount = Math.max(
    POT_MONTHLY_STEP,
    Math.ceil((targetAmount - fixed) / (100 * payments)) * 100,
  );
  if (amount > MAX_CENTS) return null;
  const result = preview(amount).projectedAtTarget;
  return result !== null && result >= targetAmount ? amount : null;
}

/** Rebuild both sides of balance − owed back at the budget month's last civil day.
 * A repayment settled later was still owed then, and its transfer wasn't there yet. */
function availableAtEnd(
  pot: PotWithBalance,
  input: MonthInput,
  month: MonthKey,
): Cents | null {
  const { end } = budgetMonthRange(month, input.rules);
  const account = input.accounts.find((a) => a.id === pot.accountId);
  if (!account || account.startingDate > end) return null;
  const history = input.history ?? input.transactions;
  const dates = new Map(history.map((row) => [row.id, row.date]));
  const pending = input.pendingTransfers.flatMap((p) => {
    if (p.fromPotId !== pot.id || p.deletedAt !== null) return [];
    const source = p.sourceTransactionId && dates.get(p.sourceTransactionId);
    if ((source ?? parisDayOf(p.createdAt)) > end) return [];
    const transfer =
      p.transferTransactionId && dates.get(p.transferTransactionId);
    if (p.doneAt !== null && (transfer ?? parisDayOf(p.doneAt)) <= end)
      return [];
    return [{ ...p, doneAt: null }];
  });
  const held = potBalance(
    pot,
    history.filter((row) => row.date <= end),
    pending,
    account.startingDate,
  );
  return potAvailable({ ...pot, ...held });
}

export function potPlan(
  pot: PotWithBalance,
  input: MonthInput,
  today: IsoDate,
  draft?: Cents,
): PotPlan {
  const current = budgetMonthOf(today, input.rules);
  const lines = input.lines.filter(
    (l) =>
      l.kind === "savings" &&
      l.potId === pot.id &&
      lineRuns(l, current, today, input),
  );
  let pace = potTargetPace(pot, input, today);
  // The actual fill is today's balance. Repayments only reduce what's spendable and projected.
  const reached =
    pace.targetAmount !== null && pot.balance >= pace.targetAmount;
  let editor: MonthlyEditor | null = null;
  let trial = input;
  const line = lines.length === 1 ? lines[0] : null;
  if (line?.frequency === "monthly") {
    const firstMonth = firstAdjustable(line, input, current, today);
    if (firstMonth !== null) {
      const withAmount = (amount: Cents) => ({
        ...input,
        lines: input.lines.map((l) => (l === line ? { ...l, amount } : l)),
      });
      const amount =
        draft !== undefined &&
        Number.isInteger(draft) &&
        draft >= POT_MONTHLY_STEP &&
        draft <= MAX_CENTS
          ? draft
          : line.amount;
      const delta = amount - line.amount;
      const increase =
        (Math.floor(amount / POT_MONTHLY_STEP) + 1) * POT_MONTHLY_STEP;
      editor = {
        lineId: line.id,
        firstMonth,
        original: line.amount,
        amount,
        delta,
        decrease:
          amount > POT_MONTHLY_STEP
            ? (Math.ceil(amount / POT_MONTHLY_STEP) - 1) * POT_MONTHLY_STEP
            : null,
        increase: increase <= MAX_CENTS ? increase : null,
        aim:
          delta === 0 && !reached
            ? aimAtGoal(pace, line, firstMonth, (value) =>
                potTargetPace(pot, withAmount(value), today),
              )
            : null,
      };
      if (delta !== 0) {
        trial = withAmount(amount);
        pace = potTargetPace(pot, trial, today);
      }
    }
  }

  // The six-month reading isn't a deadline. Keep the actual target fields intact.
  const month = pace.targetMonth ?? addMonths(current, 6);
  const projected =
    pace.targetMonth === null
      ? potTargetPace({ ...pot, targetMonth: month }, trial, today)
          .projectedAtTarget
      : pace.projectedAtTarget;
  let result: PotPlan["result"] = null;
  if (projected !== null) {
    result = { kind: "projected", month, amount: projected };
  } else if (month < current && pace.targetAmount !== null) {
    const amount = availableAtEnd(pot, input, month);
    if (amount !== null) result = { kind: "past", month, amount };
  }
  return {
    current,
    pace,
    reached,
    available: potAvailable(pot),
    lines,
    editor,
    result,
  };
}
