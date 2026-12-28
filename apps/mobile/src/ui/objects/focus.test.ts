// TalkBack's focus once a sheet has gone: asked before its window has, it is
// taken back by the screen's first control.
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const phone = vi.hoisted(() => ({
  back: null as (() => void) | null,
  focused: [] as unknown[],
}));
vi.mock("react-native", () => ({
  AppState: {
    addEventListener: (event: string, run: () => void) => {
      if (event === "focus") phone.back = run;
      return {
        remove: () => {
          phone.back = null;
        },
      };
    },
  },
  AccessibilityInfo: {
    sendAccessibilityEvent: (view: unknown) => phone.focused.push(view),
  },
}));
vi.stubGlobal("requestAnimationFrame", (run: () => void) => run());
const { focusAfterSheet } = await import("./focus");

const bar = {} as never;

beforeEach(() => {
  vi.useFakeTimers();
  phone.back = null;
  phone.focused = [];
});
afterEach(() => vi.useRealTimers());

it("waits for the screen to be back, then moves once", () => {
  focusAfterSheet(() => bar);
  vi.advanceTimersByTime(300);
  expect(phone.focused).toEqual([]);
  phone.back?.();
  // TalkBack looks at the screen about 1.1 s later.
  vi.advanceTimersByTime(1400);
  expect(phone.focused).toEqual([]);
  vi.advanceTimersByTime(5000);
  expect(phone.focused).toEqual([bar]);
  expect(phone.back).toBeNull();
});

it("called off, before the screen is back or after, it moves nothing", () => {
  focusAfterSheet(() => bar)();
  const off = focusAfterSheet(() => bar);
  phone.back?.();
  vi.advanceTimersByTime(500);
  off();
  vi.advanceTimersByTime(5000);
  expect(phone.focused).toEqual([]);
});

it("moves all the same if the screen never says so", () => {
  focusAfterSheet(() => bar);
  vi.advanceTimersByTime(5000);
  expect(phone.focused).toEqual([bar]);
});
