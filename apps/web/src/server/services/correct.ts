// POST accounts/:id/correct (phase 2 plan, Task S4; accounts.md § Correct
// balance): the balance the bank shows, recorded as one signed `adjustment`
// for the difference, dated today (or on the account's starting date when it
// is later: hardening plan, Decisions), through the transactions service.
//
// - `potId`: the pot's balance is corrected (the adjustment is on the pot, so
//   its savings account moves too). A loan's balance is what is still owed.
// - The same balance saves nothing and answers `transaction: null` (_C’est le
//   même solde_).
// - `transactionId` (an adjustment of this account, and pot) edits that
//   adjustment instead of adding one: the difference is taken from the
//   balance without it. When nothing is left to adjust, it is deleted (soft)
//   and the answer is `transaction: null`.
// - Every correction sets the account's `checkedOn` to today (_Vérifié le_,
//   phase 4), adjustment or not; undoing it (deleting the adjustment) leaves
//   that date.
import "server-only";
import { type Db, schema, sql } from "@pocket/db";
import {
  type AccountCorrectRequest,
  type AccountCorrectResponse,
  accountCorrectRequestSchema,
  type Id,
  type IsoDate,
  newId,
  type Transaction,
} from "@pocket/shared";
import { notFound, validate } from "@/server/api";
import { accountOf } from "./accounts";
import {
  balanceOfAccount,
  balanceOfPot,
  loadBalanceInputs,
  withAccountBalances,
} from "./balances";
import {
  deleteTransaction,
  getTransaction,
  upsertTransaction,
} from "./transactions";

const { accounts, pots } = schema;

export async function correctBalance(
  db: Db,
  accountId: Id,
  input: AccountCorrectRequest,
  opts: {
    /** Today in Europe/Paris, read once by the route: the adjustment's date. */
    today: IsoDate;
  },
): Promise<AccountCorrectResponse> {
  const body = validate(accountCorrectRequestSchema, input);
  return db.transaction(async (tx) => {
    // Two corrections of one account at once: the second sees the first.
    const [account] = await tx
      .select()
      .from(accounts)
      .where(sql`${accounts.id} = ${accountId}`)
      .for("no key update");
    if (!account) throw notFound();

    const potId = body.potId ?? null;
    let pot: typeof pots.$inferSelect | undefined;
    if (potId !== null) {
      [pot] = await tx
        .select()
        .from(pots)
        .where(
          sql`${pots.id} = ${potId} and ${pots.accountId} = ${account.id}`,
        );
      if (!pot) throw notFound();
    }

    let previous: Transaction | null = null;
    if (body.transactionId !== undefined) {
      previous = await getTransaction(tx, body.transactionId);
      if (
        previous?.type !== "adjustment" ||
        previous.accountId !== account.id ||
        previous.potId !== potId
      ) {
        throw notFound();
      }
    }

    const inputs = await loadBalanceInputs(tx);
    const editedId = previous?.id;
    const without = {
      ...inputs,
      transactions: inputs.transactions.filter((t) => t.id !== editedId),
    };
    const current = pot
      ? balanceOfPot(pot, without).balance
      : balanceOfAccount(accountOf(account), without);
    const difference = body.balance - current;

    // Balances count from the account's starting date: on an account that
    // starts after today, an adjustment dated today wouldn't count.
    const startsLater = account.startingDate > opts.today;
    const date = startsLater ? account.startingDate : opts.today;

    let transaction: Transaction | null = null;
    if (difference !== 0) {
      ({ transaction } = await upsertTransaction(
        tx,
        previous?.id ?? newId(),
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
          tags: previous?.tags ?? [],
        },
        // The adjustment's own date bounds it, not the wall clock.
        { today: date },
      ));
    } else if (previous && previous.deletedAt === null) {
      await deleteTransaction(tx, previous.id);
    }

    // _Vérifié le_: checked today, adjusted or not (phase 4 plan, Decisions).
    const [checked] = await tx
      .update(accounts)
      .set({ checkedOn: opts.today })
      .where(sql`${accounts.id} = ${account.id}`)
      .returning();
    if (!checked) throw notFound();

    const [withBalance] = await withAccountBalances(tx, [accountOf(checked)]);
    if (!withBalance) throw new Error(`Account ${account.id} has no balance`);
    return { transaction, account: withBalance };
  });
}
