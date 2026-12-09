import { motion } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor } from "../theme-map";
import { BAR_SPRING, barColors, barState } from "./top-app-bar";

describe("barState", () => {
  it("rests at the top", () => {
    expect(barState(0)).toEqual({ scrolled: false });
  });

  it("turns surfaceContainer as soon as content scrolls under it", () => {
    expect(barState(1)).toEqual({ scrolled: true });
  });

  it("ignores the overscroll bounce above the top", () => {
    expect(barState(-12)).toEqual({ scrolled: false });
  });
});

describe("barColors", () => {
  it("is surface at rest and surfaceContainer when scrolled", () => {
    const theme = themeFor("dark");
    expect(barColors(theme)).toEqual({
      rest: theme.colors.surface,
      scrolled: theme.colors.surfaceContainer,
    });
  });

  it("changes on effects.default", () => {
    expect(BAR_SPRING).toBe(motion.expressive.effectsDefault);
  });
});
