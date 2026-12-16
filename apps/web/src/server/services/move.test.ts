// Moving money between lines (phase 3 plan, Task A4; patterns.md § The
// move-money flow): the engine's overrides written for the month, capped at
// the source's room, with what each line had before for undo.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  CONFLICT_MESSAGES,
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  type MonthKey,
  monthClosedMessage,
  newId,
  type PlanMoveRequest,
} from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ServiceError } from "@/server/api";
import { insertBaselineWorld } from "./baseline.fixture";
import { deleteOverride, putOverride } from "./lines";
import { getMonthSummary } from "./months";
import { moveMoneyService } from "./move";

const L = exampleIds.lines;
const today = "2026-12-10" as IsoDate;
const DEC = "2026-12" as MonthKey;
const NOV = "2026-11" as MonthKey;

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

const move = (
  fromLineId: Id,
  toLineId: Id | null,
  amount: number,
  month: MonthKey = DEC,
) =>
  moveMoneyService(
    t.db,
    { month, fromLineId, toLineId, amount } as PlanMoveRequest,
    today,
  );

const stored = async () =>
  (
    await t.db
      .select({
        lineId: lineOverrides.lineId,
        month: lineOverrides.month,
        amount: lineOverrides.amount,
      })
      .from(lineOverrides)
  ).sort((a, b) => (a.lineId < b.lineId ? -1 : 1));

async function rejection(promise: Promise<unknown>): Promise<ServiceError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ServiceError);
  return error as ServiceError;
}

describe("moveMoneyService", () => {
  it("20 € from Coiffeur to Sorties: the two overrides, nothing before, the overspend covered: 20 € more to spend", async () => {
    const before = await getMonthSummary(t.db, DEC, today);
    const res = await move(L.coiffeur, L.sorties, 2000);
    expect(res.overrides).toEqual([
      expect.objectContaining({ lineId: L.coiffeur, month: DEC, amount: 500 }),
      expect.objectContaining({ lineId: L.sorties, month: DEC, amount: 8000 }),
    ]);
    expect(res.previous).toEqual([
      { lineId: L.coiffeur, month: DEC, amount: null },
      { lineId: L.sorties, month: DEC, amount: null },
    ]);
    const after = await getMonthSummary(t.db, DEC, today);
    expect(after.figures).toMatchObject({
      leftToSpend: before.figures.leftToSpend,
      forecast: before.figures.forecast + 2000,
    });
    expect(after.lines.find((l) => l.lineId === L.sorties)).toMatchObject({
      planned: 8000,
      over: 0,
    });
  });

  it("undo through PUT/DELETE overrides with previous puts back exactly what was there", async () => {
    await move(L.coiffeur, L.sorties, 2000);
    const first = await stored();
    const second = await move(L.coiffeur, L.sorties, 300);
    const undo = async (previous: typeof second.previous) => {
      for (const p of previous) {
        if (p.amount === null) await deleteOverride(t.db, p.lineId, p.month);
        else await putOverride(t.db, p.lineId, p.month, p.amount);
      }
    };
    await undo(second.previous);
    expect(await stored()).toEqual(first);

    await insertBaselineWorld(t.db);
    const only = await move(L.coiffeur, L.sorties, 2000);
    await undo(only.previous);
    expect(await stored()).toEqual([]);
  });

  it("again on top: the overrides are adjusted, not duplicated, and previous holds them", async () => {
    await move(L.coiffeur, L.sorties, 2000);
    const res = await move(L.coiffeur, L.sorties, 300);
    expect(res.overrides.map((o) => [o.lineId, o.amount])).toEqual([
      [L.coiffeur, 200],
      [L.sorties, 8300],
    ]);
    expect(res.previous).toEqual([
      { lineId: L.coiffeur, month: DEC, amount: 500 },
      { lineId: L.sorties, month: DEC, amount: 8000 },
    ]);
    expect(await stored()).toHaveLength(2);
  });

  it("into Courses (weekly): an extra for the month, the weekly amount untouched", async () => {
    const res = await move(L.cadeaux, L.courses, 2000);
    expect(res.overrides.map((o) => [o.lineId, o.amount])).toEqual([
      [L.cadeaux, 10000],
      [L.courses, 2000],
    ]);
    const [courses] = await t.db
      .select({ amount: lines.amount })
      .from(lines)
      .where(sql`${lines.id} = ${L.courses}`);
    expect(courses?.amount).toBe(3500);
    // The extra counts in the week of the override's `updatedAt`, which the
    // database stamps with the real clock: move it to `today`, or the test
    // breaks once that week is over.
    await t.db
      .update(lineOverrides)
      .set({ updatedAt: `${today}T10:00:00.000Z` })
      .where(sql`${lineOverrides.lineId} = ${L.courses}`);
    const summary = await getMonthSummary(t.db, DEC, today);
    expect(summary.lines.find((l) => l.lineId === L.courses)).toMatchObject({
      planned: 17500,
      week: { planned: 5500 },
    });
  });

  it("from a savings line with no target: only its override; what is available rises by it", async () => {
    const before = await getMonthSummary(t.db, DEC, today);
    const res = await move(L.provision, null, 2917);
    expect(res.overrides).toEqual([
      expect.objectContaining({ lineId: L.provision, month: DEC, amount: 0 }),
    ]);
    expect(res.previous).toEqual([
      { lineId: L.provision, month: DEC, amount: null },
    ]);
    const after = await getMonthSummary(t.db, DEC, today);
    expect(after.figures.leftToSpend).toBe(before.figures.leftToSpend + 2917);
  });

  it("a short month takes from a spending line with room: the forecast rises by it", async () => {
    const before = await getMonthSummary(t.db, DEC, today);
    const res = await move(L.cadeaux, null, 5215);
    expect(res.overrides).toEqual([
      expect.objectContaining({ lineId: L.cadeaux, month: DEC, amount: 6785 }),
    ]);
    const after = await getMonthSummary(t.db, DEC, today);
    expect(after.figures).toMatchObject({
      leftToSpend: before.figures.leftToSpend,
      forecast: before.figures.forecast + 5215,
    });
  });

  it("above the source's room: 400, nothing written", async () => {
    // Coiffeur has 25 € of room.
    const error = await rejection(move(L.coiffeur, L.sorties, 2501));
    expect(error.status).toBe(400);
    expect(error.message).toBe(ERROR_MESSAGES.invalid);
    expect(await stored()).toEqual([]);
    await move(L.coiffeur, L.sorties, 2500);
  });

  it("a bill as source or target, or a line to itself: 400", async () => {
    for (const [from, to] of [
      [L.electricite, L.sorties],
      [L.sorties, L.sorties],
      [L.coiffeur, L.electricite],
    ] as const) {
      const error = await rejection(move(from, to, 500));
      expect(error.status, `${from} → ${to}`).toBe(400);
    }
    expect(await stored()).toEqual([]);
  });

  it("an unknown line: 404", async () => {
    const error = await rejection(move(L.coiffeur, newId(), 500));
    expect(error.status).toBe(404);
  });

  it("a closed month refuses: 409 with the month's name", async () => {
    const error = await rejection(move(L.coiffeur, L.sorties, 500, NOV));
    expect(error.status).toBe(409);
    expect(error.message).toBe(monthClosedMessage(NOV));
  });

  it("a future month can move (a plan edit)", async () => {
    const res = await move(L.coiffeur, L.sorties, 500, "2027-01" as MonthKey);
    expect(res.overrides.map((o) => o.month)).toEqual(["2027-01", "2027-01"]);
  });

  it("before setup's start day: 409 setupNotStarted", async () => {
    await t.db.delete(schema.monthStartRules);
    const error = await rejection(move(L.coiffeur, L.sorties, 500));
    expect(error.status).toBe(409);
    expect(error.message).toBe(CONFLICT_MESSAGES.setupNotStarted);
  });
});
