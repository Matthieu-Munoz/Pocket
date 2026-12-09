// The civil dates the engine is fed come from `todayIn(POCKET_TIME_ZONE, now)`.
// These pin its edges: the two DST changes and New Year in Europe/Paris.
import { describe, expect, it } from "vitest";
import { POCKET_TIME_ZONE, todayIn } from "../domain/primitives";
import { budgetMonthOf, type MonthStartRule } from "./calendar";

const at = (iso: string) => todayIn(POCKET_TIME_ZONE, new Date(iso));

describe("todayIn: Europe/Paris edges", () => {
  it("is Europe/Paris", () => {
    expect(POCKET_TIME_ZONE).toBe("Europe/Paris");
  });

  it("spring forward, 29 March 2026 (UTC+1 → UTC+2 at 01:00 UTC)", () => {
    // 01:59 CET, then the clock jumps from 02:00 to 03:00 CEST: still the 29th.
    expect(at("2026-03-29T00:59:00Z")).toBe("2026-03-29");
    expect(at("2026-03-29T01:00:00Z")).toBe("2026-03-29");
    // Midnight before the change is 23:00 UTC; after it, 22:00 UTC.
    expect(at("2026-03-28T22:59:59Z")).toBe("2026-03-28");
    expect(at("2026-03-28T23:00:00Z")).toBe("2026-03-29");
    expect(at("2026-03-29T21:59:59Z")).toBe("2026-03-29");
    expect(at("2026-03-29T22:00:00Z")).toBe("2026-03-30");
  });

  it("fall back, 25 October 2026 (UTC+2 → UTC+1 at 01:00 UTC)", () => {
    // 02:59 CEST, then 02:00 CET again: still the 25th either side.
    expect(at("2026-10-25T00:59:00Z")).toBe("2026-10-25");
    expect(at("2026-10-25T01:00:00Z")).toBe("2026-10-25");
    // Midnight before the change is 22:00 UTC; after it, 23:00 UTC.
    expect(at("2026-10-24T21:59:59Z")).toBe("2026-10-24");
    expect(at("2026-10-24T22:00:00Z")).toBe("2026-10-25");
    expect(at("2026-10-25T22:59:59Z")).toBe("2026-10-25");
    expect(at("2026-10-25T23:00:00Z")).toBe("2026-10-26");
  });

  it("New Year: 31 December 2026 23:30 UTC is already 1 January 2027 in Paris", () => {
    expect(at("2026-12-31T22:59:59Z")).toBe("2026-12-31");
    expect(at("2026-12-31T23:00:00Z")).toBe("2027-01-01");
    expect(at("2026-12-31T23:30:00Z")).toBe("2027-01-01");
    // With calendar months, the budget month turns with the Paris date.
    const firstOfMonth: MonthStartRule[] = [
      { fromMonth: "2026-01" as MonthStartRule["fromMonth"], startDay: 1 },
    ];
    expect(budgetMonthOf(at("2026-12-31T22:59:59Z"), firstOfMonth)).toBe(
      "2026-12",
    );
    expect(budgetMonthOf(at("2026-12-31T23:30:00Z"), firstOfMonth)).toBe(
      "2027-01",
    );
  });
});
