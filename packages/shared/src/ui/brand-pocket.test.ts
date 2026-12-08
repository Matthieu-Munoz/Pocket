import { describe, expect, it } from "vitest";
import { POCKET_SHAPE } from "../brand";
import { brandPocket } from "./brand-pocket";
import { pocketPath } from "./index";

describe("brandPocket", () => {
  it("is the brand pocket of the mark: topRadius 14.142 and depth 50 on a 100 box", () => {
    const shape = brandPocket(100);
    expect(shape.topRadius).toBeCloseTo(14.142, 3);
    expect(shape.depth).toBe(50);
    expect(pocketPath({ width: 100, height: 100, ...shape })).toBe(
      POCKET_SHAPE.d,
    );
  });

  it("scales with the side (the 96px empty-state pocket)", () => {
    const shape = brandPocket(96);
    expect(shape.topRadius).toBeCloseTo(13.576, 3);
    expect(shape.depth).toBe(48);
  });
});
