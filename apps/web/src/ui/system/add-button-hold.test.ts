import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HOLD_MS, HOVER_MS, holdControl, LEAVE_MS } from "./add-button-hold";

const setup = () => {
  const spy = { show: vi.fn(), hot: vi.fn(), choose: vi.fn() };
  return { ...spy, hold: holdControl(spy) };
};
const at = (x: number, y = 0, id = 1) => ({ id, x, y });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("a finger", () => {
  it("a tap only adds: nothing shows, its click passes", () => {
    const { hold, show } = setup();
    hold.down(at(0));
    vi.advanceTimersByTime(HOLD_MS - 1);
    hold.up(1, "add");
    vi.runAllTimers();
    expect(show).not.toHaveBeenCalled();
    expect(hold.endsHold()).toBe(false);
  });
  it("held 380 ms it opens, and the lift isn't a tap", () => {
    const { hold, show } = setup();
    hold.down(at(0));
    vi.advanceTimersByTime(380);
    expect(show).toHaveBeenCalledExactlyOnceWith(true, true);
    hold.up(1, "add");
    expect(hold.isOpen()).toBe(true);
    expect(hold.endsHold()).toBe(true);
    expect(hold.endsHold()).toBe(false);
  });
  it.each([
    [
      "a scroll",
      (h: ReturnType<typeof holdControl>) => h.move(at(0, 9), false),
    ],
    ["a second finger", (h: ReturnType<typeof holdControl>) => h.other(2)],
    ["the browser", (h: ReturnType<typeof holdControl>) => h.cancel()],
  ])("%s cancels the hold", (_, act) => {
    const { hold, show } = setup();
    hold.down(at(0));
    act(hold);
    vi.runAllTimers();
    expect(show).not.toHaveBeenCalled();
  });
  it("slides onto the action and lifts: chosen", () => {
    const { hold, hot, choose } = setup();
    hold.down(at(0));
    vi.advanceTimersByTime(HOLD_MS);
    hold.move(at(0, -60), true);
    expect(hot).toHaveBeenLastCalledWith(true);
    hold.up(1, "second");
    expect(choose).toHaveBeenCalledOnce();
    expect(hold.isOpen()).toBe(false);
  });
  it("lifts elsewhere: put away, nothing chosen", () => {
    const { hold, choose } = setup();
    hold.down(at(0));
    vi.advanceTimersByTime(HOLD_MS);
    hold.up(1, "away");
    expect(hold.isOpen()).toBe(false);
    expect(choose).not.toHaveBeenCalled();
  });
});

describe("a mouse", () => {
  it("resting on Add shows it, leaving puts it away, coming back keeps it", () => {
    const { hold } = setup();
    hold.enter();
    vi.advanceTimersByTime(HOVER_MS);
    expect(hold.isOpen()).toBe(true);
    hold.leave();
    vi.advanceTimersByTime(LEAVE_MS - 1);
    hold.enter();
    vi.runAllTimers();
    expect(hold.isOpen()).toBe(true);
    hold.leave();
    vi.advanceTimersByTime(LEAVE_MS);
    expect(hold.isOpen()).toBe(false);
  });
  it("crossing Add shows nothing", () => {
    const { hold, show } = setup();
    hold.enter();
    vi.advanceTimersByTime(HOVER_MS - 1);
    hold.leave();
    vi.runAllTimers();
    expect(show).not.toHaveBeenCalled();
  });
});
