import { expect, it } from "vitest";
import { REFUSED_WAITS_MS, refusedWaits } from "./refused-waits";

it("asks at once, then waits longer each time, and starts over once a sync got through", () => {
  const waits = refusedWaits();
  const tries = Array.from({ length: 7 }, () => waits.next());
  expect(tries).toEqual([...REFUSED_WAITS_MS, 300_000, 300_000]);
  expect(tries[0]).toBe(0);
  waits.reset();
  expect(waits.next()).toBe(0);
});
