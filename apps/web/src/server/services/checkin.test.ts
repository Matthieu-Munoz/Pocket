// The weekly check-in on the server (Phase 6 plan, Task A1; Decisions: a
// week's check-in is stored, which week and the banner, the engine takes the
// next budget month, reminders are queued). The engine's `weekReview` is
// mocked here: these tests pin what the server hands it and what it does with
// the answer. The seed's real figures are in checkin.figures.test.ts.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  DEFAULT_REMINDERS,
  type IsoDate,
  type MonthInput,
  type MonthKey,
  newId,
  type SyncOp,
  type WeekReview,
  weekReview,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { insertBaselineWorld } from "./baseline.fixture";
import { getBootstrap } from "./bootstrap";
import { clockOn, getCheckIn, markCheckInDone } from "./checkin";
import { getMonthSummary } from "./months";
import { ensureSettings, patchSettings, setStartDay } from "./settings";
import { runSync } from "./sync";

vi.mock("@pocket/shared", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@pocket/shared")>();
  return { ...actual, weekReview: vi.fn() };
});

const DEC = "2026-12" as MonthKey;
const sunday = "2026-12-13" as IsoDate;
const monday = "2026-12-07" as IsoDate;
const SPENT = 18900;

/** What the mocked engine answers: a valid review of `week`, spent 189,00 €. */
function fakeReview(
  input: MonthInput,
  week: { start: IsoDate; end: IsoDate },
): WeekReview {
  return {
    week,
    weeklyLines: [],
    spent: SPENT,
    unplanned: [],
    dueNextWeek: [],
    balanceCheck: null,
    monthReminder: {
      month: input.month,
      leftToSpend: 0,
      forecast: 0,
      perDay: 0,
      monthEnd: input.range.end,
    },
    lateChanges: [],
    straddle: null,
    firstWeek: null,
    doneAt: null,
  };
}

const engine = vi.mocked(weekReview);

let t: TestDb;

beforeAll(async () => {
  t = await createTestDb();
});
afterAll(async () => {
  await t?.drop();
});
beforeEach(async () => {
  await insertBaselineWorld(t.db);
  engine.mockReset();
  engine.mockImplementation((input, week) => fakeReview(input, week));
});

/** The engine's last call: its input, week, today and next month. */
function lastCall() {
  const call = engine.mock.calls.at(-1);
  if (!call) throw new Error("weekReview wasn't called");
  const [input, week, today, next] = call;
  return { input, week, today, next };
}

const checkIns = () =>
  t.db.select().from(schema.checkIns).orderBy(schema.checkIns.week);

describe("GET check-in", () => {
  it("the example week: the engine gets décembre, the week, today, and no next month", async () => {
    const review = await getCheckIn(t.db, { week: sunday }, { today: sunday });
    const { input, week, today, next } = lastCall();
    expect(input.month).toBe(DEC);
    expect(input.range).toMatchObject({
      start: "2026-12-05",
      end: "2027-01-04",
    });
    expect(week).toEqual({ start: monday, end: sunday });
    expect(today).toBe(sunday);
    expect(next).toBeUndefined();
    expect(review.week).toEqual({ start: monday, end: sunday });
    expect(review.spent).toBe(SPENT);
    expect(review.doneAt).toBeNull();
  });

  it("any day of the week reviews that week; no day: the week of today", async () => {
    await getCheckIn(
      t.db,
      { week: "2026-12-09" as IsoDate },
      { today: sunday },
    );
    expect(lastCall().week).toEqual({ start: monday, end: sunday });
    await getCheckIn(t.db, {}, { today: "2026-12-10" as IsoDate });
    expect(lastCall().week).toEqual({ start: monday, end: sunday });
  });

  it("the input holds what the phone caches: the 13 months up to today's, the week's rows among them", async () => {
    await getCheckIn(t.db, { week: sunday }, { today: sunday });
    const ids = new Set(lastCall().input.transactions.map((tx) => tx.id));
    // Pharmacie, mercredi 9 (the week); the salary and rent of décembre.
    expect(ids.has(exampleIds.transactions.pharmacie)).toBe(true);
    expect(ids.has(exampleIds.transactions.salaire)).toBe(true);
    expect(ids.has(exampleIds.transactions.loyer)).toBe(true);
  });

  it("a week whose next week reaches janvier (28 déc. → 3 janv., months from the 5th) passes janvier as next", async () => {
    const today = "2027-01-03" as IsoDate;
    await getCheckIn(t.db, { week: today }, { today });
    const { input, week, next } = lastCall();
    expect(week).toEqual({ start: "2026-12-28", end: "2027-01-03" });
    expect(input.month).toBe(DEC);
    expect(next?.month).toBe("2027-01");
    expect(next?.range).toMatchObject({
      start: "2027-01-05",
      end: "2027-02-04",
    });
    // The same plan and rows as the month's input.
    expect(next?.transactions).toBe(input.transactions);
    expect(next?.lines).toBe(input.lines);
  });

  it("the start day changed mid-year (to 1 on 10 déc.): janvier's last week passes février, from the 1st", async () => {
    await setStartDay(t.db, 1, "2026-12-10" as IsoDate);
    const today = "2027-01-31" as IsoDate;
    await getCheckIn(t.db, { week: today }, { today });
    const { input, next } = lastCall();
    expect(input.month).toBe("2027-01");
    expect(input.range).toMatchObject({
      start: "2027-01-05",
      end: "2027-01-31",
    });
    expect(next?.month).toBe("2027-02");
    expect(next?.range).toMatchObject({
      start: "2027-02-01",
      end: "2027-02-28",
    });
  });

  it("a week done answers its doneAt", async () => {
    const now = new Date("2026-12-13T18:05:00.000Z");
    await markCheckInDone(t.db, { week: sunday }, { now });
    const review = await getCheckIn(t.db, { week: sunday }, { today: sunday });
    expect(review.doneAt).toBe(now.toISOString());
  });

  it("before setup's start day: 409 setupNotStarted", async () => {
    await t.db.execute(sql`delete from ${schema.monthStartRules}`);
    await expect(
      getCheckIn(t.db, { week: sunday }, { today: sunday }),
    ).rejects.toMatchObject({ status: 409, code: "conflict" });
  });
});

describe("POST check-in/done", () => {
  it("stored as the week's Monday; a second _Terminer_ keeps the first doneAt", async () => {
    const first = new Date("2026-12-13T18:05:00.000Z");
    const a = await markCheckInDone(
      t.db,
      { week: "2026-12-10" as IsoDate },
      { now: first },
    );
    expect(a).toMatchObject({ week: monday, doneAt: first.toISOString() });
    const b = await markCheckInDone(
      t.db,
      { week: sunday },
      { now: new Date("2026-12-14T08:00:00.000Z") },
    );
    expect(b).toEqual(a);
    expect(await checkIns()).toHaveLength(1);
  });

  it("a week that isn't a date: 400 invalid", async () => {
    await expect(
      markCheckInDone(
        t.db,
        { week: "2026-13-01" as IsoDate },
        {
          now: new Date(),
        },
      ),
    ).rejects.toMatchObject({ status: 400, code: "invalid" });
  });
});

describe("POST sync: checkIn.done and settings.reminders", () => {
  it("checkIn.done replayed twice, and a second op for the same week: ok, one row, the first doneAt", async () => {
    const op: SyncOp = {
      opId: newId(),
      kind: "checkIn.done",
      body: { week: "2026-12-12" as IsoDate },
    };
    const first = new Date("2026-12-13T18:05:00.000Z");
    const r1 = await runSync(t.db, [op, op], { today: sunday, now: first });
    expect(r1.results.map((r) => r.status)).toEqual(["ok", "ok"]);
    const again: SyncOp = { ...op, opId: newId() };
    const r2 = await runSync(t.db, [op, again], {
      today: sunday,
      now: new Date("2026-12-13T19:00:00.000Z"),
    });
    expect(r2.results.map((r) => r.status)).toEqual(["ok", "ok"]);
    const rows = await checkIns();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      week: monday,
      doneAt: first.toISOString(),
    });
  });

  it("settings.reminders patches only the fields it carries", async () => {
    const op: SyncOp = {
      opId: newId(),
      kind: "settings.reminders",
      body: { weeklyDay: 5, weeklyTime: "18:30" },
    };
    const { results } = await runSync(t.db, [op], { today: sunday });
    expect(results).toEqual([{ opId: op.opId, status: "ok" }]);
    expect((await ensureSettings(t.db)).reminders).toEqual({
      ...DEFAULT_REMINDERS,
      weeklyDay: 5,
      weeklyTime: "18:30",
    });
  });

  it("settings.reminders: the later op wins, a replay changes nothing", async () => {
    const off: SyncOp = {
      opId: newId(),
      kind: "settings.reminders",
      body: { dailyEnabled: false },
    };
    const on: SyncOp = {
      opId: newId(),
      kind: "settings.reminders",
      body: { dailyEnabled: true, dailyTime: "21:00" },
    };
    await runSync(t.db, [off, on], { today: sunday });
    await runSync(t.db, [off], { today: sunday });
    expect((await ensureSettings(t.db)).reminders).toEqual({
      ...DEFAULT_REMINDERS,
      dailyEnabled: true,
      dailyTime: "21:00",
    });
  });

  it("settings.reminders with a field the schema refuses: rejected invalid, nothing written", async () => {
    const op = {
      opId: newId(),
      kind: "settings.reminders",
      body: { weeklyDay: 9 },
    };
    const { results } = await runSync(t.db, [op], { today: sunday });
    expect(results[0]).toMatchObject({ status: "rejected", code: "invalid" });
    expect((await ensureSettings(t.db)).reminders).toEqual(DEFAULT_REMINDERS);
  });
});

describe("the month summary's checkIn (Home's banner)", () => {
  // The reminder at 19:05, so 19:04 is before it (Review Focus 1).
  beforeEach(async () => {
    await patchSettings(t.db, { reminders: { weeklyTime: "19:05" } });
  });

  const at = (today: string, iso: string) =>
    getMonthSummary(t.db, DEC, today as IsoDate, { now: new Date(iso) });

  it("Sunday 19:04: none; 19:05: the week ending today, with what it spent", async () => {
    expect((await at(sunday, "2026-12-13T18:04:00.000Z")).checkIn).toBeNull();
    expect((await at(sunday, "2026-12-13T18:05:00.000Z")).checkIn).toEqual({
      week: monday,
      spent: SPENT,
    });
    expect(lastCall().week).toEqual({ start: monday, end: sunday });
  });

  it("Monday 23:59: still last week's; Tuesday 00:00: gone", async () => {
    expect(
      (await at("2026-12-14", "2026-12-14T22:59:00.000Z")).checkIn,
    ).toEqual({ week: monday, spent: SPENT });
    expect(
      (await at("2026-12-15", "2026-12-14T23:00:00.000Z")).checkIn,
    ).toBeNull();
  });

  it("done: gone, on any month's summary", async () => {
    await markCheckInDone(t.db, { week: sunday }, { now: new Date() });
    expect((await at(sunday, "2026-12-13T19:00:00.000Z")).checkIn).toBeNull();
    expect(
      (await at("2026-12-14", "2026-12-14T10:00:00.000Z")).checkIn,
    ).toBeNull();
  });

  it("shown whether or not the weekly reminder is on", async () => {
    await patchSettings(t.db, { reminders: { weeklyEnabled: false } });
    expect((await at(sunday, "2026-12-13T19:00:00.000Z")).checkIn).toEqual({
      week: monday,
      spent: SPENT,
    });
  });

  it("on another month's summary too (novembre)", async () => {
    const summary = await getMonthSummary(t.db, "2026-11" as MonthKey, sunday, {
      now: new Date("2026-12-13T19:00:00.000Z"),
    });
    expect(summary.checkIn).toEqual({ week: monday, spent: SPENT });
  });

  it("before setup is done: none", async () => {
    await t.db.update(schema.settings).set({ setupDoneAt: null });
    expect((await at(sunday, "2026-12-13T19:00:00.000Z")).checkIn).toBeNull();
  });

  it("without a clock (the callers that don't show the banner): none, and the engine isn't asked", async () => {
    const summary = await getMonthSummary(t.db, DEC, sunday);
    expect(summary.checkIn).toBeNull();
    expect(engine).not.toHaveBeenCalled();
  });
});

describe("the banner's week and hours: engine-checkin's checkInWeek and checkInBanner", () => {
  const at = (today: string, iso: string) =>
    getMonthSummary(t.db, DEC, today as IsoDate, { now: new Date(iso) });

  it("a reminder on Friday 18:00: from Friday 18:00 to the end of Monday", async () => {
    await patchSettings(t.db, {
      reminders: { weeklyDay: 5, weeklyTime: "18:00" },
    });
    expect(
      (await at("2026-12-11", "2026-12-11T16:59:00.000Z")).checkIn,
    ).toBeNull();
    expect(
      (await at("2026-12-11", "2026-12-11T17:00:00.000Z")).checkIn,
    ).toEqual({ week: monday, spent: SPENT });
    expect(
      (await at("2026-12-12", "2026-12-12T07:00:00.000Z")).checkIn,
    ).toEqual({ week: monday, spent: SPENT });
    expect(
      (await at("2026-12-14", "2026-12-14T22:59:00.000Z")).checkIn,
    ).toEqual({ week: monday, spent: SPENT });
    expect(
      (await at("2026-12-15", "2026-12-14T23:00:00.000Z")).checkIn,
    ).toBeNull();
  });

  it("a reminder on Monday 09:00 reviews the week before, from 09:00 to the end of that Monday", async () => {
    await patchSettings(t.db, {
      reminders: { weeklyDay: 1, weeklyTime: "09:00" },
    });
    // Not on the Sunday before: the window opens with the Monday reminder.
    expect((await at(sunday, "2026-12-13T19:00:00.000Z")).checkIn).toBeNull();
    expect(
      (await at("2026-12-14", "2026-12-14T07:59:00.000Z")).checkIn,
    ).toBeNull();
    expect(
      (await at("2026-12-14", "2026-12-14T08:00:00.000Z")).checkIn,
    ).toEqual({ week: monday, spent: SPENT });
    expect(lastCall().week).toEqual({ start: monday, end: sunday });
    // Done: no banner for the new week either, before next Monday.
    await markCheckInDone(t.db, { week: monday }, { now: new Date() });
    expect(
      (await at("2026-12-14", "2026-12-14T10:00:00.000Z")).checkIn,
    ).toBeNull();
  });

  it("not for a week that ended before setup", async () => {
    await t.db
      .update(schema.settings)
      .set({ setupDoneAt: "2026-12-14T09:00:00.000Z" });
    expect(
      (await at("2026-12-14", "2026-12-14T11:00:00.000Z")).checkIn,
    ).toBeNull();
  });

  it("outside its hours the engine isn't asked", async () => {
    expect(
      (await at("2026-12-16", "2026-12-16T11:00:00.000Z")).checkIn,
    ).toBeNull();
    expect(engine).not.toHaveBeenCalled();
  });

  it("a pinned today (POCKET_TODAY) on another day than the clock's: the pinned day at the clock's time", async () => {
    // The clock says Sunday 20 at 19:05; today is pinned to Sunday 13.
    expect((await at(sunday, "2026-12-20T18:05:00.000Z")).checkIn).toEqual({
      week: monday,
      spent: SPENT,
    });
    // Pinned to Saturday 12, same clock: before the reminder's day.
    expect(
      (await at("2026-12-12", "2026-12-20T18:05:00.000Z")).checkIn,
    ).toBeNull();
  });
});

describe("clockOn (the banner's clock under a pinned today)", () => {
  it("now itself when today is now's day in Paris", () => {
    const now = new Date("2026-12-13T18:05:00.000Z");
    expect(clockOn(sunday, now)).toBe(now);
  });

  it("the pinned day at now's Paris time of day, winter and summer", () => {
    expect(
      clockOn(sunday, new Date("2026-07-05T17:00:30.000Z")).toISOString(),
    ).toBe("2026-12-13T18:00:30.000Z");
    expect(
      clockOn(
        "2026-07-05" as IsoDate,
        new Date("2026-12-13T18:05:00.000Z"),
      ).toISOString(),
    ).toBe("2026-07-05T17:05:00.000Z");
    // Paris midnight on the 15th: the pinned day's midnight.
    expect(
      clockOn(sunday, new Date("2026-12-14T23:00:00.000Z")).toISOString(),
    ).toBe("2026-12-12T23:00:00.000Z");
  });
});

describe("bootstrap: checkIns", () => {
  it("carries this week's and the seven before's check-ins, not older ones", async () => {
    for (const week of ["2026-10-12", "2026-10-19", "2026-12-07"]) {
      await markCheckInDone(
        t.db,
        { week: week as IsoDate },
        { now: new Date(`${week}T20:00:00.000Z`) },
      );
    }
    const bundle = await getBootstrap(t.db, {
      today: sunday,
      now: new Date("2026-12-13T18:00:00.000Z"),
    });
    // This week's Monday is 7 déc.; eight weeks reach back to 19 oct.
    expect(bundle.checkIns.map((c) => c.week)).toEqual([
      "2026-10-19",
      "2026-12-07",
    ]);
  });
});
