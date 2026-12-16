// Ported from the service's months.test.ts (listMonths, getMonthSummary,
// listMonthOverrides) over the local state. loadMonthInput's cases are in
// month-input.test.ts.
import { describe, expect, it } from "vitest";
import { monthSummarySchema, monthsListResponseSchema } from "../api/months";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { dueItems, lineProgress } from "../engine/month";
import { planFor, planSummary } from "../engine/schedule";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { monthInputFor } from "./month-input";
import { listMonthOverridesOf, listMonthsOf, monthSummaryOf } from "./services";
import { TestStore, txRow } from "./testing";

const L = X.lines;
const DEC = "2026-12" as MonthKey;
const today = "2026-12-10" as IsoDate;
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
const summaryOf = (s: TestStore, month: MonthKey) => {
  const summary = monthSummaryOf(s.state, month, today);
  if (!summary) throw new Error(month);
  return summary;
};

describe("listMonths", () => {
  it("from the first budget month to 12 after the current one, with status and late change", () => {
    const list = listMonthsOf(new TestStore(W, today).state, today);
    if (!list) throw new Error("none");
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
    expect(list.months.filter((m) => m.current)).toHaveLength(1);
  });

  it("a reopened month is open again", () => {
    const s = new TestStore(W, today);
    const nov = s.all("monthClose").find((c) => c.month === "2026-11");
    if (!nov) throw new Error("no novembre");
    s.put("monthClose", { ...nov, reopenedAt: "2026-12-09T10:00:00.000Z" });
    expect(
      listMonthsOf(s.state, today)?.months.find((m) => m.month === "2026-11")
        ?.status,
    ).toBe("open");
  });

  it("before setup's start day: none", () => {
    expect(listMonthsOf(new TestStore(null, today).state, today)).toBeNull();
  });
});

describe("getMonthSummary", () => {
  it("the Home bundle on 10 December: golden figures, lines in plan order, due by date, hors plan", () => {
    const summary = summaryOf(new TestStore(W, today), DEC);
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
    const fixture = buildMonthInput(W, DEC);
    expect(summary.lines).toEqual(lineProgress(fixture, today));
    expect(summary.lines.find((l) => l.lineId === L.courses)).toMatchObject({
      planned: 15500,
      spent: 6430,
      week: { start: "2026-12-07", end: "2026-12-13", planned: 3500 },
    });
    expect(summary.due).toEqual(dueItems(fixture, today));
    expect(summary.due.find((d) => d.lineId === L.electricite)).toMatchObject({
      status: "due",
      planned: 6800,
      automatic: false,
    });
    expect(summary.unplanned).toEqual({ amount: 4250, count: 3 });
  });

  it("plannedMargin is the plan's margin for the month", () => {
    const summary = summaryOf(new TestStore(W, today), "2027-01" as MonthKey);
    expect(summary.current).toBe(false);
    expect(summary.plannedMargin).toBe(
      summary.figures.expectedIncome -
        summary.figures.committed -
        summary.lines.reduce((s, l) => s + l.planned, 0),
    );
  });

  it("with Courses on Wednesdays: plans 14000 (planned expenses 201265, margin 56735, leftToSpend 78565, forecast 78565 − 26280 = 52285)", () => {
    const s = new TestStore(W, today);
    s.ok({ type: "line.patch", id: L.courses, body: { weekDay: 3 } });
    const summary = summaryOf(s, DEC);
    expect(summary.lines.find((l) => l.lineId === L.courses)?.planned).toBe(
      14000,
    );
    expect(summary.figures).toEqual({
      ...golden,
      forecast: 52285,
      perDay: 2010, // 52285 ÷ 26
      leftThisWeek: 8043, // × 4
    });
    expect(summary.plannedMargin).toBe(56735);
    const plan = planSummary(planFor(DEC, monthInputFor(s.state, DEC)));
    expect(plan).toMatchObject({ expenses: 201265, margin: 56735 });
    // Janvier has five Wednesdays.
    expect(
      summaryOf(s, "2027-01" as MonthKey).lines.find(
        (l) => l.lineId === L.courses,
      )?.planned,
    ).toBe(17500);
  });

  it("a closed month carries its close and late change", () => {
    const summary = summaryOf(new TestStore(W, today), "2026-11" as MonthKey);
    expect(summary.status).toBe("closed");
    expect(summary.close?.id).toBe(X.closes.novembre);
    expect(summary.lateChange).toBe(-1200);
  });

  it("a refund lowers hors plan", () => {
    const s = new TestStore(W, today);
    s.put(
      "transaction",
      txRow({
        id: "0193a5b2-7c00-7000-8000-0000000b0001" as never,
        type: "refund",
        amount: 250,
        date: today,
        accountId: X.accounts.compteCourant,
        description: "Retour",
      }),
    );
    expect(summaryOf(s, DEC).unplanned).toEqual({ amount: 4000, count: 3 });
  });

  it("a month before the first budget month, or before setup: none", () => {
    expect(
      monthSummaryOf(
        new TestStore(W, today).state,
        "2026-06" as MonthKey,
        today,
      ),
    ).toBeNull();
    expect(
      monthSummaryOf(new TestStore(null, today).state, DEC, today),
    ).toBeNull();
  });
});

describe("listMonthOverrides", () => {
  it("the owner's overrides for one month only", () => {
    const s = new TestStore(W, today);
    s.ok({
      type: "lineOverride.put",
      lineId: L.sorties,
      month: DEC,
      body: { amount: 9000 },
    });
    s.ok({
      type: "lineOverride.put",
      lineId: L.sorties,
      month: "2027-01" as MonthKey,
      body: { amount: 7000 },
    });
    const dec = listMonthOverridesOf(s.state, DEC);
    expect(dec).toContainEqual({ lineId: L.sorties, month: DEC, amount: 9000 });
    expect(dec.every((o) => o.month === DEC)).toBe(true);
  });
});
