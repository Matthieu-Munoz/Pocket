import { expect, it } from "vitest";
import type { IsoDate } from "../../domain/primitives";
import { pathScale } from "../objects/account-objects";
import { readingAt } from "./reader";

const before = { day: "2026-12-09" as IsoDate, balance: 300 };
const today = { day: "2026-12-10" as IsoDate, balance: 200 };
const planned = { ...today, balance: 100 };
const end = { day: "2026-12-11" as IsoDate, balance: 0 };
const size = { width: 200, height: 120 };

it("selects the nearest day first, then the nearer height of today’s two points", () => {
  const { points } = pathScale([before, today, planned, end], size);
  expect(readingAt(points, 85, 40)).toBe(1);
  expect(readingAt(points, 90, 80)).toBe(2);
  expect(readingAt(points, 150.1, 40)).toBe(3);
  expect(readingAt(points, -2, 80)).toBe(0);
  expect(readingAt(points, 245, 0)).toBe(3);
  expect(readingAt([], 0, 0)).toBeNull();
});

it("divides coincident readings in two even when today is at a clipped edge", () => {
  const both = pathScale([before, today, today, end], size).points;
  expect(readingAt(both, 99, 10)).toBe(1);
  expect(readingAt(both, 101, 10)).toBe(2);
  const first = pathScale([today, today, end], size).points;
  expect(readingAt(first, 49, 10)).toBe(0);
  expect(readingAt(first, 51, 10)).toBe(1);
  const last = pathScale([before, today, today], size).points;
  expect(readingAt(last, 149, 10)).toBe(1);
  expect(readingAt(last, 151, 10)).toBe(2);
  const alone = pathScale([today, today], size).points;
  expect(readingAt(alone, 1, 10)).toBe(0);
  expect(readingAt(alone, 199, 10)).toBe(1);
});
