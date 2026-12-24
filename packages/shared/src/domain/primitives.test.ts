import { describe, expect, it } from "vitest";
import {
  addDays,
  diffDays,
  type IsoDate,
  isoDateSchema,
  isoWeekday,
  lastDayOfMonth,
  type MonthKey,
  monthKeySchema,
  monthNumber,
  monthOf,
  newId,
  ruleMonthSchema,
  todayIn,
} from "./primitives";

const d = (s: string) => s as IsoDate;

describe("primitives", () => {
  it("validates civil dates", () => {
    expect(isoDateSchema.safeParse("2026-12-10").success).toBe(true);
    expect(isoDateSchema.safeParse("2027-02-29").success).toBe(false);
    expect(isoDateSchema.safeParse("2028-02-29").success).toBe(true);
    expect(isoDateSchema.safeParse("2026-12-1").success).toBe(false);
    expect(isoDateSchema.safeParse("2026-13-01").success).toBe(false);
  });

  it("validates month keys", () => {
    expect(monthKeySchema.safeParse("2026-12").success).toBe(true);
    expect(monthKeySchema.safeParse("2026-00").success).toBe(false);
    expect(monthKeySchema.safeParse("2026-12-01").success).toBe(false);
  });

  it("takes dates and months up to 2199, a year typed on two digits as it was typed", () => {
    for (const year of ["0001", "0026", "1970", "2026", "2199"]) {
      expect(isoDateSchema.safeParse(`${year}-06-15`).success).toBe(true);
      expect(monthKeySchema.safeParse(`${year}-06`).success).toBe(true);
    }
    for (const year of ["0000", "2200", "9999"]) {
      expect(isoDateSchema.safeParse(`${year}-06-15`).success).toBe(false);
      expect(monthKeySchema.safeParse(`${year}-06`).success).toBe(false);
    }
    // A start-day rule's month is never typed, and walks start from it.
    expect(ruleMonthSchema.safeParse("1970-01").success).toBe(true);
    expect(ruleMonthSchema.safeParse("0026-01").success).toBe(false);
    expect(monthNumber("2027-01" as MonthKey)).toBe(
      monthNumber("2026-12" as MonthKey) + 1,
    );
  });

  it("does date arithmetic across months and years", () => {
    expect(addDays(d("2026-12-31"), 1)).toBe("2027-01-01");
    expect(addDays(d("2027-03-01"), -1)).toBe("2027-02-28");
    expect(diffDays(d("2026-12-05"), d("2027-01-05"))).toBe(31);
    expect(isoWeekday(d("2026-12-10"))).toBe(4); // Thursday
    expect(isoWeekday(d("2026-12-13"))).toBe(7); // Sunday
    expect(lastDayOfMonth(2027, 2)).toBe(28);
    expect(lastDayOfMonth(2028, 2)).toBe(29);
    expect(monthOf(d("2026-12-10"))).toBe("2026-12");
  });

  it("generates UUID v7 ids that sort in creation order", () => {
    const a = newId();
    const b = newId();
    expect(a).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(a < b).toBe(true);
  });

  it("evaluates today in Paris", () => {
    expect(todayIn("Europe/Paris", new Date("2026-12-09T23:30:00Z"))).toBe(
      "2026-12-10",
    );
    expect(todayIn("Europe/Paris", new Date("2026-12-09T22:59:00Z"))).toBe(
      "2026-12-09",
    );
  });
});
