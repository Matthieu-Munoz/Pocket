import { motion, size } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor } from "../theme-map";
import {
  BAR_SPRING,
  barState,
  headerEdge,
  scrollIndicatorShown,
} from "./top-app-bar";

describe("barState", () => {
  it("rests at the top", () => {
    expect(barState(0)).toEqual({ scrolled: false });
  });

  it("is scrolled as soon as content is under it", () => {
    expect(barState(1)).toEqual({ scrolled: true });
  });

  it("ignores the overscroll bounce above the top", () => {
    expect(barState(-12)).toEqual({ scrolled: false });
  });
});

// navigation.header.keep-the-page-colour (D47; system-components § The quiet
// header, everywhere).
describe("headerEdge", () => {
  it("is an 18dp fade from the page's colour", () => {
    for (const scheme of ["light", "dark"] as const)
      expect(headerEdge(themeFor(scheme))).toEqual({
        kind: "fade",
        height: size.headerFade,
        color: themeFor(scheme).colors.surface,
      });
    expect(size.headerFade).toBe(18);
  });

  it("is a 1dp outline line in high contrast", () => {
    for (const scheme of ["highContrastLight", "highContrastDark"] as const)
      expect(headerEdge(themeFor(scheme))).toEqual({
        kind: "line",
        height: size.hairline,
        color: themeFor(scheme).colors.outline,
      });
  });

  it("shows on effects.default", () => {
    expect(BAR_SPRING).toBe(motion.expressive.effectsDefault);
  });
});

describe("the scroll bar (no flash when a screen comes into sight)", () => {
  it("shows only once the person drags, while the screen has focus", () => {
    expect(scrollIndicatorShown({ focused: true, dragged: false })).toBe(false);
    expect(scrollIndicatorShown({ focused: true, dragged: true })).toBe(true);
    expect(scrollIndicatorShown({ focused: false, dragged: true })).toBe(false);
  });
});
