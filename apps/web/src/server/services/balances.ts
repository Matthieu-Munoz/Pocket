// Account and pot balances as the lists, the bootstrap and Correct balance
// answer them (phase 2 plan, Task S1): the engine's `accountBalance` (a loan:
// `loanRemaining` over its lines) and `potBalance` over the stored live
// transactions and the undone pending transfers. Soft-deleted rows, and the
// before-Pocket and pre-starting-date ones, move nothing: the engine skips
// those dated before the account's (or loan's) startingDate, and
// `balanceOfPot` skips those dated before the pot's account's one (plan,
// "Decisions after wave 2a: Balances and the starting date").
import "server-only";
import { schema, sql } from "@pocket/db";
import {
  type Account,
  type AccountWithBalance,
  accountBalance,
  type Cents,
  type Id,
  type IsoDate,
  type Line,
  loanRemaining,
  type PendingTransfer,
  type Pot,
  type PotWithBalance,
  potBalance,
  type Transaction,
} from "@pocket/shared";
import type { DbOrTx } from "@/server/api";

const { accounts, transactions, pendingTransfers, lines } = schema;

/** What the balance formulas read: live, non-before-Pocket transactions, undone pending transfers, loan lines. */
export type BalanceInputs = {
  transactions: Transaction[];
  pending: PendingTransfer[];
  /** The lines that pay a loan (archived ones too: their payments still count). */
  loanLines: Line[];
  /** Every account's startingDate (archived ones too), for its pots' balances. */
  startingDates: Map<Id, IsoDate>;
};

export async function loadBalanceInputs(db: DbOrTx): Promise<BalanceInputs> {
  const rows = await db
    .select()
    .from(transactions)
    .where(
      sql`${transactions.deletedAt} is null and not ${transactions.beforePocket}`,
    );
  const pending = await db
    .select()
    .from(pendingTransfers)
    .where(sql`${pendingTransfers.doneAt} is null`);
  const loanLines = await db
    .select()
    .from(lines)
    .where(sql`${lines.loanAccountId} is not null`);
  const starts = await db
    .select({ id: accounts.id, startingDate: accounts.startingDate })
    .from(accounts);
  // Tags don't move money: the formulas never read them.
  return {
    transactions: rows.map((r) => ({ ...r, tags: [] })),
    pending,
    loanLines,
    startingDates: new Map(starts.map((a) => [a.id, a.startingDate])),
  };
}

/** The account's balance today; a loan's is what is still owed. */
export function balanceOfAccount(
  account: Account,
  inputs: BalanceInputs,
): Cents {
  return account.kind === "loan"
    ? loanRemaining(account, inputs.transactions, inputs.loanLines)
    : accountBalance(account, inputs.transactions);
}

/**
 * The pot's balance and what it owes back. A transaction dated before the
 * pot's account's startingDate is already in the pot's starting balance, as
 * it is in the account's: skipping it keeps the account and its pots in step.
 */
export function balanceOfPot(
  pot: Pot,
  inputs: BalanceInputs,
): { balance: Cents; owedBack: Cents } {
  const start = inputs.startingDates.get(pot.accountId);
  const txs =
    start === undefined
      ? inputs.transactions
      : inputs.transactions.filter((tx) => tx.date >= start);
  return potBalance(pot, txs, inputs.pending);
}

export async function withAccountBalances(
  db: DbOrTx,
  accounts: Account[],
  inputs?: BalanceInputs,
): Promise<AccountWithBalance[]> {
  if (accounts.length === 0) return [];
  const loaded = inputs ?? (await loadBalanceInputs(db));
  return accounts.map((account) => ({
    ...account,
    balance: balanceOfAccount(account, loaded),
  }));
}

export async function withPotBalances(
  db: DbOrTx,
  pots: Pot[],
  inputs?: BalanceInputs,
): Promise<PotWithBalance[]> {
  if (pots.length === 0) return [];
  const loaded = inputs ?? (await loadBalanceInputs(db));
  return pots.map((pot) => ({ ...pot, ...balanceOfPot(pot, loaded) }));
}
