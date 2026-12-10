// The sizes the keyboard changes (patterns § Keyboard and IME): a sheet's
// scroll area shrinks to what is left above the keyboard, and the keyboard's
// height (edge to edge, it covers the navigation bar) replaces the bottom
// inset rather than adding to it.
import { space } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { fieldClearance, keyboardExtraSpace, sheetMaxHeight } from "./keyboard";

// A screen's scroll view: the focused field ends space.4 above the keyboard,
// or above the pinned bar riding on it. The bar's own bottom inset (its
// padding for the navigation bar) sits behind the keyboard, so only the rest
// of the bar counts.
describe("fieldClearance", () => {
  it("with no pinned bar, is space.4", () => {
    expect(fieldClearance({ bar: 0, bottom: 48 })).toBe(space[4]);
  });

  it("with a pinned bar, adds the bar less its bottom inset", () => {
    expect(fieldClearance({ bar: 120, bottom: 48 })).toBe(space[4] + 72);
  });

  it("never counts a bar shorter than the inset as negative", () => {
    expect(fieldClearance({ bar: 20, bottom: 48 })).toBe(space[4]);
  });
});

// The room the scroll view adds at its end while the keyboard is up, beyond
// the keyboard's height: under a pinned bar the scroll view already stops at
// the bar, whose bottom inset the keyboard covers.
describe("keyboardExtraSpace", () => {
  it("is 0 with no pinned bar", () => {
    expect(keyboardExtraSpace({ bar: 0, bottom: 48 })).toBe(0);
  });

  it("takes the bottom inset off with a pinned bar", () => {
    expect(keyboardExtraSpace({ bar: 120, bottom: 48 })).toBe(-48);
  });
});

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
