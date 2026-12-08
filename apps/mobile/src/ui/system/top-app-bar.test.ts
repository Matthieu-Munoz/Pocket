import { motion, size, space, type } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { themeFor } from "../theme-map";
import {
  BAR_SPRING,
  barColors,
  barState,
  LARGE_TITLE_ROW,
} from "./top-app-bar";

describe("the medium flexible bar's large title row (system-components § Top app bars)", () => {
  it("makes the bar 112dp tall expanded: the 64dp small bar plus a 48dp title row", () => {
    expect(size.topAppBarSmall + LARGE_TITLE_ROW.minHeight).toBe(
      size.topAppBarMediumFlexible,
    );
  });

  it("fits headlineMedium on the row's bottom padding", () => {
    expect(type.headlineMedium.lineHeight + LARGE_TITLE_ROW.paddingBottom).toBe(
      LARGE_TITLE_ROW.minHeight,
    );
    expect(LARGE_TITLE_ROW.paddingHorizontal).toBe(space[4]);
  });
});

describe("barState (collapsing to small on scroll)", () => {
  it("rests: surface container, no title in the bar", () => {
    expect(barState(0, 48)).toEqual({ scrolled: false, showTitle: false });
  });

  it("turns surfaceContainer as soon as content scrolls under it", () => {
    expect(barState(1, 48)).toEqual({ scrolled: true, showTitle: false });
  });

  it("fades the bar's title in once the large title has scrolled under it", () => {
    expect(barState(47, 48).showTitle).toBe(false);
    expect(barState(48, 48).showTitle).toBe(true);
  });

  it("ignores the overscroll bounce above the top", () => {
    expect(barState(-12, 48)).toEqual({ scrolled: false, showTitle: false });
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
