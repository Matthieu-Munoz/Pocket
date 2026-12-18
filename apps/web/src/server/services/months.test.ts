// Months, the month input and the Home bundle (phase 3 plan, Task A1): the
// server builds the engine's MonthInput from the database and answers Home's
// figures; the stored example world gives the golden figures of 10 December.
import { schema, sql } from "@pocket/db";
import { createTestDb, type TestDb } from "@pocket/db/testing";
import {
  budgetMonthOf,
  buildMonthInput,
  CONFLICT_MESSAGES,
  dueItems,
  ERROR_MESSAGES,
  type IsoDate,
  leftToSpend,
  lineProgress,
  type MonthInput,
  type MonthKey,
  monthSummarySchema,
  monthsListResponseSchema,
  newId,
  planFor,
  planSummary,
  type Transaction,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ServiceError } from "@/server/api";
import { insertBaselineWorld } from "./baseline.fixture";
import { patchLine } from "./lines";
import { getMonthSummary, listMonths, loadMonthInput } from "./months";
import { deleteTransaction, upsertTransaction } from "./transactions";

const A = exampleIds.accounts;
const L = exampleIds.lines;
const T = exampleIds.transactions;
const today = "2026-12-10" as IsoDate;
const DEC = "2026-12" as MonthKey;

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

const byId = <T extends { id: string }>(rows: T[]) =>
  [...rows].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/** The rows that count for the input's month, as the engine decides it. */
const ofMonth = (input: MonthInput): Transaction[] =>
  input.transactions.filter(
    (tx) =>
      (tx.countsFor ?? budgetMonthOf(tx.date, input.rules)) === input.month,
  );

const golden = {
  expectedIncome: 258000,
  carriedIn: 1800,
  committed: 151765,
  spent: 29470,
  beforePocketSpent: 0,
  leftToSpend: 78565,
  forecast: 50785, // 78565 − 27780 still planned
  perDay: 1953,
  leftThisWeek: 7813,
  daysLeft: 26,
  daysLeftInWeek: 4,
};

async function rejection(promise: Promise<unknown>): Promise<ServiceError> {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ServiceError);
  return error as ServiceError;
}

describe("loadMonthInput", () => {
  it("equals the fixture's month input field by field", async () => {
    const input = await loadMonthInput(t.db, DEC, today);
    const fixture = buildMonthInput(exampleWorld, DEC);

    expect(input.month).toBe(DEC);
    expect(input.range).toEqual(fixture.range);
    expect(input.rules).toEqual(fixture.rules);
    for (const key of [
      "groups",
      "lines",
      "overrides",
      "carried",
      "pendingTransfers",
      "pots",
      "accounts",
      "closes",
    ] as const) {
      // A line's own icon lives in the local store only (no `lines.icon` column).
      const rows = (x: MonthInput) =>
        byId<{ id: string; icon?: unknown }>(x[key]).map(
          ({ icon: _icon, ...rest }) =>
            key === "lines" ? rest : { ...rest, icon: _icon },
        );
      expect(rows(input), key).toEqual(rows(fixture));
    }
    // The month's rows: the same ids and amounts.
    const pick = (rows: Transaction[]) =>
      byId(rows).map(({ id, amount, type, lineId, deletedAt }) => ({
        id,
        amount,
        type,
        lineId,
        deletedAt,
      }));
    expect(pick(ofMonth(input))).toEqual(pick(ofMonth(fixture)));
    // So the engine answers the same figures from both.
    expect(leftToSpend(input, today)).toEqual(leftToSpend(fixture, today));
    expect(lineProgress(input, today)).toEqual(lineProgress(fixture, today));
    expect(dueItems(input, today)).toEqual(dueItems(fixture, today));
  });

  it("holds the month's soft-deleted rows, so a deleted automatic entry stays known", async () => {
    await deleteTransaction(t.db, T.loyer);
    const input = await loadMonthInput(t.db, DEC, today);
    const loyer = input.transactions.find((tx) => tx.id === T.loyer);
    expect(loyer?.deletedAt).not.toBeNull();
  });

  it("holds the real override rows, with their updatedAt", async () => {
    const updatedAt = "2026-12-09T10:00:00.000Z";
    await t.db.insert(schema.lineOverrides).values({
      lineId: L.courses,
      month: DEC,
      amount: 2000,
      createdAt: updatedAt,
      updatedAt,
    });
    const input = await loadMonthInput(t.db, DEC, today);
    expect(input.overrides).toEqual([
      expect.objectContaining({
        lineId: L.courses,
        month: DEC,
        amount: 2000,
        updatedAt,
      }),
    ]);
    // The extra shows on the week it was moved in.
    const courses = lineProgress(input, today).find(
      (p) => p.lineId === L.courses,
    );
    expect(courses?.planned).toBe(17500);
    expect(courses?.week?.planned).toBe(5500);
  });

  it("holds this week's rows from the month before (Review Focus 1)", async () => {
    // Week Monday 2027-01-04 → Sunday 2027-01-10: the 4th is décembre's last day.
    const monday = newId();
    await upsertTransaction(
      t.db,
      monday,
      {
        type: "expense",
        amount: 1000,
        date: "2027-01-04" as IsoDate,
        accountId: A.compteCourant,
        lineId: L.courses,
        countsFor: null,
        potId: null,
        toAccountId: null,
        toPotId: null,
        description: null,
        name: null,
        emoji: null,
        paidFromPotId: null,
        tags: [],
      },
      { today: "2027-01-05" as IsoDate },
    );
    const janvier = await loadMonthInput(
      t.db,
      "2027-01" as MonthKey,
      "2027-01-05" as IsoDate,
    );
    expect(janvier.transactions.map((tx) => tx.id)).toContain(monday);
    const courses = lineProgress(janvier, "2027-01-05" as IsoDate).find(
      (p) => p.lineId === L.courses,
    );
    expect(courses?.week).toMatchObject({ start: "2027-01-04", spent: 1000 });
    expect(courses?.spent).toBe(0);
    // Décembre's month figures count it.
    const decembre = await loadMonthInput(t.db, DEC, "2027-01-05" as IsoDate);
    const decCourses = lineProgress(decembre, "2027-01-05" as IsoDate).find(
      (p) => p.lineId === L.courses,
    );
    expect(decCourses?.spent).toBe(6430 + 1000);
  });

  it("before setup's start day: 409 setupNotStarted", async () => {
    await t.db.delete(schema.monthStartRules);
    const error = await rejection(loadMonthInput(t.db, DEC, today));
    expect(error.status).toBe(409);
    expect(error.message).toBe(CONFLICT_MESSAGES.setupNotStarted);
  });
});

describe("listMonths", () => {
  it("from the first budget month to 12 after the current one, with status and late change", async () => {
    const list = await listMonths(t.db, today);
    expect(monthsListResponseSchema.parse(list)).toEqual(list);
    const keys = list.months.map((m) => m.month);
    expect(keys[0]).toBe("2026-07");
    expect(keys.at(-1)).toBe("2027-12");
    expect(keys).toHaveLength(18);

    const info = (m: string) => list.months.find((x) => x.month === m);
    for (const m of ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]) {
      expect(info(m)?.status, m).toBe("closed");
    }
    expect(info("2026-12")).toEqual({
      month: "2026-12",
      range: { start: "2026-12-05", end: "2027-01-04", days: 31 },
      status: "open",
      current: true,
      lateChange: null,
    });
    expect(info("2026-11")?.lateChange).toBe(-1200);
    expect(info("2026-11")?.current).toBe(false);
    expect(list.months.filter((m) => m.current)).toHaveLength(1);
    expect(info("2027-03")?.status).toBe("open");
  });

  it("a reopened month is open again", async () => {
    await t.db
      .update(schema.monthCloses)
      .set({ reopenedAt: "2026-12-09T10:00:00.000Z" })
      .where(sql`${schema.monthCloses.month} = '2026-11'`);
    const list = await listMonths(t.db, today);
    expect(list.months.find((m) => m.month === "2026-11")?.status).toBe("open");
  });

  it("before setup's start day: 409 setupNotStarted", async () => {
    await t.db.delete(schema.monthStartRules);
    const error = await rejection(listMonths(t.db, today));
    expect(error.status).toBe(409);
    expect(error.message).toBe(CONFLICT_MESSAGES.setupNotStarted);
  });
});

describe("getMonthSummary", () => {
  it("the Home bundle on 10 December: golden figures, lines in plan order, due by date, hors plan", async () => {
    const summary = await getMonthSummary(t.db, DEC, today);
    expect(monthSummarySchema.parse(summary)).toEqual(summary);
    expect(summary).toMatchObject({
      month: DEC,
      range: { start: "2026-12-05", end: "2027-01-04", days: 31 },
      status: "open",
      current: true,
      today,
      close: null,
      lateChange: null,
    });
    expect(summary.figures).toEqual(golden);

    const fixture = buildMonthInput(exampleWorld, DEC);
    expect(summary.lines).toEqual(lineProgress(fixture, today));
    const order = summary.lines.map((l) => l.lineId);
    expect(order.indexOf(L.courses)).toBeLessThan(order.indexOf(L.carburant));
    expect(order.indexOf(L.carburant)).toBeLessThan(order.indexOf(L.sorties));
    expect(summary.lines.find((l) => l.lineId === L.courses)).toMatchObject({
      planned: 15500,
      spent: 6430,
      week: { start: "2026-12-07", end: "2026-12-13", planned: 3500 },
    });

    expect(summary.due).toEqual(dueItems(fixture, today));
    const dates = summary.due.map((d) => d.dueDate);
    expect(dates).toEqual([...dates].sort());
    expect(summary.due.find((d) => d.lineId === L.electricite)).toMatchObject({
      status: "due",
      planned: 6800,
      automatic: false,
    });

    expect(summary.unplanned).toEqual({ amount: 4250, count: 3 });
  });

  it("plannedMargin is the plan's margin for the month", async () => {
    const summary = await getMonthSummary(t.db, "2027-01" as MonthKey, today);
    expect(summary.current).toBe(false);
    expect(summary.status).toBe("open");
    expect(typeof summary.plannedMargin).toBe("number");
    // Income 2 580 € planned, every expense line planned: the margin is income − expenses.
    expect(summary.plannedMargin).toBe(
      summary.figures.expectedIncome -
        summary.figures.committed -
        summary.lines.reduce((s, l) => s + l.planned, 0),
    );
  });

  // Owner round, Task A1, turned on between the waves (weeklyBase merged).
  it("summary 2026-12 with Courses on Wednesdays plans 14000 (planned expenses 201265, margin 56735, leftToSpend 78565, forecast 78565 − 26280 = 52285)", async () => {
    await patchLine(t.db, L.courses, { weekDay: 3 });
    const summary = await getMonthSummary(t.db, DEC, today);
    expect(summary.lines.find((l) => l.lineId === L.courses)?.planned).toBe(
      14000,
    );
    // Courses plans 15 € less: only the forecast and its pace follow.
    expect(summary.figures).toEqual({
      ...golden,
      forecast: 52285,
      perDay: 2010, // 52285 ÷ 26
      leftThisWeek: 8043, // × 4
    });
    expect(summary.plannedMargin).toBe(56735);
    const plan = planSummary(
      planFor(DEC, await loadMonthInput(t.db, DEC, today)),
    );
    expect(plan.expenses).toBe(201265);
    expect(plan.margin).toBe(56735);
    // Janvier has five Wednesdays.
    const jan = await getMonthSummary(t.db, "2027-01" as MonthKey, today);
    expect(jan.lines.find((l) => l.lineId === L.courses)?.planned).toBe(17500);
  });

  it("a closed month carries its close and late change", async () => {
    const summary = await getMonthSummary(t.db, "2026-11" as MonthKey, today);
    expect(summary.status).toBe("closed");
    expect(summary.close?.id).toBe(exampleIds.closes.novembre);
    expect(summary.lateChange).toBe(-1200);
  });

  it("a refund lowers hors plan; a pot-paid expense isn't in it", async () => {
    await upsertTransaction(
      t.db,
      newId(),
      {
        type: "refund",
        amount: 250,
        date: today,
        accountId: A.compteCourant,
        lineId: null,
        countsFor: null,
        potId: null,
        toAccountId: null,
        toPotId: null,
        description: "Retour",
        name: null,
        emoji: null,
        paidFromPotId: null,
        tags: [],
      },
      { today },
    );
    const summary = await getMonthSummary(t.db, DEC, today);
    expect(summary.unplanned).toEqual({ amount: 4000, count: 3 });
  });

  it("a month before the first budget month: 404", async () => {
    const error = await rejection(
      getMonthSummary(t.db, "2026-06" as MonthKey, today),
    );
    expect(error.status).toBe(404);
    expect(error.message).toBe(ERROR_MESSAGES.not_found);
  });

  it("before setup's start day: 409 setupNotStarted", async () => {
    await t.db.delete(schema.monthStartRules);
    const error = await rejection(getMonthSummary(t.db, DEC, today));
    expect(error.status).toBe(409);
    expect(error.message).toBe(CONFLICT_MESSAGES.setupNotStarted);
  });
});
