// Account and pot balances as the lists answer them. Phase 1: the starting
// balance, nothing owed back (phase 1 plan, Decisions: balances). Phase 2
// (engine-balances, api-transactions) replaces these bodies with the engine's
// `accountBalance` / `potBalance` over the stored transactions.
import "server-only";
import type { Db } from "@pocket/db";
import type {
  Account,
  AccountWithBalance,
  Pot,
  PotWithBalance,
} from "@pocket/shared";

export async function withAccountBalances(
  _db: Db,
  accounts: Account[],
): Promise<AccountWithBalance[]> {
  return accounts.map((account) => ({
    ...account,
    balance: account.startingBalance,
  }));
}

export async function withPotBalances(
  _db: Db,
  pots: Pot[],
): Promise<PotWithBalance[]> {
  return pots.map((pot) => ({
    ...pot,
    balance: pot.startingBalance,
    owedBack: 0,
  }));
}
