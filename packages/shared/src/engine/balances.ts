// Account, pot and loan balances, and the counts-for rule
// (docs/spec/02-concepts.md#transaction, #account, #pot). Implemented in
// Phase 2 (engine-balances).
import type { Account } from "../domain/accounts";
import type { Line } from "../domain/lines";
import type { Pot } from "../domain/pots";
import type { Cents, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import type { MonthStartRule } from "./calendar";
import { notImplemented } from "./stub";

/** Transactions that move money: live and not before-Pocket. */
function moves(tx: Transaction): boolean {
  return tx.deletedAt === null && !tx.beforePocket;
}

/**
 * Starting balance plus every live, non-before-Pocket transaction on the
 * account (transfers in and out, signed adjustments), up to `asOf` included.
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
 * what it owes back: undone `potRepay` pending transfers from it.
 *
 * An expense paid from the pot doesn't move the pot: its pending transfer
 * does, once done (a transfer out of the pot).
 */
export function potBalance(
  pot: Pot,
  txs: Transaction[],
  pending: PendingTransfer[],
): { balance: Cents; owedBack: Cents } {
  let balance = pot.startingBalance;
  for (const tx of txs) {
    if (!moves(tx)) continue;
    if (tx.type === "transfer") {
      if (tx.potId === pot.id) balance -= tx.amount;
      if (tx.toPotId === pot.id) balance += tx.amount;
    } else if (tx.type === "adjustment" && tx.potId === pot.id) {
      balance += tx.amount;
    }
  }
  let owedBack = 0;
  for (const p of pending) {
    if (p.kind === "potRepay" && p.fromPotId === pot.id && p.doneAt === null) {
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
 * signed ones recorded on the loan account itself.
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

/**
 * The budget month a transaction counts for: its `countsFor` when set, the
 * next budget month when it is on a dated line within 7 days before that
 * line's due date there, else the budget month of its date.
 */
export function countsForMonth(
  tx: Transaction,
  lines: Line[],
  rules: MonthStartRule[],
): MonthKey {
  return notImplemented("balances.countsForMonth", tx, lines, rules);
}
