// The month is shared between Activity and Plan for the session (patterns
// § Month navigation): looking at January 2027 in Activity then opening Plan
// (by the tab, or the future month's _Voir le plan de janvier 2027_) shows
// January's plan. Both tabs stay mounted, so each must hear the other's
// changes, not only read the month when it mounts.
import type { MonthKey } from "@pocket/shared";
import { beforeEach, describe, expect, it, vi } from "vitest";

const navigate = vi.fn();
vi.mock("expo-router", () => ({ router: { navigate, push: vi.fn() } }));

const { openPlan } = await import("./routes");
const { sharedMonth } = await import("../shared-month");

const jan = "2027-01" as MonthKey;

beforeEach(() => {
  navigate.mockClear();
  sharedMonth.set(null);
});

describe("the shared month", () => {
  it("Voir le plan de janvier 2027 opens Plan on January 2027", () => {
    openPlan(jan);
    expect(sharedMonth.get()).toBe(jan);
    expect(navigate).toHaveBeenCalledWith("/plan");
  });

  it("tells the other (mounted) tab when one changes it", () => {
    const plan = vi.fn();
    const stop = sharedMonth.subscribe(plan);
    sharedMonth.set(jan); // stepped to January in Activity
    expect(plan).toHaveBeenCalledOnce();
    expect(sharedMonth.get()).toBe(jan);
    stop();
    sharedMonth.set(null);
    expect(plan).toHaveBeenCalledOnce();
  });
});
