import { describe, expect, it } from "vitest";
import { glyphSize } from "./icon-size";

describe("glyphSize", () => {
  it("keeps the size at the default font scale", () => {
    expect(glyphSize(24, 1)).toBe(24);
  });

  it("undoes a large font scale, so the glyph stays inside its box", () => {
    // The Android symbol is a font glyph: the system scales it, not its view.
    expect(glyphSize(24, 2)).toBe(12);
  });

  it("undoes a small font scale too", () => {
    expect(glyphSize(24, 0.85)).toBeCloseTo(24 / 0.85);
  });

  it("ignores a missing or broken font scale", () => {
    expect(glyphSize(24, 0)).toBe(24);
    expect(glyphSize(24, Number.NaN)).toBe(24);
  });
});
