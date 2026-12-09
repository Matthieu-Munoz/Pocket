// patterns.md § Month navigation: the selected month is shared between
// Activity and Plan for the session, and resets to the current month on a
// cold start and after 30 minutes in the background (Android).
import type { MonthKey } from "@pocket/shared";
import { beforeEach, describe, expect, it } from "vitest";
import {
  BACKGROUND_RESET_MS,
  sharedMonth,
  watchBackground,
} from "./shared-month";

type Listener = (state: string) => void;
function fakeAppState() {
  const listeners = new Set<Listener>();
  return {
    addEventListener: (_: "change", fn: Listener) => {
      listeners.add(fn);
      return { remove: () => listeners.delete(fn) };
    },
    go: (state: string) => {
      for (const fn of listeners) fn(state);
    },
    count: () => listeners.size,
  };
}

const jan = "2027-01" as MonthKey;
let clock = 0;
const now = () => clock;

beforeEach(() => {
  clock = 1_000_000;
  sharedMonth.set(null);
});

describe("the shared month after the background", () => {
  it("is 30 minutes", () => {
    expect(BACKGROUND_RESET_MS).toBe(30 * 60_000);
  });

  it("resets to the current month after 30 minutes in the background", () => {
    const app = fakeAppState();
    const stop = watchBackground(app, now);
    sharedMonth.set(jan);
    app.go("background");
    clock += BACKGROUND_RESET_MS;
    app.go("active");
    expect(sharedMonth.get()).toBeNull();
    stop();
    expect(app.count()).toBe(0);
  });

  it("keeps the month after a shorter absence", () => {
    const app = fakeAppState();
    const stop = watchBackground(app, now);
    sharedMonth.set(jan);
    app.go("background");
    clock += BACKGROUND_RESET_MS - 1;
    app.go("active");
    expect(sharedMonth.get()).toBe(jan);
    stop();
  });

  it("counts from when it left, not from an inactive blip", () => {
    const app = fakeAppState();
    const stop = watchBackground(app, now);
    sharedMonth.set(jan);
    app.go("inactive");
    clock += BACKGROUND_RESET_MS;
    app.go("active");
    expect(sharedMonth.get()).toBe(jan);
    stop();
  });
});
