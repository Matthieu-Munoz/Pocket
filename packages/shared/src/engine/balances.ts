// Account, pot and loan balances, and the counts-for rule
// (docs/spec/02-concepts.md#transaction, #account, #pot). Implemented in
// Phase 2 (engine-logging).
import type { Account } from "../domain/accounts";
import type { Line } from "../domain/lines";
import type { Pot } from "../domain/pots";
import {
  type Cents,
  diffDays,
  type IsoDate,
  type MonthKey,
} from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { EffectiveTransfer } from "../domain/transfers";
import { type CalendarContext, rowRules } from "./account-months";
import { addMonths, budgetMonthOf } from "./calendar";
import { withoutStart } from "./first-month";
import { dueDate, plannedIn } from "./schedule";

/** Transactions that move money: live and not before-Pocket. */
function moves(tx: Transaction): boolean {
  return tx.deletedAt === null && !tx.beforePocket;
}

/**
 * Starting balance plus every live, non-before-Pocket transaction on the
 * account (transfers in and out, signed adjustments), up to `asOf` included.
 *
 * A transaction dated before the account's `startingDate` doesn't count: the
 * starting balance (the balance that morning) already includes it.
 *
 * Expenses (pot-paid ones too: the paying account really paid) take money
 * out; income and refunds put it in; a transfer leaves `accountId` and lands
 * on `toAccountId`; an adjustment adds its signed amount.
 */
export function accountBalance(
  account: Account,
  txs: Transaction[],
  asOf?: IsoDate,
): Cents {
  let balance = account.startingBalance;
  for (const tx of txs) {
    if (!moves(tx)) continue;
    if (asOf !== undefined && tx.date > asOf) continue;
    if (tx.date < account.startingDate) continue;
    if (tx.accountId === account.id) {
      switch (tx.type) {
        case "expense":
        case "transfer":
          balance -= tx.amount;
          break;
        case "income":
        case "refund":
        case "adjustment":
          balance += tx.amount;
          break;
      }
    }
    if (tx.type === "transfer" && tx.toAccountId === account.id) {
      balance += tx.amount;
    }
  }
  return balance;
}

/**
 * The pot's balance (starting balance, transfers in and out, adjustments) and
 * what it owes back: live, undone pending transfers out of it (`potRepay`,
 * and `coverFromPot`: money the pot has already promised).
 *
 * An expense paid from the pot doesn't move the pot: its pending transfer
 * does, once done (a transfer out of the pot). `startingDate` is the pot's
 * account's: what is dated before it is already in the starting balance,
 * as for `accountBalance`, so the account and its pots stay in step.
 */
export function potBalance(
  pot: Pot,
  txs: Transaction[],
  pending: EffectiveTransfer[],
  startingDate: IsoDate,
): { balance: Cents; owedBack: Cents } {
  // The actual transfer still moves its full amount between accounts.
  // Concurrent confirmations can leave part funded by loose savings.
  const assigned = new Map(
    pending.flatMap((p) =>
      p.fromPotId === pot.id &&
      p.transferTransactionId &&
      p.doneAt &&
      !p.deletedAt &&
      p.potContribution !== undefined
        ? [[p.transferTransactionId, p.potContribution] as const]
        : [],
    ),
  );
  let balance = pot.startingBalance;
  for (const tx of txs) {
    if (!moves(tx)) continue;
    if (tx.date < startingDate) continue;
    if (tx.type === "transfer") {
      if (tx.potId === pot.id) balance -= assigned.get(tx.id) ?? tx.amount;
      if (tx.toPotId === pot.id) balance += tx.amount;
    } else if (tx.type === "adjustment" && tx.potId === pot.id) {
      balance += tx.amount;
    }
  }
  let owedBack = 0;
  for (const p of pending) {
    if (
      p.fromPotId === pot.id &&
      p.doneAt === null &&
      p.deletedAt === null &&
      (p.kind === "potRepay" || p.kind === "coverFromPot")
    ) {
      owedBack += p.amount;
    }
  }
  return { balance, owedBack };
}

/**
 * Starting remaining − payments on the loan's bill line + adjustments.
 *
 * Payments are the live, non-before-Pocket expenses on any line whose
 * `loanAccountId` is the loan (refunds on it count back); adjustments are the
 * signed ones recorded on the loan account itself. Those dated before the
 * loan's `startingDate` are already in its starting remaining.
 */
export function loanRemaining(
  loan: Account,
  txs: Transaction[],
  lines: Line[],
): Cents {
  const loanLines = new Set<string>(
    lines.filter((l) => l.loanAccountId === loan.id).map((l) => l.id),
  );
  let remaining = loan.startingBalance;
  for (const tx of txs) {
    if (!moves(tx)) continue;
    if (tx.date < loan.startingDate) continue;
    if (tx.lineId !== null && loanLines.has(tx.lineId)) {
      if (tx.type === "expense") remaining -= tx.amount;
      else if (tx.type === "refund") remaining += tx.amount;
    }
    if (tx.type === "adjustment" && tx.accountId === loan.id) {
      remaining += tx.amount;
    }
  }
  return remaining;
}

/** The counts-for rule's window: up to this many days before the due date. */
const COUNTS_FOR_WINDOW_DAYS = 7;

/**
 * The budget month a transaction counts for: its `countsFor` when set, the
 * next budget month when it is on a dated line within 7 days before that
 * line's due date there, else the month of its date. Both are read on the
 * row's own calendar (`rowRules`): its line's, else its account's.
 *
 * "Next" is the month after the date's, the line must be planned in
 * it (it occurs there and wasn't archived before it), and its due date is
 * `dueDate`'s (clamped) one. The date's own month wins when the line's own
 * occurrence there is due on or after the date (a transition month can clamp
 * it to the month's last day, still ahead). A line missing from `lines`
 * (deleted) never moves a transaction. Clients call this for the counts-for
 * suggestion and send the result as `countsFor`.
 */
export function countsForMonth(
  tx: Transaction,
  lines: Line[],
  ctx: CalendarContext,
): MonthKey {
  if (tx.countsFor !== null) return tx.countsFor;
  // The calendar alone: a payment the first month's opening already holds is
  // still its month's.
  const { accounts } = ctx;
  const rules = withoutStart(ctx.rules);
  const calendar = { rules, accounts };
  const own = budgetMonthOf(tx.date, rowRules(tx, { rules, accounts, lines }));
  const line =
    tx.lineId === null ? undefined : lines.find((l) => l.id === tx.lineId);
  if (!line) return own;
  const next = addMonths(own, 1);
  if (!plannedIn(line, next, calendar)) return own;
  if (plannedIn(line, own, calendar)) {
    const ownDue = dueDate(line, own, calendar);
    if (ownDue !== null && ownDue >= tx.date) return own;
  }
  const due = dueDate(line, next, calendar);
  if (due === null) return own;
  const daysBefore = diffDays(tx.date, due);
  return daysBefore >= 1 && daysBefore <= COUNTS_FOR_WINDOW_DAYS ? next : own;
}
