import { describe, expect, it } from "vitest";
import type { IsoDate, MonthKey } from "../domain/primitives";
import {
  addMonths,
  type BudgetMonthRange,
  budgetMonthOf,
  budgetMonthRange,
  changeStartDay,
  daysLeft,
  type MonthStartRule,
  monthsBetween,
  occurrencesOfWeekday,
  weekOf,
} from "./calendar";

const d = (s: string) => s as IsoDate;
const m = (s: string) => s as MonthKey;
const rule = (fromMonth: string, startDay: number): MonthStartRule => ({
  fromMonth: m(fromMonth),
  startDay,
});

const R5 = [rule("2025-01", 5)];

describe("budget months", () => {
  it("runs from the start day to the day before the next start", () => {
    expect(budgetMonthRange(m("2026-12"), R5)).toEqual({
      start: "2026-12-05",
      end: "2027-01-04",
      days: 31,
    });
  });

  it("finds the budget month a date belongs to", () => {
    expect(budgetMonthOf(d("2026-12-04"), R5)).toBe("2026-11");
    expect(budgetMonthOf(d("2026-12-05"), R5)).toBe("2026-12");
    expect(budgetMonthOf(d("2027-01-04"), R5)).toBe("2026-12");
    expect(budgetMonthOf(d("2027-01-05"), R5)).toBe("2027-01");
  });

  it("counts days left with today included", () => {
    const dec = budgetMonthRange(m("2026-12"), R5);
    expect(daysLeft(dec, d("2026-12-10"))).toBe(26);
    expect(daysLeft(dec, d("2027-01-04"))).toBe(1);
  });

  it("starts a month on its last day when the start day doesn't exist (29–31 rule)", () => {
    const R31 = [rule("2025-01", 31)];
    expect(budgetMonthRange(m("2027-02"), R31).start).toBe("2027-02-28");
    expect(budgetMonthRange(m("2027-01"), R31)).toEqual({
      start: "2027-01-31",
      end: "2027-02-27",
      days: 28,
    });
    expect(budgetMonthRange(m("2028-02"), R31).start).toBe("2028-02-29"); // leap year
    expect(budgetMonthOf(d("2027-02-27"), R31)).toBe("2027-01");
    expect(budgetMonthOf(d("2027-02-28"), R31)).toBe("2027-02");
  });

  it("works with calendar months (start day 1)", () => {
    expect(budgetMonthRange(m("2027-02"), [rule("2025-01", 1)])).toEqual({
      start: "2027-02-01",
      end: "2027-02-28",
      days: 28,
    });
  });
});

describe("changing the start day", () => {
  it("5 → 1 on 10 Dec 2026: December keeps its dates, January is the transition month", () => {
    const R51 = changeStartDay(R5, d("2026-12-10"), 1);
    expect(R51).toContainEqual(rule("2027-02", 1));
    expect(budgetMonthRange(m("2026-12"), R51)).toEqual({
      start: "2026-12-05",
      end: "2027-01-04",
      days: 31,
    });
    expect(budgetMonthRange(m("2027-01"), R51)).toEqual({
      start: "2027-01-05",
      end: "2027-01-31",
      days: 27,
    });
    expect(budgetMonthRange(m("2027-02"), R51).start).toBe("2027-02-01");
  });

  it("1 → 5 makes a long transition month", () => {
    const R15 = changeStartDay([rule("2025-01", 1)], d("2026-12-10"), 5);
    expect(budgetMonthRange(m("2027-01"), R15)).toEqual({
      start: "2027-01-01",
      end: "2027-02-04",
      days: 35,
    });
  });

  it("a second change before it takes effect replaces the pending one", () => {
    const R51 = changeStartDay(R5, d("2026-12-10"), 1);
    const again = changeStartDay(R51, d("2026-12-11"), 3);
    expect(again.filter((r) => r.fromMonth === "2027-02")).toEqual([
      rule("2027-02", 3),
    ]);
    expect(again).toHaveLength(2);
  });

  it("the budget month is decided by the rules, not the calendar month", () => {
    // On 3 Jan 2027 we are still in budget month December 2026.
    const next = changeStartDay(R5, d("2027-01-03"), 1);
    expect(next).toContainEqual(rule("2027-02", 1));
  });

  it("a second change during the transition month keeps its dates (5 → 1, then 15)", () => {
    const first = changeStartDay([rule("2026-01", 5)], d("2026-01-10"), 1);
    expect(budgetMonthRange(m("2026-02"), first)).toEqual({
      start: "2026-02-05",
      end: "2026-02-28",
      days: 24,
    });
    // 10 February: février is the current (transition) month.
    const second = changeStartDay(first, d("2026-02-10"), 15);
    expect(budgetMonthRange(m("2026-02"), second)).toEqual({
      start: "2026-02-05",
      end: "2026-02-28",
      days: 24,
    });
    expect(second).toContainEqual(rule("2026-03", 1));
    expect(second).toContainEqual(rule("2026-04", 15));
    expect(budgetMonthRange(m("2026-03"), second)).toEqual({
      start: "2026-03-01",
      end: "2026-04-14",
      days: 45,
    });
  });

  it("a second change during a long transition month keeps its dates (1 → 28, then 15)", () => {
    const first = changeStartDay([rule("2026-01", 1)], d("2026-01-10"), 28);
    // 10 March is still in février (1 Feb → 27 Mar).
    expect(budgetMonthOf(d("2026-03-10"), first)).toBe("2026-02");
    const second = changeStartDay(first, d("2026-03-10"), 15);
    expect(budgetMonthRange(m("2026-02"), second)).toEqual({
      start: "2026-02-01",
      end: "2026-03-27",
      days: 55,
    });
    expect(budgetMonthOf(d("2026-03-10"), second)).toBe("2026-02");
    expect(second).toContainEqual(rule("2026-03", 28));
    expect(second).toContainEqual(rule("2026-04", 15));
  });

  it("rejects a start day outside 1–31", () => {
    expect(() => changeStartDay(R5, d("2026-12-10"), 0)).toThrow();
    expect(() => changeStartDay(R5, d("2026-12-10"), 32)).toThrow();
  });
});

describe("weeks and months", () => {
  it("weeks run Monday to Sunday", () => {
    expect(weekOf(d("2026-12-10"))).toEqual({
      start: "2026-12-07",
      end: "2026-12-13",
    });
    expect(weekOf(d("2026-12-07"))).toEqual({
      start: "2026-12-07",
      end: "2026-12-13",
    });
    expect(weekOf(d("2026-12-13"))).toEqual({
      start: "2026-12-07",
      end: "2026-12-13",
    });
    expect(weekOf(d("2027-01-01"))).toEqual({
      start: "2026-12-28",
      end: "2027-01-03",
    });
  });

  it("adds and counts months across years", () => {
    expect(addMonths(m("2026-12"), 2)).toBe("2027-02");
    expect(addMonths(m("2026-01"), -1)).toBe("2025-12");
    expect(monthsBetween(m("2026-11"), m("2027-02"))).toBe(3);
    expect(monthsBetween(m("2027-02"), m("2026-11"))).toBe(-3);
  });
});

// Owner round, Task S1.
describe("occurrencesOfWeekday", () => {
  const R = [rule("2026-01", 5)];
  const WEEK = [1, 2, 3, 4, 5, 6, 7];
  const counts = (range: { start: IsoDate; end: IsoDate }) =>
    WEEK.map((day) => occurrencesOfWeekday(range, day));

  it("décembre 2026 (5 Dec → 4 Jan): Monday … Sunday fall [5, 4, 4, 4, 4, 5, 5] times", () => {
    // Saturday 5 December (the first date) and Monday 4 January (the last) both count.
    expect(counts(budgetMonthRange(m("2026-12"), R))).toEqual([
      5, 4, 4, 4, 4, 5, 5,
    ]);
  });

  it("janvier 2027 (5 Jan → 4 Feb): Wednesday falls 5 times", () => {
    // 6, 13, 20, 27 January and 3 February; Wednesday 6 January isn't décembre's.
    expect(occurrencesOfWeekday(budgetMonthRange(m("2027-01"), R), 3)).toBe(5);
  });

  it("a Monday → Sunday range: each day once; Friday → Sunday: no Wednesday", () => {
    expect(counts({ start: d("2026-12-07"), end: d("2026-12-13") })).toEqual([
      1, 1, 1, 1, 1, 1, 1,
    ]);
    const weekend = { start: d("2026-12-11"), end: d("2026-12-13") };
    expect(occurrencesOfWeekday(weekend, 3)).toBe(0);
    expect(counts(weekend)).toEqual([0, 0, 0, 0, 1, 1, 1]);
    // A one-day range counts only its own weekday.
    expect(counts({ start: d("2026-12-09"), end: d("2026-12-09") })).toEqual([
      0, 0, 1, 0, 0, 0, 0,
    ]);
  });

  it("24 months and a start-day change's transition months: the seven counts add up to the days", () => {
    const sum = (range: BudgetMonthRange) =>
      counts(range).reduce((a, b) => a + b, 0);
    for (let i = 0; i < 24; i += 1) {
      const range = budgetMonthRange(addMonths(m("2026-01"), i), R);
      expect(sum(range)).toBe(range.days);
    }
    // 5 → 1: a 27-day transition month; 1 → 5: a 35-day one.
    const short = budgetMonthRange(
      m("2027-01"),
      changeStartDay(R5, d("2026-12-10"), 1),
    );
    expect(short.days).toBe(27);
    expect(sum(short)).toBe(27);
    const long = budgetMonthRange(
      m("2027-01"),
      changeStartDay([rule("2025-01", 1)], d("2026-12-10"), 5),
    );
    expect(long.days).toBe(35);
    expect(counts(long)).toEqual([5, 5, 5, 5, 5, 5, 5]);
    // Start day 31 in February: 31 Jan → 27 Feb, 28 real dates.
    const feb = budgetMonthRange(m("2027-01"), [rule("2025-01", 31)]);
    expect(feb.days).toBe(28);
    expect(counts(feb)).toEqual([4, 4, 4, 4, 4, 4, 4]);
    const leap = budgetMonthRange(m("2028-01"), [rule("2025-01", 31)]);
    expect(sum(leap)).toBe(leap.days);
  });
});

describe("the calendar's memo (Phase 7, F1)", () => {
  it("answers each rules array for itself: a changed start day is a new array, its own answers", () => {
    const fifth = [{ fromMonth: "2026-07" as MonthKey, startDay: 5 }];
    const day = "2027-01-03" as IsoDate;
    expect(budgetMonthOf(day, fifth)).toBe("2026-12");
    expect(budgetMonthOf(day, fifth)).toBe("2026-12");
    const first = changeStartDay(fifth, "2026-10-10" as IsoDate, 1);
    expect(first).not.toBe(fifth);
    expect(budgetMonthOf(day, first)).toBe("2027-01");
    expect(budgetMonthOf(day, fifth)).toBe("2026-12");
    // Equal rules in another array answer the same.
    expect(
      budgetMonthOf(day, [{ fromMonth: "2026-07" as MonthKey, startDay: 5 }]),
    ).toBe("2026-12");
    expect(budgetMonthRange("2027-01" as MonthKey, first)).toEqual(
      budgetMonthRange("2027-01" as MonthKey, [...first]),
    );
  });
});
