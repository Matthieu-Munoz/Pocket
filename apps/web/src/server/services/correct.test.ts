// Correct balance (phase 2 plan, Task S4; accounts.md § Correct balance): the
// balance the bank shows becomes one signed adjustment for the difference,
// dated today, on the pot when `potId` is given; the same balance saves
// nothing; `transactionId` edits that adjustment instead of adding one.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type AccountCorrectRequest,
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  newId,
  VALIDATION_MESSAGES,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ServiceError } from "@/server/api";
import { listAccounts } from "./accounts";
import { insertBaselineWorld } from "./baseline.fixture";
import { correctBalance } from "./correct";
import { listPots } from "./pots";
import { runSync } from "./sync";
import {
  deleteTransaction,
  getTransaction,
  upsertTransaction,
} from "./transactions";

const A = exampleIds.accounts;
const P = exampleIds.pots;
const T = exampleIds.transactions;
const today = "2026-12-10" as IsoDate;

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await insertBaselineWorld(t.db);
});

const correct = (accountId: Id, body: AccountCorrectRequest) =>
  correctBalance(t.db, accountId, body, { today });

async function adjustments() {
  return t.db
    .select()
    .from(schema.transactions)
    .where(sql`${schema.transactions.type} = 'adjustment'`);
}

async function balanceOf(accountId: Id): Promise<number | undefined> {
  return (await listAccounts(t.db, {})).find((a) => a.id === accountId)
    ?.balance;
}

async function potBalanceOf(potId: Id): Promise<number | undefined> {
  return (await listPots(t.db, {})).find((p) => p.id === potId)?.balance;
}

async function rejection(promise: Promise<unknown>): Promise<ServiceError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  if (!(error instanceof ServiceError))
    throw new Error(`Not rejected: ${error}`);
  return error;
}

describe("correctBalance", () => {
  it("a new balance creates one signed adjustment for the difference, dated today", async () => {
    // The accounts.md example: 1 482,35 € in Pocket, 1 469,95 € at the bank.
    const { transaction, account } = await correct(A.compteCourant, {
      balance: 146995,
    });
    expect(transaction).toMatchObject({
      type: "adjustment",
      amount: -1240,
      date: today,
      countsFor: "2026-12",
      accountId: A.compteCourant,
      potId: null,
      lineId: null,
      toAccountId: null,
      toPotId: null,
      source: "manual",
      beforePocket: false,
      deletedAt: null,
    });
    expect(account).toMatchObject({ id: A.compteCourant, balance: 146995 });
    expect(await balanceOf(A.compteCourant)).toBe(146995);
    expect(await adjustments()).toHaveLength(1);
  });

  it("with potId the adjustment is on the pot: the pot and its account move", async () => {
    const { transaction, account } = await correct(A.livretA, {
      balance: 181000,
      potId: P.voyage,
    });
    expect(transaction).toMatchObject({
      type: "adjustment",
      amount: 1000,
      accountId: A.livretA,
      potId: P.voyage,
    });
    expect(await potBalanceOf(P.voyage)).toBe(181000);
    expect(account.balance).toBe(620000 + 1000);
  });

  it("on a pot, a transfer dated before the account's starting date isn't in the figure measured against", async () => {
    // Livret A starts on 2026-12-01: this transfer is already in Provision's
    // 116,68 €, so the bank's 116,68 € saves nothing.
    await upsertTransaction(
      t.db,
      newId(),
      {
        type: "transfer",
        amount: 5000,
        date: "2026-11-30" as IsoDate,
        countsFor: null,
        accountId: A.compteCourant,
        potId: null,
        toAccountId: A.livretA,
        toPotId: P.provision,
        lineId: null,
        description: null,
        name: null,
        emoji: null,
        paidFromPotId: null,
        tags: [],
      },
      { today },
    );
    const same = await correct(A.livretA, {
      balance: 11668,
      potId: P.provision,
    });
    expect(same.transaction).toBeNull();
    expect(await adjustments()).toHaveLength(0);
  });

  it("a loan: the adjustment corrects what is still owed", async () => {
    const { transaction, account } = await correct(A.pretAuto, {
      balance: 320000,
    });
    expect(transaction).toMatchObject({
      amount: -4000,
      accountId: A.pretAuto,
    });
    expect(account.balance).toBe(320000);
    // The paying account doesn't move.
    expect(await balanceOf(A.compteCourant)).toBe(148235);
  });

  it("an account starting after today: the adjustment is dated on its starting date, so it counts", async () => {
    await t.db
      .update(schema.accounts)
      .set({ startingDate: "2026-12-15" as IsoDate })
      .where(sql`${schema.accounts.id} = ${A.especes}`);
    const { transaction, account } = await correct(A.especes, {
      balance: 12345,
    });
    expect(transaction).toMatchObject({
      type: "adjustment",
      date: "2026-12-15",
      accountId: A.especes,
    });
    expect(account.balance).toBe(12345);
    expect(await balanceOf(A.especes)).toBe(12345);
    expect(await adjustments()).toHaveLength(1);

    const again = await correct(A.especes, { balance: 12345 });
    expect(again.transaction).toBeNull();
    expect(await adjustments()).toHaveLength(1);
  });

  it("that adjustment, dated after today, can still be edited (PUT and sync) while its date stays", async () => {
    await t.db
      .update(schema.accounts)
      .set({ startingDate: "2026-12-15" as IsoDate })
      .where(sql`${schema.accounts.id} = ${A.especes}`);
    const { transaction } = await correct(A.especes, { balance: 12345 });
    if (!transaction) throw new Error("No adjustment");
    const edit = (description: string) => ({
      type: "adjustment" as const,
      amount: transaction.amount,
      date: transaction.date,
      countsFor: transaction.countsFor,
      accountId: A.especes,
      potId: null,
      toAccountId: null,
      toPotId: null,
      lineId: null,
      description,
      name: null,
      emoji: null,
      paidFromPotId: null,
      tags: [],
    });

    const put = await upsertTransaction(t.db, transaction.id, edit("Caisse"), {
      today,
    });
    expect(put.transaction).toMatchObject({
      date: "2026-12-15",
      description: "Caisse",
    });

    const opId = newId();
    const { results } = await runSync(
      t.db,
      [
        {
          opId,
          kind: "tx.upsert",
          id: transaction.id,
          body: edit("Tirelire"),
        },
      ],
      { today },
    );
    expect(results).toEqual([{ opId, status: "ok" }]);
    expect((await getTransaction(t.db, transaction.id))?.description).toBe(
      "Tirelire",
    );

    // Moving it to another future date is still refused.
    const moved = await rejection(
      upsertTransaction(
        t.db,
        transaction.id,
        { ...edit("Tirelire"), date: "2026-12-16" as IsoDate },
        { today },
      ),
    );
    expect(moved.message).toBe(VALIDATION_MESSAGES.futureDate);
  });

  it("the same balance answers transaction null and saves nothing", async () => {
    const same = await correct(A.compteCourant, { balance: 148235 });
    expect(same.transaction).toBeNull();
    expect(same.account.balance).toBe(148235);
    const samePot = await correct(A.livretA, {
      balance: 180000,
      potId: P.voyage,
    });
    expect(samePot.transaction).toBeNull();
    expect(await adjustments()).toHaveLength(0);
  });

  it("transactionId edits that adjustment instead of adding one", async () => {
    const first = await correct(A.compteCourant, { balance: 146995 });
    const id = first.transaction?.id as Id;
    const edited = await correct(A.compteCourant, {
      balance: 147235,
      transactionId: id,
    });
    expect(edited.transaction).toMatchObject({ id, amount: -1000 });
    expect(edited.account.balance).toBe(147235);
    expect(await adjustments()).toHaveLength(1);

    // Sent again: nothing changes, the adjustment as it stands.
    const again = await correct(A.compteCourant, {
      balance: 147235,
      transactionId: id,
    });
    expect(again.transaction).toEqual(edited.transaction);
  });

  it("transactionId with the balance Pocket has without it: the adjustment goes", async () => {
    const first = await correct(A.compteCourant, { balance: 146995 });
    const id = first.transaction?.id as Id;
    const back = await correct(A.compteCourant, {
      balance: 148235,
      transactionId: id,
    });
    expect(back.transaction).toBeNull();
    expect(back.account.balance).toBe(148235);
    expect((await getTransaction(t.db, id))?.deletedAt).not.toBeNull();
  });

  it("an unknown account, a pot of another account, or a transactionId that isn't its adjustment: 404", async () => {
    for (const attempt of [
      () => correct(newId(), { balance: 100 }),
      () => correct(A.compteCourant, { balance: 100, potId: P.voyage }),
      () => correct(A.livretA, { balance: 100, potId: newId() }),
      () => correct(A.compteCourant, { balance: 100, transactionId: newId() }),
      () =>
        correct(A.compteCourant, { balance: 100, transactionId: T.croquettes }),
    ]) {
      const error = await rejection(attempt());
      expect(error.status).toBe(404);
      expect(error.message).toBe(ERROR_MESSAGES.not_found);
    }
    const onPot = await correct(A.livretA, {
      balance: 181000,
      potId: P.voyage,
    });
    const error = await rejection(
      correct(A.livretA, {
        balance: 100,
        transactionId: onPot.transaction?.id as Id,
      }),
    );
    expect(error.status).toBe(404);
  });

  it("a balance outside the cents range is a 400", async () => {
    const error = await rejection(
      correct(A.compteCourant, { balance: 1.5 } as AccountCorrectRequest),
    );
    expect(error.status).toBe(400);
    expect(error.code).toBe("invalid");
  });
});

// _Vérifié le_ (phase 4 plan, Task A3; Decisions: Vérifié le): a correction
// records the day the balance was checked, with or without an adjustment.
describe("checked on", () => {
  async function checkedOn(accountId: Id) {
    const [row] = await t.db
      .select({ checkedOn: schema.accounts.checkedOn })
      .from(schema.accounts)
      .where(sql`${schema.accounts.id} = ${accountId}`);
    return row?.checkedOn ?? null;
  }

  it("the same balance: transaction null, checkedOn today", async () => {
    expect(await checkedOn(A.compteCourant)).toBeNull();
    const current = await balanceOf(A.compteCourant);
    const res = await correct(A.compteCourant, { balance: current ?? 0 });
    expect(res.transaction).toBeNull();
    expect(res.account.checkedOn).toBe(today);
    expect(await checkedOn(A.compteCourant)).toBe(today);
  });

  it("with a gap: the adjustment, and checkedOn today", async () => {
    const res = await correct(A.compteCourant, { balance: 146995 });
    expect(res.transaction).toMatchObject({ type: "adjustment" });
    expect(res.account.checkedOn).toBe(today);
    expect(await checkedOn(A.compteCourant)).toBe(today);
  });

  it("a pot's correction checks its account", async () => {
    const res = await correct(A.livretA, { balance: 181000, potId: P.voyage });
    expect(res.account.checkedOn).toBe(today);
  });

  it("an account starting after today is checked today, not on its starting date", async () => {
    await t.db
      .update(schema.accounts)
      .set({ startingDate: "2026-12-15" as IsoDate })
      .where(sql`${schema.accounts.id} = ${A.especes}`);
    const res = await correct(A.especes, { balance: 12345 });
    expect(res.account.checkedOn).toBe(today);
  });

  it("undoing a correction (deleting its adjustment) leaves checkedOn", async () => {
    const res = await correct(A.compteCourant, { balance: 146995 });
    await deleteTransaction(t.db, res.transaction?.id as Id);
    expect(await checkedOn(A.compteCourant)).toBe(today);
  });
});
