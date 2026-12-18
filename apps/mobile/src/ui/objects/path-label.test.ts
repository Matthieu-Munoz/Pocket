// D16.12, FC-02: a chart's words never sit on its lines.
import { describe, expect, it } from "vitest";
import { clearTop, stepBand } from "./path-label";

// Today at 40 high, then steps down to 90 by the end.
const line = [
  { x: 0, y: 40 },
  { x: 100, y: 40 },
  { x: 200, y: 60 },
  { x: 300, y: 90 },
];

describe("stepBand", () => {
  it("takes every height the steps hold under the words", () => {
    // From 150 to 300: the step at 40 runs to 200, then 60, then 90.
    expect(stepBand(line, 150, 300)).toEqual({ top: 40, bottom: 90 });
    expect(stepBand(line, 210, 290)).toEqual({ top: 60, bottom: 60 });
  });

  it("runs the last balance on to the chart's edge", () => {
    expect(stepBand(line, 320, 360, 380)).toEqual({ top: 90, bottom: 90 });
    expect(stepBand(line, 320, 360)).toBeNull();
  });
});

describe("clearTop", () => {
  it("sits above the line's highest point under the words (FC-02)", () => {
    // 20 high, 4 clear: above 40 is 16.
    expect(
      clearTop([40 - 4 - 20, 90 + 4], 20, { top: 40, bottom: 90 }, 120),
    ).toEqual({
      top: 16,
      backed: false,
    });
  });

  it("goes under the lines when above is out of the chart", () => {
    expect(clearTop([-14, 24], 20, { top: 10, bottom: 20 }, 120)).toEqual({
      top: 24,
      backed: false,
    });
  });

  it("is backed when nowhere is clear", () => {
    expect(clearTop([-14, 110], 20, { top: 10, bottom: 106 }, 120)).toEqual({
      top: 0,
      backed: true,
    });
  });
});
