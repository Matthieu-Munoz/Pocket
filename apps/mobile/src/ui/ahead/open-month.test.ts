// A coming month row opens that month on Home (ahead.md § Interactions: Home's
// future-month view). Home takes the request once, then it's gone, so coming
// back to Home later shows whatever month it was on.
import type { MonthKey } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

const nav = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("expo-router", () => ({ router: nav }));

const { openComingMonth, openProjection, requestedMonth, takeRequestedMonth } =
  await import("./open-month");

const JAN = "2027-01" as MonthKey;

describe("openComingMonth", () => {
  beforeEach(() => {
    nav.navigate.mockClear();
    requestedMonth.set(null);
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
