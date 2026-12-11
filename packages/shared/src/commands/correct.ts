// Correcting a balance (the service `correct.ts`, as `account.correct`;
// Task L2): the balance the bank shows, recorded as one signed `adjustment`
// for the difference, dated today (or on the account's starting date when
// it is later), through the upsert rule.
//
// - `potId`: the pot's balance is corrected (the adjustment is on the pot,
//   so its savings account moves too). A loan's balance is what is still
//   owed.
// - The same balance saves no adjustment and answers `transaction: null`.
// - `transactionId` (an adjustment of this account, and pot) edits that
//   adjustment instead of adding one: the difference is taken from the
//   balance without it. When nothing is left to adjust, it is deleted (soft).
// - Every correction sets the account's `checkedOn` to today (_Vérifié le_),
//   adjustment or not; undoing it (deleting the adjustment) leaves that date.
//
// The balances are the engine's over the local state (`ledgerBalances`):
// live, non-before-Pocket transactions and the pending transfers.
import type { AccountWithBalance } from "../api/accounts";
import type { Account } from "../domain/accounts";
import type { Pot } from "../domain/pots";
import type { Cents, Id, IsoDate } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { accountBalance, loanRemaining, potBalance } from "../engine/balances";
import type { LocalState } from "../local/types";
import {
  ledgerPendingTransfers,
  ledgerTransactions,
  transactionRowOf,
} from "./late-changes";
import {
  LedgerWrites,
  ledgerOutcome,
  ledgerWithWrites,
  ledgerRefuse as refuse,
  setTransactionDeletedIn,
  transactionOf,
  upsertTransactionIn,
} from "./transactions";
import type { CommandHandlers } from "./types";

/** The balance inputs over the local state (soft-deleted and before-Pocket rows move nothing). */
export function ledgerBalanceInputs(state: LocalState) {
  const startingDates = new Map<Id, IsoDate>();
  for (const r of state.records("account")) {
    if (r.data) startingDates.set(r.id, r.data.startingDate);
  }
  return {
    transactions: ledgerTransactions(state),
    pending: ledgerPendingTransfers(state),
    lines: state.all("line"),
    startingDates,
  };
}

type Inputs = ReturnType<typeof ledgerBalanceInputs>;

/** The account's balance; a loan's is what is still owed. */
export function ledgerAccountBalance(account: Account, inputs: Inputs): Cents {
  return account.kind === "loan"
    ? loanRemaining(account, inputs.transactions, inputs.lines)
    : accountBalance(account, inputs.transactions);
}

/** The pot's balance and what it owes back. */
export function ledgerPotBalance(
  pot: Pot,
  inputs: Inputs,
): { balance: Cents; owedBack: Cents } {
  return potBalance(
    pot,
    inputs.transactions,
    inputs.pending,
    inputs.startingDates.get(pot.accountId) ?? ("0000-01-01" as IsoDate),
  );
}

export const correctCommands: CommandHandlers<"account.correct"> = {
  "account.correct": (state, { id, body }, ctx) =>
    ledgerOutcome(() => {
      const account = state.get("account", id);
      if (!account) throw refuse.notFound();
      const potId = body.potId ?? null;
      const pot = potId === null ? null : state.get("pot", potId);
      if (potId !== null && pot?.accountId !== account.id) {
        throw refuse.notFound();
      }

      let previous: ReturnType<typeof transactionRowOf> = null;
      if (body.transactionId !== undefined) {
        previous = transactionRowOf(
          state.record("transaction", body.transactionId),
        );
        if (
          previous?.type !== "adjustment" ||
          previous.accountId !== account.id ||
          previous.potId !== potId
        ) {
          throw refuse.notFound();
        }
      }

      const inputs = ledgerBalanceInputs(state);
      const without = {
        ...inputs,
        transactions: inputs.transactions.filter((t) => t.id !== previous?.id),
      };
      const current = pot
        ? ledgerPotBalance(pot, without).balance
        : ledgerAccountBalance(account, without);
      const difference = body.balance - current;

      // Balances count from the account's starting date: on an account that
      // starts after today, an adjustment dated today wouldn't count.
      const startsLater = account.startingDate > ctx.today;
      const date = startsLater ? account.startingDate : ctx.today;

      const writes = new LedgerWrites();
      let transaction: Transaction | null = null;
      if (difference !== 0) {
        const upsert = upsertTransactionIn(
          state,
          previous?.id ?? ctx.newId(),
          {
            type: "adjustment",
            amount: difference,
            date,
            countsFor: null,
            accountId: account.id,
            potId,
            toAccountId: null,
            toPotId: null,
            lineId: null,
            description: previous?.description ?? null,
            name: null,
            emoji: null,
            paidFromPotId: null,
            tags: previous ? transactionOf(state, previous).tags : [],
          },
          ctx,
          // The adjustment's own date bounds it, not today.
          date,
        );
        writes.put(...upsert.writes.list());
        transaction = upsert.response.transaction;
      } else if (previous && previous.deletedAt === null) {
        writes.put(
          ...setTransactionDeletedIn(
            state,
            previous.id,
            true,
            ctx,
          ).writes.list(),
        );
      }

      // _Vérifié le_: checked today, adjusted or not.
      const checked =
        account.checkedOn === ctx.today
          ? account
          : { ...account, checkedOn: ctx.today, updatedAt: ctx.now };
      if (checked !== account) {
        writes.put({ kind: "account", id: account.id, data: checked });
      }
      const after = ledgerWithWrites(state, writes.list(), ctx);
      const withBalance: AccountWithBalance = {
        ...checked,
        balance: ledgerAccountBalance(checked, ledgerBalanceInputs(after)),
      };
      return {
        writes: writes.list(),
        result: { transaction, account: withBalance },
        notes: [],
      };
    }),
};
