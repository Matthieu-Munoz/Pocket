import { expect, it } from "vitest";
import { dragCloses } from "./use-drag-down";

it("a sheet let go a quarter down, or thrown, closes; otherwise it goes back up", () => {
  expect(dragCloses(60, 400, 0)).toBe(false);
  expect(dragCloses(101, 400, 0)).toBe(true);
  expect(dragCloses(30, 400, 0.8)).toBe(true);
  // Upwards is no way out, however fast.
  expect(dragCloses(-30, 400, 2)).toBe(false);
});
