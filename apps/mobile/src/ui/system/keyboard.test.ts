// The sizes the keyboard changes (patterns § Keyboard and IME): a sheet's
// scroll area shrinks to what is left above the keyboard, and the keyboard's
// height (edge to edge, it covers the navigation bar) replaces the bottom
// inset rather than adding to it.
import { describe, expect, it } from "vitest";
import { sheetMaxHeight } from "./keyboard";

describe("sheetMaxHeight", () => {
  const base = { window: 780, top: 24, bottom: 48, chrome: 320 };

  it("with no keyboard, is the window less both insets and the chrome", () => {
    expect(sheetMaxHeight({ ...base, keyboard: 0 })).toBe(780 - 24 - 48 - 320);
  });

  it("with the keyboard up, the keyboard replaces the bottom inset", () => {
    expect(sheetMaxHeight({ ...base, keyboard: 300 })).toBe(
      780 - 24 - 320 - 300,
    );
  });

  it("never goes below 0", () => {
    expect(sheetMaxHeight({ ...base, keyboard: 600 })).toBe(0);
    expect(sheetMaxHeight({ ...base, chrome: 900, keyboard: 0 })).toBe(0);
  });
});
