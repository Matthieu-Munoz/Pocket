import { expect, it } from "vitest";
import type { Id } from "../../domain/primitives";
import { orderWrites, stepOrders } from "./order";

const [a, b, c, d] = ["a", "b", "c", "d"] as Id[] as [Id, Id, Id, Id];

it("offers no step past either end", () => {
  expect(stepOrders([a, b, c], a)).toEqual({ up: null, down: [b, a, c] });
  expect(stepOrders([a, b, c], c)).toEqual({ up: [a, c, b], down: null });
  expect(stepOrders([a], a)).toEqual({ up: null, down: null });
  expect(stepOrders([a], b)).toEqual({ up: null, down: null });
});

it("shares the same places again and never moves another section's row", () => {
  const rows = [
    { id: a, sortOrder: 0 },
    { id: d, sortOrder: 1 },
    { id: b, sortOrder: 4 },
    { id: c, sortOrder: 9 },
  ];
  expect(orderWrites(rows, [b, a, c])).toEqual([
    { id: b, sortOrder: 0 },
    { id: a, sortOrder: 4 },
  ]);
});

it("numbers every row again when two share a place", () => {
  const rows = [a, d, b].map((id) => ({ id, sortOrder: 3 }));
  expect(orderWrites(rows, [b, a])).toEqual([
    { id: b, sortOrder: 0 },
    { id: d, sortOrder: 1 },
    { id: a, sortOrder: 2 },
  ]);
});
