// A coming month row opens that month on Home (ahead.md § Interactions: Home's
// future-month view). Home takes the request once, then it's gone, so coming
// back to Home later shows whatever month it was on.
import type { MonthKey } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ navigate: vi.fn(), setParams: vi.fn() }));
vi.mock("expo-router", () => ({ router: nav }));

const {
  aheadOrigin,
  backFromAhead,
  openComingMonth,
  openProjection,
  requestedMonth,
  takeRequestedMonth,
} = await import("./open-month");

const { focusedTab } = await import("../bars/chrome-store");

const JAN = "2027-01" as MonthKey;

describe("openComingMonth", () => {
  beforeEach(() => {
    nav.navigate.mockClear();
    nav.setParams.mockClear();
    requestedMonth.set(null);
    aheadOrigin.set(null);
  });

  it("asks Home for the month and goes to Home", () => {
    openComingMonth(JAN);
    expect(requestedMonth.get()).toBe(JAN);
    expect(nav.navigate).toHaveBeenCalledWith("/");
  });

  it("Voir la projection opens Plan on À venir", () => {
    openProjection("pot-1");
    expect(nav.navigate).toHaveBeenCalledWith({
      pathname: "/plan",
      params: { view: "ahead", projection: "pot-1" },
    });
  });

  it("Home takes the request once", () => {
    const onOpen = vi.fn();
    openComingMonth(JAN);
    takeRequestedMonth(onOpen);
    takeRequestedMonth(onOpen);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith(JAN);
    expect(requestedMonth.get()).toBeNull();
  });
});

// À venir is a view of the Plan tab: opened from another tab, Android Back
// returns there (RC26, AP-14); the header arrow stays on Plan's lines.
describe("Back from À venir", () => {
  beforeEach(() => {
    nav.navigate.mockClear();
    nav.setParams.mockClear();
    aheadOrigin.set(null);
  });

  it("from Comptes' Voir la projection goes back to Comptes", () => {
    openProjection("pot-1");
    nav.navigate.mockClear();
    backFromAhead();
    expect(nav.setParams).toHaveBeenCalledWith({
      view: "lines",
      projection: undefined,
    });
    expect(nav.navigate).toHaveBeenCalledWith("/accounts");
    expect(aheadOrigin.get()).toBeNull();
  });

  it("from Home's À venir goes back to Home", () => {
    openProjection();
    nav.navigate.mockClear();
    backFromAhead();
    expect(nav.navigate).toHaveBeenCalledWith("/");
  });

  it("opened from Plan goes back to Plan's lines, and stays on the tab", () => {
    backFromAhead();
    expect(nav.setParams).toHaveBeenCalledWith({
      view: "lines",
      projection: undefined,
    });
    expect(nav.navigate).not.toHaveBeenCalled();
  });

  it("forgets the origin once used: a second Back stays on Plan", () => {
    openProjection("loan-1");
    backFromAhead();
    nav.navigate.mockClear();
    backFromAhead();
    expect(nav.navigate).not.toHaveBeenCalled();
  });
});

// Leaving À venir through the dock and coming back kept the old origin, so
// Back jumped to a tab the person had long left (wave V).
describe("leaving the Plan tab", () => {
  beforeEach(() => {
    nav.navigate.mockClear();
    nav.setParams.mockClear();
    aheadOrigin.set(null);
    focusedTab.set("accounts");
  });

  it("forgets who opened À venir", () => {
    openProjection("pot-1");
    focusedTab.set("plan");
    expect(aheadOrigin.get()).toBe("/accounts");
    focusedTab.set("index");
    expect(aheadOrigin.get()).toBeNull();
    focusedTab.set("plan");
    nav.navigate.mockClear();
    backFromAhead();
    expect(nav.navigate).not.toHaveBeenCalled();
  });

  it("keeps it while the Plan tab stays", () => {
    openProjection();
    focusedTab.set("plan");
    focusedTab.set("plan");
    expect(aheadOrigin.get()).toBe("/");
  });
});
