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
    expect(reselectAction({ href: "/", scrollY: 300, search: "" })).toBe(
      "scroll",
    );
    expect(reselectAction({ href: "/activity", scrollY: 1, search: "" })).toBe(
      "scroll",
    );
  });

  it("at the top of Accueil away from now, goes back to the current month", () => {
    expect(
      reselectAction({ href: "/", scrollY: 0, search: "?month=2026-11" }),
    ).toBe("navigate");
  });

  it("does nothing more at the top of the current month, or on other tabs", () => {
    expect(reselectAction({ href: "/", scrollY: 0, search: "" })).toBe("none");
    expect(
      reselectAction({ href: "/plan", scrollY: 0, search: "?month=2026-11" }),
    ).toBe("none");
  });
});

describe("showsAdd", () => {
  it("hides Add where it is already open", () => {
    expect(showsAdd("/add")).toBe(false);
    for (const path of ["/", "/activity", "/plan", "/accounts", "/settings"])
      expect(showsAdd(path), path).toBe(true);
  });
});
