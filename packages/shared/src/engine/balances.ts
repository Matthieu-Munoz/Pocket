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

/**
 * Starting balance plus every live, non-before-Pocket transaction on the
 * account (transfers in and out, signed adjustments), up to `asOf` included.
 */
export function accountBalance(
  account: Account,
  txs: Transaction[],
  asOf?: IsoDate,
): Cents {
  return notImplemented("balances.accountBalance", account, txs, asOf);
}

/**
 * The pot's balance (starting balance, transfers in and out, adjustments) and
 * what it owes back: undone `potRepay` pending transfers from it.
 */
export function potBalance(
  pot: Pot,
  txs: Transaction[],
  pending: PendingTransfer[],
): { balance: Cents; owedBack: Cents } {
  return notImplemented("balances.potBalance", pot, txs, pending);
}

/** Starting remaining − payments on the loan's bill line + adjustments. */
export function loanRemaining(
  loan: Account,
  txs: Transaction[],
  lines: Line[],
): Cents {
  return notImplemented("balances.loanRemaining", loan, txs, lines);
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
