// Pots and loans: what a pot covers, its pace, set-asides, a loan's and an
// instalment's progress (docs/spec/02-concepts.md#pot, #set-aside-sinking-fund,
// #instalment-purchase, #account; Phase 4 plan, Decisions). Implemented in
// Phase 4 (engine-pots).
import type { Account } from "../domain/accounts";
import type { Line } from "../domain/lines";
import type { Cents, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import { addMonths, budgetMonthOf, monthsBetween } from "./calendar";
import { instalmentMonths, plannedAmount } from "./schedule";
import { notImplemented } from "./stub";
import type {
  InstalmentProgress,
  LoanProgress,
  MonthInput,
  PlanContext,
  PotPace,
  PotWithBalance,
  SetAsideProposal,
} from "./types";

/**
 * The pot covers what it has available, never going below zero; the rest
 * counts as normal spending. `available` is `potAvailable(pot)`.
 */
export function spendFromPot(
  available: Cents,
  amount: Cents,
): { fromPot: Cents; fromBudget: Cents } {
  const fromPot = Math.min(Math.max(available, 0), amount) as Cents;
  return { fromPot, fromBudget: (amount - fromPot) as Cents };
}

/**
 * The monthly savings that cover a bill in `months` months, rounded up to
 * the cent so the pot is never short (350 € ÷ 12 = 29,17 €). Throws a
 * RangeError for fewer than one whole month.
 */
export function setAsideMonthly(billAmount: Cents, months: number): Cents {
  if (!Number.isInteger(months) || months < 1) {
    throw new RangeError(`A set-aside needs 1 month or more, got ${months}`);
  }
  return Math.ceil(billAmount / months) as Cents;
}

/** What the pot can still cover: its balance minus what it owes back. */
export function potAvailable(pot: PotWithBalance): Cents {
  return (pot.balance - pot.owedBack) as Cents;
}

/**
 * The part of an expense its pot pays: min(amount, Σ live `potRepay` amounts
 * whose `sourceTransactionId` is the expense), done or not. It doesn't count
 * in _spent_ or _committed_.
 */
export function potCovered(tx: Transaction, pending: PendingTransfer[]): Cents {
  let repaid = 0;
  for (const p of pending) {
    if (
      p.kind === "potRepay" &&
      p.sourceTransactionId === tx.id &&
      p.deletedAt === null
    ) {
      repaid += p.amount;
    }
  }
  return Math.min(tx.amount, repaid) as Cents;
}

/**
 * The pot's savings lines month by month to its target month, from the
 * current budget month of `input` (counted only if not settled yet).
 */
export function potTargetPace(
  pot: PotWithBalance,
  input: MonthInput,
  today: IsoDate,
): PotPace {
  return notImplemented("pots.potTargetPace", pot, input, today);
}

/** Months between two bills, by the set-aside's frequency. */
const CYCLE_MONTHS = {
  every2: 2,
  every3: 3,
  every6: 6,
  yearly: 12,
} as const;

/**
 * A set-aside's proposed monthly amount (the bill over a full cycle), and
 * the catch-up when fewer than a cycle's payments fit before the bill:
 * from `fromMonth` to `billMonth` included, `setAsideMonthly(bill, months)`
 * (_Pour être prêt en juillet : 50 € par mois pendant 7 mois_). A bill month
 * before `fromMonth` aims at the bill's next occurrence, a cycle on.
 */
export function setAsideProposal(
  billAmount: Cents,
  frequency: "every2" | "every3" | "every6" | "yearly",
  billMonth: MonthKey,
  fromMonth: MonthKey,
): SetAsideProposal {
  const cycleMonths = CYCLE_MONTHS[frequency];
  const behind = monthsBetween(billMonth, fromMonth);
  const firstBill =
    behind > 0
      ? addMonths(billMonth, Math.ceil(behind / cycleMonths) * cycleMonths)
      : billMonth;
  const months = monthsBetween(fromMonth, firstBill) + 1;
  return {
    cycleMonths,
    cycle: setAsideMonthly(billAmount, cycleMonths),
    catchUp:
      months < cycleMonths
        ? { months, monthly: setAsideMonthly(billAmount, months) }
        : null,
  };
}

/** A loan's progress from its bill line; `remaining` is `loanRemaining`. */
export function loanProgress(
  loan: Account,
  input: MonthInput,
  remaining: Cents,
): LoanProgress {
  return notImplemented("pots.loanProgress", loan, input, remaining);
}

/**
 * An instalment line's payments (`instalmentMonths`): a month with a live
 * row on the line counting for it is settled, at its rows' net (ink, _Déjà
 * payé_); the others at their planned amount, the last one the remainder
 * (pencil, _Reste à payer_).
 */
export function instalmentProgress(
  line: Line,
  input: MonthInput,
): InstalmentProgress {
  const actuals = lineActuals(line, input);
  const months = instalmentMonths(line);
  const payments = months.map((month) => {
    const actual = actuals.get(month);
    return actual === undefined
      ? { month, amount: plannedAmount(line, month, input), settled: false }
      : { month, amount: actual, settled: true };
  });
  let paid = 0;
  let toPay = 0;
  let made = 0;
  for (const p of payments) {
    if (p.settled) {
      made += 1;
      paid += p.amount;
    } else {
      toPay += p.amount;
    }
  }
  return {
    count: line.instalmentCount ?? months.length,
    made,
    paid,
    toPay,
    lastMonth: months.at(-1) ?? line.endMonth ?? line.startMonth,
    payments,
  };
}

/**
 * Per budget month, the net of the line's live rows counting for it
 * (expenses, income and transfers in, refunds out, adjustments nothing, as a
 * dated line's actual in `month.ts`). Present in the map = settled.
 */
function lineActuals(line: Line, input: PlanContext): Map<MonthKey, Cents> {
  const actuals = new Map<MonthKey, Cents>();
  for (const tx of input.transactions) {
    if (tx.deletedAt !== null || tx.lineId !== line.id) continue;
    const month = tx.countsFor ?? budgetMonthOf(tx.date, input.rules);
    const amount =
      tx.type === "refund"
        ? -tx.amount
        : tx.type === "adjustment"
          ? 0
          : tx.amount;
    actuals.set(month, (actuals.get(month) ?? 0) + amount);
  }
  return actuals;
}
