// Add's loader (quick add, Task W2): the suggestions look 180 days back, so
// Add reads the rows dated in that window (and those of the two budget
// months it always read), and the current month's progress for what's left.
import { schema } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { addDays, type Id, type IsoDate, newId } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { insertBaselineWorld } from "@/server/services/baseline.fixture";
import { readAddData } from "./load-add";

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
  await insertBaselineWorld(t.db);
});

async function insertNamed(date: IsoDate, name: string): Promise<Id> {
  const id = newId();
  await t.db.insert(schema.transactions).values({
    id,
    type: "expense",
    amount: 420,
    date,
    countsFor: null,
    accountId: A.compteCourant,
    name,
    emoji: "🥐",
  });
  return id;
}

describe("readAddData", () => {
  it("reads the rows of the last 180 days, not the 181st", async () => {
    const in180 = await insertNamed(addDays(today, -180), "Boulangerie");
    const in181 = await insertNamed(addDays(today, -181), "Fromagerie");
    const data = await readAddData(t.db, today);
    const ids = new Set(data.transactions.map((tx) => tx.id));
    expect(ids.has(in180)).toBe(true);
    expect(ids.has(in181)).toBe(false);
    // Each row once, the example world's December rows still there.
    expect(ids.size).toBe(data.transactions.length);
    const december = exampleWorld.transactions.find(
      (tx) => tx.date === "2026-12-09",
    );
    if (december) expect(ids.has(december.id)).toBe(true);
  });

  it("the current month's progress: Courses, 13 € left this week", async () => {
    const data = await readAddData(t.db, today);
    const courses = data.progress.find((p) => p.lineId === L.courses);
    expect(courses?.week).toMatchObject({ planned: 3500, spent: 2200 });
    // Spending lines only.
    const kinds = new Set(
      data.progress.map(
        (p) => exampleWorld.lines.find((l) => l.id === p.lineId)?.kind,
      ),
    );
    expect([...kinds]).toEqual(["spending"]);
  });

  it("edit mode: the transaction, or null once deleted", async () => {
    const id = await insertNamed(today, "Pressing");
    expect((await readAddData(t.db, today, id)).edit?.id).toBe(id);
    expect((await readAddData(t.db, today, newId())).edit).toBeNull();
  });
});
