// Real balances (phase 2 plan, Task S1): the engine's accountBalance,
// loanRemaining and potBalance over the stored transactions and pending
// transfers. The seeded example world gives Task L1's figures.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  type Id,
  type IsoDate,
  newId,
  type TransactionUpsert,
  transactionUpsertSchema,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import { listAccounts } from "./accounts";
import { insertBaselineWorld } from "./baseline.fixture";
import { listPots } from "./pots";
import { upsertTransaction } from "./transactions";

const A = exampleIds.accounts;
const P = exampleIds.pots;
const L = exampleIds.lines;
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

async function accountBalances(): Promise<Record<Id, number>> {
  const accounts = await listAccounts(t.db, {});
  return Object.fromEntries(accounts.map((a) => [a.id, a.balance]));
}

async function potBalances(): Promise<
  Record<Id, { balance: number; owedBack: number }>
> {
  const pots = await listPots(t.db, {});
  return Object.fromEntries(
    pots.map((p) => [p.id, { balance: p.balance, owedBack: p.owedBack }]),
  );
}

const parse = (b: z.input<typeof transactionUpsertSchema>): TransactionUpsert =>
  transactionUpsertSchema.parse(b);

const expense = (
  fields: Partial<z.input<typeof transactionUpsertSchema>> = {},
): TransactionUpsert =>
  parse({
    type: "expense",
    amount: 1290,
    date: today,
    accountId: A.compteCourant,
    lineId: L.animaux,
    ...fields,
  });

describe("account balances", () => {
  it("the example world: Task L1's figures", async () => {
    expect(await accountBalances()).toEqual({
      [A.compteCourant]: 148235,
      [A.livretA]: 620000,
      [A.carteTitresRestaurant]: 14350,
      [A.especes]: 4000,
      [A.pretAuto]: 324000,
      [A.pretEtudiant]: 123500,
    });
  });

  it("an expense moves its account; deleting it moves it back", async () => {
    const id = newId();
    await upsertTransaction(t.db, id, expense({ amount: 1290 }), { today });
    expect((await accountBalances())[A.compteCourant]).toBe(148235 - 1290);
    await t.db
      .update(schema.transactions)
      .set({ deletedAt: "2026-12-10T19:00:00.000Z" })
      .where(sql`${schema.transactions.id} = ${id}`);
    expect((await accountBalances())[A.compteCourant]).toBe(148235);
  });

  it("before-Pocket entries and transactions before the starting date move nothing", async () => {
    const id = newId();
    await upsertTransaction(t.db, id, expense({ amount: 27670 }), { today });
    await t.db
      .update(schema.transactions)
      .set({ beforePocket: true })
      .where(sql`${schema.transactions.id} = ${id}`);
    await upsertTransaction(
      t.db,
      newId(),
      expense({ amount: 4500, date: "2026-11-30" }),
      { today },
    );
    expect((await accountBalances())[A.compteCourant]).toBe(148235);
  });

  it("a loan's balance is what is still owed: payments on its line lower it", async () => {
    await upsertTransaction(
      t.db,
      newId(),
      expense({ amount: 20000, lineId: L.pretEtudiant }),
      { today },
    );
    const balances = await accountBalances();
    expect(balances[A.pretEtudiant]).toBe(123500 - 20000);
    expect(balances[A.compteCourant]).toBe(148235 - 20000);
  });

  it("archived accounts have their balance too", async () => {
    await t.db
      .update(schema.accounts)
      .set({ archivedAt: "2026-12-10T19:00:00.000Z" })
      .where(sql`${schema.accounts.id} = ${A.especes}`);
    const archived = await listAccounts(t.db, { archived: true });
    expect(archived.map((a) => [a.id, a.balance])).toEqual([[A.especes, 4000]]);
  });
});

describe("pot balances", () => {
  it("the example world: Voyage 1 800 € with 180 € owed back, Épargne générale 4 080 €, Provision 116,68 €", async () => {
    expect(await potBalances()).toEqual({
      [P.voyage]: { balance: 180000, owedBack: 18000 },
      [P.epargneGenerale]: { balance: 408000, owedBack: 0 },
      [P.provision]: { balance: 11668, owedBack: 0 },
    });
  });

  it("a transfer into a pot and a signed adjustment on it move the pot and its account", async () => {
    await upsertTransaction(
      t.db,
      newId(),
      parse({
        type: "transfer",
        amount: 5000,
        date: today,
        accountId: A.compteCourant,
        toAccountId: A.livretA,
        toPotId: P.provision,
      }),
      { today },
    );
    await upsertTransaction(
      t.db,
      newId(),
      parse({
        type: "adjustment",
        amount: -1250,
        date: today,
        accountId: A.livretA,
        potId: P.voyage,
      }),
      { today },
    );
    const pots = await potBalances();
    expect(pots[P.provision]?.balance).toBe(11668 + 5000);
    expect(pots[P.voyage]?.balance).toBe(180000 - 1250);
    const accounts = await accountBalances();
    expect(accounts[A.livretA]).toBe(620000 + 5000 - 1250);
    expect(accounts[A.compteCourant]).toBe(148235 - 5000);
  });

  it("a transfer into a pot dated before its account's starting date moves neither the account nor the pot", async () => {
    // Livret A starts on 2026-12-01: its starting balance, and its pots',
    // already include what happened before.
    await upsertTransaction(
      t.db,
      newId(),
      parse({
        type: "transfer",
        amount: 5000,
        date: "2026-11-30",
        accountId: A.compteCourant,
        toAccountId: A.livretA,
        toPotId: P.provision,
      }),
      { today },
    );
    await upsertTransaction(
      t.db,
      newId(),
      parse({
        type: "adjustment",
        amount: -1250,
        date: "2026-11-30",
        accountId: A.livretA,
        potId: P.voyage,
      }),
      { today },
    );
    expect((await accountBalances())[A.livretA]).toBe(620000);
    const pots = await potBalances();
    expect(pots[P.provision]?.balance).toBe(11668);
    expect(pots[P.voyage]?.balance).toBe(180000);
    // Not in a pot stays 20 332: Livret A and its pots still agree.
    const inPots =
      (pots[P.voyage]?.balance ?? 0) +
      (pots[P.epargneGenerale]?.balance ?? 0) +
      (pots[P.provision]?.balance ?? 0);
    expect(620000 - inPots).toBe(20332);
  });

  it("the starting date's own day counts for the pot", async () => {
    await upsertTransaction(
      t.db,
      newId(),
      parse({
        type: "transfer",
        amount: 5000,
        date: "2026-12-01",
        accountId: A.compteCourant,
        toAccountId: A.livretA,
        toPotId: P.provision,
      }),
      { today },
    );
    expect((await potBalances())[P.provision]?.balance).toBe(11668 + 5000);
  });

  it("a done pending transfer is no longer owed back", async () => {
    await t.db
      .update(schema.pendingTransfers)
      .set({ doneAt: "2026-12-10T19:00:00.000Z" })
      .where(
        sql`${schema.pendingTransfers.id} = ${exampleIds.pendingTransfers.voyageBilletsDeTrain}`,
      );
    expect((await potBalances())[P.voyage]).toEqual({
      balance: 180000,
      owedBack: 0,
    });
  });
});
