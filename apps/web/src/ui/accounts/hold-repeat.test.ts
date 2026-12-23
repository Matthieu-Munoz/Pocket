import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { HOLD_MS, HoldRepeat, REPEAT_MS } from "./hold-repeat";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it("leaves a short press to its click", () => {
  const step = vi.fn(() => true);
  const repeat = vi.fn();
  const hold = new HoldRepeat(step, repeat);
  hold.start();
  vi.advanceTimersByTime(HOLD_MS - 1);
  hold.stop();
  vi.runAllTimers();
  expect(step).not.toHaveBeenCalled();
  expect(repeat).not.toHaveBeenCalled();
  expect(hold.endsHold()).toBe(false);
});

it("steps every 150 ms while held, and its release adds none", () => {
  const step = vi.fn(() => true);
  const repeat = vi.fn();
  const hold = new HoldRepeat(step, repeat);
  hold.start();
  vi.advanceTimersByTime(HOLD_MS + 2 * REPEAT_MS);
  expect(step).toHaveBeenCalledTimes(3);
  hold.stop();
  vi.runAllTimers();
  expect(step).toHaveBeenCalledTimes(3);
  expect(repeat.mock.calls).toEqual([[true], [false]]);
  expect(hold.endsHold()).toBe(true);
  // The next click is its own.
  expect(hold.endsHold()).toBe(false);
});

it("stops by itself at the last step", () => {
  let left = 2;
  const repeat = vi.fn();
  const hold = new HoldRepeat(() => --left > 0, repeat);
  hold.start();
  vi.runAllTimers();
  expect(left).toBe(0);
  expect(repeat).toHaveBeenLastCalledWith(false);
});
