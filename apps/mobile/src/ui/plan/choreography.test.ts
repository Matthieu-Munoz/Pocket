import type { MonthKey } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  arrivalDelay,
  firstArrival,
  monthDirection,
  SKELETON_AFTER_MS,
} from "./choreography";

const m = (s: string) => s as MonthKey;

describe("arrivalDelay (06 § Screen arrival)", () => {
  it("puts rows 20 ms apart, the ninth and later with the eighth", () => {
    expect([0, 1, 2, 7, 8, 30].map(arrivalDelay)).toEqual([
      0, 20, 40, 140, 140, 140,
    ]);
  });
});

describe("firstArrival (ahead.md § Motion: a view switch slides, alone)", () => {
  it("plays the first arrival on a plain mount, not after a Lignes ↔ À venir switch", () => {
    expect(firstArrival(0)).toBe(true);
    expect(firstArrival(-1)).toBe(false);
    expect(firstArrival(1)).toBe(false);
  });
});

describe("monthDirection (shared axis X, in the direction of time)", () => {
  it("is +1 forward, −1 back, 0 for the same month", () => {
    expect(monthDirection(m("2026-12"), m("2027-01"))).toBe(1);
    expect(monthDirection(m("2027-03"), m("2026-12"))).toBe(-1);
    expect(monthDirection(m("2026-12"), m("2026-12"))).toBe(0);
  });
});

describe("SKELETON_AFTER_MS (patterns § Loading)", () => {
  it("shows nothing for the first 300 ms", () => {
    expect(SKELETON_AFTER_MS).toBe(300);
  });
});
