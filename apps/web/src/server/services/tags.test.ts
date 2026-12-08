// GET tags: by last use, newest first, then name (phase 2 plan, Task T4).
import { schema } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { type IsoDate, newId, transactionUpsertSchema } from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listTags } from "./tags";
import { upsertTransaction } from "./transactions";
import { insertExampleWorld } from "./transactions.fixture";

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
  await insertExampleWorld(t.db);
  // The fixture's link is dated 8 Dec 2026 20:14 UTC; put it safely in the
  // past so links made now sort after it whatever the clock says.
  await t.db
    .update(schema.transactionTags)
    .set({ createdAt: "2026-01-01T00:00:00.000Z" });
});
afterAll(async () => {
  await t?.drop();
});

const tagged = (names: string[]) =>
  upsertTransaction(
    t.db,
    newId(),
    transactionUpsertSchema.parse({
      type: "expense",
      amount: 1000,
      date: "2026-12-10",
      accountId: exampleIds.accounts.compteCourant,
      tags: names,
    }),
    { today: "2026-12-10" as IsoDate },
  );

const names = async () => (await listTags(t.db)).map((tag) => tag.name);

describe("listTags", () => {
  it("answers the example world's tag", async () => {
    const tags = await listTags(t.db);
    expect(tags).toEqual([
      expect.objectContaining({
        id: exampleIds.tags.anniversaireLea,
        name: "Anniversaire Léa",
      }),
    ]);
  });

  it("orders by last use, newest first, then unused ones by name", async () => {
    await t.db
      .insert(schema.tags)
      .values([{ name: "zèbre" }, { name: "Alpha" }]);
    await tagged(["Bretagne"]);
    expect(await names()).toEqual([
      "Bretagne",
      "Anniversaire Léa",
      "Alpha",
      "zèbre",
    ]);
    await tagged(["anniversaire léa"]);
    expect(await names()).toEqual([
      "Anniversaire Léa",
      "Bretagne",
      "Alpha",
      "zèbre",
    ]);
  });
});
