// Settings, the month start rules and the start day (plan Task A2).
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import { DEFAULT_REMINDERS, type IsoDate } from "@pocket/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  ensureSettings,
  getSettingsResponse,
  listRules,
  patchSettings,
  setStartDay,
} from "./settings";
import { patchSetup } from "./setup";

const TODAY = "2026-12-10" as IsoDate;
let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await t.db.execute(sql`delete from ${schema.monthStartRules}`);
  await t.db.execute(sql`delete from ${schema.settings}`);
});

describe("ensureSettings", () => {
  it("creates the singleton on first read: setup at start-day, default reminders", async () => {
    const settings = await ensureSettings(t.db);
    expect(settings).toMatchObject({
      setupStep: "start-day",
      setupDoneAt: null,
      defaultAccountId: null,
      reminders: DEFAULT_REMINDERS,
    });
    expect(settings.id).toEqual(expect.any(String));
    expect(await ensureSettings(t.db)).toEqual(settings);
  });

  it("two concurrent first reads leave exactly one row", async () => {
    const [a, b] = await Promise.all([
      ensureSettings(t.db),
      ensureSettings(t.db),
    ]);
    expect(a.id).toBe(b.id);
    expect(await t.db.select().from(schema.settings)).toHaveLength(1);
  });
});

describe("setStartDay", () => {
  it("during setup: replaces the only rule, from the budget month today falls in", async () => {
    expect(await setStartDay(t.db, 5, TODAY)).toEqual([
      { fromMonth: "2026-12", startDay: 5 },
    ]);
    // Today (10 décembre) falls in the month that started 15 novembre.
    expect(await setStartDay(t.db, 15, TODAY)).toEqual([
      { fromMonth: "2026-11", startDay: 15 },
    ]);
    expect(await listRules(t.db)).toEqual([
      { fromMonth: "2026-11", startDay: 15 },
    ]);
  });

  it("after setup: takes effect from the month after next (changeStartDay)", async () => {
    await setStartDay(t.db, 5, TODAY);
    await patchSetup(t.db, { done: true });
    const expected = [
      { fromMonth: "2026-12", startDay: 5 },
      { fromMonth: "2027-02", startDay: 1 },
    ];
    expect(await setStartDay(t.db, 1, TODAY)).toEqual(expected);
    expect(await listRules(t.db)).toEqual(expected);
    // A second change replaces the pending one.
    expect(await setStartDay(t.db, 10, TODAY)).toEqual([
      { fromMonth: "2026-12", startDay: 5 },
      { fromMonth: "2027-02", startDay: 10 },
    ]);
  });

  it("during a transition month: the open month keeps its dates, the new rule waits a month more", async () => {
    // Set up long ago, then changed from the 5th to the 1st: March starts on
    // the 1st, and February (5 Feb → 28 Feb) is the transition month.
    await t.db.insert(schema.monthStartRules).values([
      { fromMonth: "2026-01", startDay: 5 },
      { fromMonth: "2026-03", startDay: 1 },
    ] as (typeof schema.monthStartRules.$inferInsert)[]);
    await patchSetup(t.db, { done: true });
    const today = "2026-02-10" as IsoDate; // budget month 2026-02
    const expected = [
      { fromMonth: "2026-01", startDay: 5 },
      { fromMonth: "2026-03", startDay: 1 },
      { fromMonth: "2026-04", startDay: 15 },
    ];
    expect(await setStartDay(t.db, 15, today)).toEqual(expected);
    expect(await listRules(t.db)).toEqual(expected);
  });

  it("a start day outside 1–31: 400 invalid", async () => {
    await expect(setStartDay(t.db, 0, TODAY)).rejects.toMatchObject({
      status: 400,
      code: "invalid",
    });
  });
});

describe("patchSettings", () => {
  it("merges a partial reminders patch into the stored reminders", async () => {
    const res = await patchSettings(t.db, {
      reminders: { dailyEnabled: false },
    });
    expect(res.settings.reminders).toEqual({
      ...DEFAULT_REMINDERS,
      dailyEnabled: false,
    });
    const again = await patchSettings(t.db, {
      reminders: { weeklyDay: 1 },
    });
    expect(again.settings.reminders).toEqual({
      ...DEFAULT_REMINDERS,
      dailyEnabled: false,
      weeklyDay: 1,
    });
  });

  it("an unknown default account: 404", async () => {
    await expect(
      patchSettings(t.db, {
        defaultAccountId: "01900000-0000-7000-8000-000000000000",
      }),
    ).rejects.toMatchObject({ status: 404, code: "not_found" });
  });

  it("an invalid patch: 400 invalid", async () => {
    await expect(
      patchSettings(t.db, { reminders: { dailyTime: "25:00" } }),
    ).rejects.toMatchObject({ status: 400, code: "invalid" });
  });
});

describe("getSettingsResponse", () => {
  it("answers the settings and every rule, oldest first", async () => {
    await setStartDay(t.db, 5, TODAY);
    await patchSetup(t.db, { done: true });
    await setStartDay(t.db, 1, TODAY);
    const res = await getSettingsResponse(t.db);
    expect(res.settings.setupStep).toBeNull();
    expect(res.rules).toEqual([
      { fromMonth: "2026-12", startDay: 5 },
      { fromMonth: "2027-02", startDay: 1 },
    ]);
  });
});
