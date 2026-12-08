// Account and pot balances as the lists, the bootstrap and Correct balance
// answer them (phase 2 plan, Task S1): the engine's `accountBalance` (a loan:
// `loanRemaining` over its lines) and `potBalance` over the stored live
// transactions and the undone pending transfers. Soft-deleted rows, and the
// before-Pocket and pre-starting-date ones the engine skips, move nothing.
import "server-only";
import { schema, sql } from "@pocket/db";
import {
  type Account,
  type AccountWithBalance,
  accountBalance,
  type Cents,
  type Line,
  loanRemaining,
  type PendingTransfer,
  type Pot,
  type PotWithBalance,
  potBalance,
  type Transaction,
} from "@pocket/shared";
import type { DbOrTx } from "@/server/api";

const { transactions, pendingTransfers, lines } = schema;

/** What the balance formulas read: live, non-before-Pocket transactions, undone pending transfers, loan lines. */
export type BalanceInputs = {
  transactions: Transaction[];
  pending: PendingTransfer[];
  /** The lines that pay a loan (archived ones too: their payments still count). */
  loanLines: Line[];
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
  // Tags don't move money: the formulas never read them.
  return {
    transactions: rows.map((r) => ({ ...r, tags: [] })),
    pending,
    loanLines,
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

export function balanceOfPot(
  pot: Pot,
  inputs: BalanceInputs,
): { balance: Cents; owedBack: Cents } {
  return potBalance(pot, inputs.transactions, inputs.pending);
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
