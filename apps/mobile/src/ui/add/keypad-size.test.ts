import { describe, expect, it } from "vitest";
import { keypadHeight, keypadRowHeight } from "./keypad-size";

describe("keypadHeight", () => {
  it("is 4 rows, 3 gaps of 8, 16 above and below, and the inset", () => {
    expect(keypadRowHeight(914)).toBe(72);
    expect(keypadHeight({ window: 914, bottomInset: 24 })).toBe(368);
  });

  it("has the lower rows on a window under 800", () => {
    expect(keypadRowHeight(799)).toBe(64);
    expect(keypadHeight({ window: 799, bottomInset: 0 })).toBe(312);
  });
});
