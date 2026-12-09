import type { MonthKey } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  monthMark,
  reselectAction,
  SWIPE_MIN_PX,
  showsAdd,
  swipeStep,
} from "./bars-logic";

const m = (s: string) => s as MonthKey;

describe("monthMark", () => {
  it("marks the current month with the highlighter, even when closed", () => {
    expect(monthMark(m("2026-12"), m("2026-12"), false)).toBe("current");
  });

  it("checks a closed month, pencils a future one, leaves an open past one plain", () => {
    expect(monthMark(m("2026-10"), m("2026-12"), true)).toBe("closed");
    expect(monthMark(m("2027-01"), m("2026-12"), false)).toBe("future");
    expect(monthMark(m("2026-11"), m("2026-12"), false)).toBe("past");
  });
});

describe("swipeStep", () => {
  it("steps at 40px or more: right is the previous month, left the next", () => {
    expect(SWIPE_MIN_PX).toBe(40);
    expect(swipeStep(40)).toBe(-1);
    expect(swipeStep(-40)).toBe(1);
  });

  it("ignores shorter moves and mostly vertical ones", () => {
    expect(swipeStep(39)).toBe(0);
    expect(swipeStep(-12)).toBe(0);
    expect(swipeStep(60, 80)).toBe(0);
  });
});

describe("reselectAction", () => {
  it("scrolls the page to the top first", () => {
    expect(reselectAction({ href: "/", scrollY: 300, search: "" })).toEqual({
      action: "scroll",
    });
    expect(
      reselectAction({ href: "/activity", scrollY: 1, search: "" }),
    ).toEqual({ action: "scroll" });
  });

  it("at the top of Accueil away from now, goes back to the current month", () => {
    expect(
      reselectAction({ href: "/", scrollY: 0, search: "?month=2026-11" }),
    ).toEqual({ action: "navigate", to: "/" });
  });

  it("does nothing more at the top of the current month, or on other tabs", () => {
    expect(reselectAction({ href: "/", scrollY: 0, search: "" })).toEqual({
      action: "none",
    });
    expect(
      reselectAction({ href: "/plan", scrollY: 0, search: "?month=2026-11" }),
    ).toEqual({ action: "none" });
  });

  it("on a detail, goes back to the tab's list, keeping the month and filters", () => {
    // At the top or scrolled: the detail closes first.
    for (const scrollY of [0, 400]) {
      expect(
        reselectAction({
          href: "/activity",
          scrollY,
          search: "?month=2026-11&tag=3&tx=42",
        }),
      ).toEqual({ action: "navigate", to: "/activity?month=2026-11&tag=3" });
      expect(
        reselectAction({ href: "/plan", scrollY, search: "?line=7" }),
      ).toEqual({ action: "navigate", to: "/plan" });
    }
    expect(
      reselectAction({
        href: "/plan",
        scrollY: 0,
        search: "?month=2027-01&line=new&group=2",
      }),
    ).toEqual({ action: "navigate", to: "/plan?month=2027-01" });
    expect(
      reselectAction({ href: "/plan", scrollY: 0, search: "?archived=1" }),
    ).toEqual({ action: "navigate", to: "/plan" });
  });
});

describe("showsAdd", () => {
  it("hides Add where it is already open", () => {
    expect(showsAdd("/add")).toBe(false);
    for (const path of ["/", "/activity", "/plan", "/accounts", "/settings"])
      expect(showsAdd(path), path).toBe(true);
  });
});
