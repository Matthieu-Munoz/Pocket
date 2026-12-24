import type { MonthKey } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  monthMark,
  rangeSyncIcon,
  rangeSyncOf,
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
          search: "?month=2026-11",
          hash: "#tag=3&tx=42",
        }),
      ).toEqual({ action: "navigate", to: "/activity?month=2026-11#tag=3" });
      expect(
        reselectAction({
          href: "/plan",
          scrollY,
          search: "",
          hash: "#line=7&source=subscriptions",
        }),
      ).toEqual({ action: "navigate", to: "/plan" });
      for (const kind of ["account", "pot", "loan"])
        expect(
          reselectAction({
            href: "/accounts",
            scrollY,
            search: "",
            hash: `#${kind}=7`,
          }),
        ).toEqual({ action: "navigate", to: "/accounts" });
    }
    expect(
      reselectAction({
        href: "/plan",
        scrollY: 0,
        search: "?month=2027-01",
        hash: "#line=new&group=2",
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

// The range line's sync segment on the web (bars spec § Sync status in the
// range line; local-first wave LD's follow-up: the web showed only _hors
// ligne_): the words Android shows, from the tab's store.
describe("rangeSyncOf", () => {
  const sync = (state: string, unsent = 0) => ({ state, unsent }) as never;

  it("online with nothing pending: no segment", () => {
    expect(rangeSyncOf(true, sync("idle"), false)).toBeNull();
    expect(rangeSyncOf(true, null, false)).toBeNull();
  });

  it("offline: hors ligne, with the changes waiting", () => {
    expect(rangeSyncOf(false, sync("idle"), false)).toEqual({
      state: "offline",
      queued: 0,
    });
    expect(rangeSyncOf(false, sync("offline", 2), false)).toEqual({
      state: "offline",
      queued: 2,
    });
    // No store (a page outside it): what the browser says still shows.
    expect(rangeSyncOf(false, null, false)).toEqual({
      state: "offline",
      queued: 0,
    });
  });

  it("sending: only once it has lasted (over 300 ms)", () => {
    expect(rangeSyncOf(true, sync("syncing", 1), false)).toBeNull();
    expect(rangeSyncOf(true, sync("syncing", 1), true)).toEqual({
      state: "sending",
    });
  });

  it("failed: the changes not sent, or nothing when none are waiting", () => {
    expect(rangeSyncOf(true, sync("failed", 3), false)).toEqual({
      state: "failed",
      failed: 3,
    });
    expect(rangeSyncOf(true, sync("failed", 0), false)).toBeNull();
  });

  it("sync off or signed out: nothing (their own screens speak)", () => {
    expect(rangeSyncOf(true, sync("off", 2), false)).toBeNull();
    expect(rangeSyncOf(true, sync("signedOut", 2), false)).toBeNull();
  });
});

it("keeps the compact header stable when the 8px shrink changes the scroll anchor", async () => {
  const { compactHeader } = await import("./scroll-flags");
  expect(compactHeader(12, false)).toBe(false);
  expect(compactHeader(13, false)).toBe(true);
  // 12 − (66 − 58): the shrink itself can't reopen it.
  expect(compactHeader(5, true)).toBe(true);
  expect(compactHeader(4, true)).toBe(false);
});

describe("rangeSyncIcon (Accueil's compact header)", () => {
  it("has Android's icon for each state", () => {
    expect(rangeSyncIcon({ state: "offline", queued: 2 })).toBe("cloud_off");
    expect(rangeSyncIcon({ state: "sending" })).toBe("sync");
    expect(rangeSyncIcon({ state: "failed", failed: 1 })).toBe("sync_problem");
  });
});
