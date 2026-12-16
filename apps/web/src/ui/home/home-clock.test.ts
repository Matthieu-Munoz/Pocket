import { afterEach, describe, expect, it, vi } from "vitest";
import { watchHomeDay } from "./home-clock";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Home's day", () => {
  it.each([
    ["2026-03-29T21:59:49.000Z", "2026-03-30"],
    ["2026-10-25T22:59:49.000Z", "2026-10-26"],
  ])(
    "turns at corrected Paris midnight after the clock change (%s)",
    (time, tomorrow) => {
      vi.stubGlobal("window", new EventTarget());
      vi.stubGlobal("document", new EventTarget());
      vi.useFakeTimers({ now: Date.parse(time) });
      const dates: string[] = [];
      const stop = watchHomeDay(10000, (day) => dates.push(day));
      vi.advanceTimersByTime(999);
      expect(dates.at(-1)).not.toBe(tomorrow);
      vi.advanceTimersByTime(1);
      expect(dates.at(-1)).toBe(tomorrow);
      stop();
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it("catches up as soon as the tab returns, and stops on unmount", () => {
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("document", new EventTarget());
    vi.useFakeTimers({ now: Date.parse("2026-12-30T00:00Z") });
    const dates: string[] = [];
    const stop = watchHomeDay(0, (day) => dates.push(day));
    vi.setSystemTime(new Date("2026-12-31T23:15Z"));
    document.dispatchEvent(new Event("visibilitychange"));
    expect(dates.at(-1)).toBe("2027-01-01");
    stop();
    vi.setSystemTime(new Date("2027-01-03T08:00Z"));
    window.dispatchEvent(new Event("focus"));
    expect(dates.at(-1)).toBe("2027-01-01");
    expect(vi.getTimerCount()).toBe(0);
  });
});
