import type { MonthKey } from "@pocket/shared";
import { size, space } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import {
  HEADER_LARGE_TEXT,
  homeHeaderLayout,
  monthMark,
  nameScale,
  SWIPE_MIN,
  stepMonth,
  swipeStep,
  TITLE_COLLAPSE_AFTER,
  titleRowCollapsed,
} from "./header";

const mk = (m: string) => m as MonthKey;
const bounds = { first: mk("2026-03"), last: mk("2027-12") };

describe("Accueil's header (bars spec § Header, Accueil)", () => {
  it("eases the name to 21/26 by scale: 21 ÷ 24 scrolled, 1 at rest", () => {
    expect(nameScale("headlineSmall")).toBe(1);
    expect(nameScale("headlineSmallCompact")).toBeCloseTo(21 / 24);
  });

  it("is one 66dp row at rest, 58dp once content scrolls under it", () => {
    expect(homeHeaderLayout({ fontScale: 1, scrolled: false })).toEqual({
      rows: 1,
      height: size.monthHeader,
      name: "headlineSmall",
      showRange: true,
    });
    expect(homeHeaderLayout({ fontScale: 1, scrolled: true })).toEqual({
      rows: 1,
      height: size.monthHeaderCompact,
      name: "headlineSmallCompact",
      showRange: false,
    });
  });

  it("takes two rows above 1.15 font scale: name and actions, then range and capsule", () => {
    expect(HEADER_LARGE_TEXT).toBe(1.15);
    expect(homeHeaderLayout({ fontScale: 1.15, scrolled: false }).rows).toBe(1);
    const big = homeHeaderLayout({ fontScale: 2, scrolled: false });
    expect(big.rows).toBe(2);
    expect(big.height).toBe(size.topAppBarCompact);
    expect(big.showRange).toBe(true);
  });
});

describe("Activité's and Plan's title row (bars spec § Header, Activité and Plan)", () => {
  it("collapses once the content has scrolled more than 24dp", () => {
    expect(TITLE_COLLAPSE_AFTER).toBe(space[6]);
    expect(titleRowCollapsed(0, false)).toBe(false);
    expect(titleRowCollapsed(24, false)).toBe(false);
    expect(titleRowCollapsed(25, false)).toBe(true);
  });

  it("comes back only at the top, so it doesn't flicker as the list grows under it", () => {
    expect(titleRowCollapsed(10, true)).toBe(true);
    expect(titleRowCollapsed(0, true)).toBe(false);
    expect(titleRowCollapsed(-30, true)).toBe(false);
  });
});

describe("the month heading's swipe (bars spec § Header, Month heading)", () => {
  it("steps on 40dp or more across: right is the previous month, left the next", () => {
    expect(SWIPE_MIN).toBe(space[10]);
    expect(swipeStep(40, 0)).toBe(-1);
    expect(swipeStep(-40, 5)).toBe(1);
    expect(swipeStep(39, 0)).toBe(0);
  });

  it("ignores a gesture that is more down than across", () => {
    expect(swipeStep(50, 60)).toBe(0);
    expect(swipeStep(-50, -51)).toBe(0);
  });

  it("stops at either end of the range", () => {
    expect(stepMonth(mk("2026-12"), -1, bounds)).toBe("2026-11");
    expect(stepMonth(mk("2026-12"), 1, bounds)).toBe("2027-01");
    expect(stepMonth(mk("2026-03"), -1, bounds)).toBeNull();
    expect(stepMonth(mk("2027-12"), 1, bounds)).toBeNull();
    expect(stepMonth(mk("2026-12"), 0, bounds)).toBeNull();
  });
});

describe("monthMark (bars spec § Month states)", () => {
  it("highlights the current month, checks a closed one, pencils a future one", () => {
    expect(monthMark({ isCurrent: true, isFuture: false, closed: false })).toBe(
      "highlight",
    );
    expect(monthMark({ isCurrent: false, isFuture: false, closed: true })).toBe(
      "closed",
    );
    expect(monthMark({ isCurrent: false, isFuture: true, closed: false })).toBe(
      "pencil",
    );
    expect(
      monthMark({ isCurrent: false, isFuture: false, closed: false }),
    ).toBe("none");
  });
});
