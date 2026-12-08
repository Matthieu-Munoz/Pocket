// Setup step 6: before-Pocket entries (phase 2 plan, Task T5 and Decisions).
// Balances are api-sync's: here the rows' flags say they stay out of them.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { type IsoDate, newId } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ServiceError } from "@/server/api";
import { setBeforePocket } from "./before-pocket";
import { listTransactions } from "./transactions";
import { insertExampleWorld } from "./transactions.fixture";

const A = exampleIds.accounts;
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
  // A fresh setup: the plan and accounts, nothing logged yet.
  await insertExampleWorld(t.db, { transactions: false });
});

/** The example's step 6 (setup.md § Step 6). */
const step6 = {
  lines: [
    { lineId: L.salaire, amount: 240_000 },
    { lineId: L.titresRestaurant, amount: 18_000 },
    { lineId: L.loyer, amount: 78_000 },
    { lineId: L.voyage, amount: 20_000 },
    { lineId: L.epargneGenerale, amount: 10_000 },
    { lineId: L.electricite, amount: 6_800 },
  ],
  spent: [{ lineId: null, amount: 27_670 }],
};

const beforePocketRows = () =>
  t.db
    .select()
    .from(schema.transactions)
    .where(sql`${schema.transactions.beforePocket}`);

describe("setBeforePocket", () => {
  it("creates the example's entries: before-Pocket, today, this month, on the default account", async () => {
    const { transactions } = await setBeforePocket(t.db, step6, { today });
    expect(transactions.map((tx) => [tx.type, tx.lineId, tx.amount])).toEqual([
      ["income", L.salaire, 240_000],
      ["income", L.titresRestaurant, 18_000],
      ["expense", L.loyer, 78_000],
      ["expense", L.voyage, 20_000],
      ["expense", L.epargneGenerale, 10_000],
      ["expense", L.electricite, 6_800],
      ["expense", null, 27_670],
    ]);
    for (const tx of transactions) {
      expect(tx).toMatchObject({
        beforePocket: true,
        source: "manual",
        date: today,
        countsFor: "2026-12",
        accountId: A.compteCourant,
        occurrenceMonth: null,
        deletedAt: null,
        tags: [],
      });
    }
    // Activity lists them in the month (under Avant Pocket).
    const listed = await listTransactions(
      t.db,
      { month: "2026-12" },
      exampleWorld.rules,
    );
    expect(listed.transactions).toHaveLength(7);
  });

  it("spent per line becomes expenses on those lines", async () => {
    const { transactions } = await setBeforePocket(
      t.db,
      {
        lines: [],
        spent: [
          { lineId: L.courses, amount: 15_000 },
          { lineId: L.sorties, amount: 12_670 },
        ],
      },
      { today },
    );
    expect(transactions.map((tx) => [tx.type, tx.lineId])).toEqual([
      ["expense", L.courses],
      ["expense", L.sorties],
    ]);
  });

  it("a second call replaces the month's entries and nothing else", async () => {
    const logged = newId();
    await t.db.insert(schema.transactions).values([
      {
        id: logged,
        type: "expense",
        amount: 1290,
        date: today,
        accountId: A.compteCourant,
      },
      {
        type: "expense",
        amount: 5000,
        date: "2026-11-20" as IsoDate,
        countsFor: "2026-11",
        accountId: A.compteCourant,
        beforePocket: true,
      },
    ] as (typeof schema.transactions.$inferInsert)[]);
    await setBeforePocket(t.db, step6, { today });
    const second = await setBeforePocket(
      t.db,
      { lines: [{ lineId: L.salaire, amount: 239_000 }], spent: [] },
      { today },
    );
    expect(second.transactions).toHaveLength(1);
    const rows = await beforePocketRows();
    expect(rows.map((r) => [r.countsFor, r.amount]).sort()).toEqual([
      ["2026-11", 5000],
      ["2026-12", 239_000],
    ]);
    const kept = await t.db
      .select()
      .from(schema.transactions)
      .where(sql`${schema.transactions.id} = ${logged}`);
    expect(kept).toHaveLength(1);
  });

  it("calls at the same time (a double click, a retry) leave one set of entries", async () => {
    const results = await Promise.all(
      [1, 2, 3].map(() => setBeforePocket(t.db, step6, { today })),
    );
    for (const r of results) expect(r.transactions).toHaveLength(7);
    const rows = await beforePocketRows();
    expect(rows).toHaveLength(7);
    // The last call to commit wins: its rows are the ones kept.
    const kept = new Set(rows.map((r) => r.id));
    expect(
      results.filter((r) => r.transactions.every((tx) => kept.has(tx.id))),
    ).toHaveLength(1);
  });

  it("nothing checked clears the month's entries", async () => {
    await setBeforePocket(t.db, step6, { today });
    const { transactions } = await setBeforePocket(
      t.db,
      { lines: [], spent: [] },
      { today },
    );
    expect(transactions).toEqual([]);
    expect(await beforePocketRows()).toEqual([]);
  });

  it("answers 404 for an unknown line or without a default account, and writes nothing", async () => {
    const unknown = await setBeforePocket(
      t.db,
      { lines: [{ lineId: newId(), amount: 100 }], spent: [] },
      { today },
    ).catch((e: unknown) => e);
    expect(unknown).toBeInstanceOf(ServiceError);
    expect((unknown as ServiceError).status).toBe(404);

    await t.db.update(schema.settings).set({ defaultAccountId: null });
    const noAccount = await setBeforePocket(t.db, step6, { today }).catch(
      (e: unknown) => e,
    );
    expect((noAccount as ServiceError).status).toBe(404);
    expect(await beforePocketRows()).toEqual([]);
  });
});
