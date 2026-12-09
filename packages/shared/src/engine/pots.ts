// Pots and loans: what a pot covers, its pace, set-asides, a loan's and an
// instalment's progress (docs/spec/02-concepts.md#pot, #set-aside-sinking-fund,
// #instalment-purchase, #account; Phase 4 plan, Decisions). Implemented in
// Phase 4 (engine-pots).
import type { Account } from "../domain/accounts";
import type { Line } from "../domain/lines";
import type { Cents, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import { notImplemented } from "./stub";
import type {
  InstalmentProgress,
  LoanProgress,
  MonthInput,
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

/** The monthly savings that cover a bill in `months` months, rounded up to the cent (350 € ÷ 12 = 29,17 €). */
export function setAsideMonthly(billAmount: Cents, months: number): Cents {
  return notImplemented("pots.setAsideMonthly", billAmount, months);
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

/** A set-aside's proposed monthly amount, and the catch-up when its first bill is sooner than a cycle. */
export function setAsideProposal(
  billAmount: Cents,
  frequency: "every2" | "every3" | "every6" | "yearly",
  billMonth: MonthKey,
  fromMonth: MonthKey,
): SetAsideProposal {
  return notImplemented(
    "pots.setAsideProposal",
    billAmount,
    frequency,
    billMonth,
    fromMonth,
  );
}

/** A loan's progress from its bill line; `remaining` is `loanRemaining`. */
export function loanProgress(
  loan: Account,
  input: MonthInput,
  remaining: Cents,
): LoanProgress {
  return notImplemented("pots.loanProgress", loan, input, remaining);
}

/** An instalment line's payments: settled ones at their actuals, the rest planned. */
export function instalmentProgress(
  line: Line,
  input: MonthInput,
): InstalmentProgress {
  return notImplemented("pots.instalmentProgress", line, input);
}
