// The dev seed's novembre (gaps after owner test round 2). `pnpm db:seed`
// stores novembre's close and its −12 € late change; it must store
// novembre's rows too, or the first write that recomputes novembre (an edit
// in novembre, a pot repay ignored then restored) finds an empty month,
// carries −168,40 € and drops décembre's hero by 156,40 €. Dev only:
// production is never seeded.
import { schema, sql } from "@pocket/db";
import { seedExampleWorld } from "@pocket/db/seed";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import type { IsoDate, MonthKey } from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { getMonthSummary } from "./months";
import { getTransaction, upsertTransaction } from "./transactions";
import { deletePendingTransfer, restorePendingTransfer } from "./transfers";

const { carriedEntries } = schema;
const NOV = "2026-11" as MonthKey;
const DEC = "2026-12" as MonthKey;
const today = "2026-12-10" as IsoDate;

let t: TestDb;
let decBefore: number;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await seedExampleWorld(t.db);
  decBefore = await decembreLeftToSpend();
});

async function decembreLeftToSpend(): Promise<number> {
  return (await getMonthSummary(t.db, DEC, today)).figures.leftToSpend;
}

async function lateCarries(): Promise<[MonthKey, MonthKey, number][]> {
  const rows = await t.db
    .select()
    .from(carriedEntries)
    .where(sql`${carriedEntries.reason} = 'lateChange'`);
  return rows.map((r) => [r.fromMonth, r.intoMonth, r.amount]);
}

describe("the seeded novembre", () => {
  it("is seeded closed, its 12 € added after the close carried as −12 €", async () => {
    expect(await lateCarries()).toEqual([[NOV, DEC, -1200]]);
  });

  it("recomputes to −12 € when a write touches it (the 12 € saved unchanged)", async () => {
    const douze = await getTransaction(
      t.db,
      exampleIds.transactions.horsPlanApresCloture,
    );
    if (!douze) throw new Error("the 12 € isn't seeded");
    await upsertTransaction(
      t.db,
      douze.id,
      {
        type: douze.type,
        amount: douze.amount,
        date: douze.date,
        countsFor: douze.countsFor,
        accountId: douze.accountId,
        potId: douze.potId,
        toAccountId: douze.toAccountId,
        toPotId: douze.toPotId,
        lineId: douze.lineId,
        description: douze.description,
        name: douze.name,
        emoji: douze.emoji,
        paidFromPotId: douze.paidFromPotId,
        tags: douze.tags,
      },
      { today },
    );
    expect(await lateCarries()).toEqual([[NOV, DEC, -1200]]);
    expect(await decembreLeftToSpend()).toBe(decBefore);
  });

  it("recomputes to −12 € after the Billets de train repay is ignored, then restored", async () => {
    const repay = exampleIds.pendingTransfers.voyageBilletsDeTrain;
    await deletePendingTransfer(t.db, repay, { today });
    await restorePendingTransfer(t.db, repay, { today });
    expect(await lateCarries()).toEqual([[NOV, DEC, -1200]]);
    expect(await decembreLeftToSpend()).toBe(decBefore);
  });
});
