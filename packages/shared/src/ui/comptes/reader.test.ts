import { expect, it } from "vitest";
import type { IsoDate } from "../../domain/primitives";
import { pathScale } from "../objects/account-objects";
import {
  beginReading,
  endReading,
  moveReading,
  readDirection,
  readingAt,
} from "./reader";

const before = { day: "2026-12-09" as IsoDate, balance: 300 };
const today = { day: "2026-12-10" as IsoDate, balance: 200 };
const planned = { ...today, balance: 100 };
const end = { day: "2026-12-11" as IsoDate, balance: 0 };
const size = { width: 200, height: 120, sameDay: "align" } as const;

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

it("keeps Home’s range by default and can include zero without drawing a rule above it", () => {
  const examples = [before, today, planned];
  expect(pathScale(examples, size).points.at(-1)?.y).toBe(120);
  const expanded = pathScale(examples, { ...size, includeZero: true });
  expect(expanded.points.map((p) => p.y)).toEqual([0, 40, 80]);
  expect(expanded.zero).toBeNull();
  const negative = pathScale([before, { ...today, balance: -100 }], {
    ...size,
    includeZero: true,
  });
  expect(negative.zero).toBe(90);
  expect(negative.points.at(-1)?.y).toBe(120);
});
it("keeps the first movement ending six units from contact and lets a vertical tie scroll", () => {
  expect(readDirection(5, 5)).toBe("waiting");
  expect(readDirection(-6, -1)).toBe("read");
  expect(readDirection(6, 6)).toBe("scroll");
  expect(readDirection(-2, 6)).toBe("scroll");
});
it("keeps a tap and dismisses a second one on that reading, but releases every drag", () => {
  const points = pathScale([before, today, planned, end], size).points;
  const start = beginReading(100, 30, null);
  expect(endReading(start, points, 100, 30)).toBe(1);
  const pinned = beginReading(100, 30, 1);
  expect(endReading(pinned, points, 100, 30)).toBeNull();
  expect(endReading(beginReading(100, 80, 1), points, 100, 80)).toBe(2);
  const drag = moveReading(pinned, points, 106, 82);
  expect(drag.direction).toBe("scroll");
  expect(moveReading(drag, points, 200, 30).direction).toBe("scroll");
  expect(endReading(drag, points, 200, 30)).toBeNull();
  const horizontal = moveReading(start, points, 106, 30);
  expect(horizontal.direction).toBe("read");
  const returned = moveReading(horizontal, points, 100, 80);
  expect(returned.index).toBe(2);
  expect(endReading(returned, points, 100, 80)).toBeNull();
  expect(endReading(start, points, 110, 30)).toBeNull();
});
