// The 130 % threshold (03-typography § Scaling) as the device reports it:
// Android's font scale is a float, so 130 % reads 1.2999999523162842 in
// JavaScript, under 1.3; it must still count as 130 %.
import { describe, expect, it } from "vitest";
import { stacksAt } from "./font-scale";

describe("stacksAt", () => {
  it("counts the device's 130 % (a float under 1.3)", () => {
    expect(stacksAt(Math.fround(1.3))).toBe(true);
    expect(stacksAt(1.3)).toBe(true);
    expect(stacksAt(Math.fround(1.5))).toBe(true);
    expect(stacksAt(2)).toBe(true);
  });

  it("leaves 115 % and below alone", () => {
    expect(stacksAt(Math.fround(1.15))).toBe(false);
    expect(stacksAt(1)).toBe(false);
    expect(stacksAt(Math.fround(0.85))).toBe(false);
  });
});
