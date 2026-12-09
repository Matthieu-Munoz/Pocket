// GET subscriptions (phase 3 plan, Task A4; subscriptions.md § Data): the
// active subscription lines and the engine's totals for the next 12 months.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  CONFLICT_MESSAGES,
  type IsoDate,
  type MonthKey,
  subscriptionsResponseSchema,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { insertBaselineWorld } from "./baseline.fixture";
import { listSubscriptions } from "./subscriptions";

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

const { lines, lineOverrides } = schema;

describe("listSubscriptions", () => {
  it("the example's three lines and their totals", async () => {
    const res = await listSubscriptions(t.db, today);
    expect(subscriptionsResponseSchema.parse(res)).toEqual(res);
    expect(res.lines.map((l) => l.id).sort()).toEqual(
      [L.telephone, L.netflix, L.stockageEnLigne].sort(),
    );
    expect(res.monthly).toBe(3198);
    expect(res.yearly).toBe(38375);
  });

  it("overrides don't change the totals", async () => {
    await t.db.insert(lineOverrides).values({
      lineId: L.netflix,
      month: "2026-12" as MonthKey,
      amount: 1599,
    });
    const res = await listSubscriptions(t.db, today);
    expect(res.yearly).toBe(38375);
  });

  it("archived and ended lines are left out", async () => {
    await t.db
      .update(lines)
      .set({ archivedAt: "2026-12-01T10:00:00.000Z" })
      .where(sql`${lines.id} = ${L.netflix}`);
    await t.db
      .update(lines)
      .set({ endMonth: "2026-11" as MonthKey })
      .where(sql`${lines.id} = ${L.telephone}`);
    const res = await listSubscriptions(t.db, today);
    expect(res.lines.map((l) => l.id)).toEqual([L.stockageEnLigne]);
    expect(res.yearly).toBe(38375 - 12 * 1349 - 12 * 1599);
  });

  it("before setup's start day: 409 setupNotStarted, like the other month routes", async () => {
    await t.db.delete(schema.monthStartRules);
    await expect(listSubscriptions(t.db, today)).rejects.toMatchObject({
      status: 409,
      message: CONFLICT_MESSAGES.setupNotStarted,
    });
  });
});
