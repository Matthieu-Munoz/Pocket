import type { IsoDate } from "@pocket/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setClockOffset } from "@/data/today";
import { msToNextDay, nextDayTimer, watchAutomatic } from "./automatic";

function source() {
  const listeners = new Set<() => void>();
  const s = {
    ready: false,
    syncing: false,
    synced: null as string | null,
    emit: () => {
      for (const l of listeners) l();
    },
  };
  return {
    s,
    src: {
      ready: () => s.ready,
      syncing: () => s.syncing,
      lastSyncedAt: () => s.synced,
      subscribe: (l: () => void) => {
        listeners.add(l);
        return () => listeners.delete(l);
      },
    },
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("watchAutomatic", () => {
  it("posts on a completed local import even when the day and relay time have not changed", async () => {
    const { s, src } = source();
    s.ready = true;
    let version = 0;
    const run = vi.fn(async () => {});
    const stop = watchAutomatic(
      { ...src, receivedPlanVersion: () => version },
      () => "2026-12-10" as IsoDate,
      run,
    );
    await tick();
    s.syncing = true;
    version++;
    s.emit();
    await tick();
    expect(run).toHaveBeenCalledTimes(1);
    s.syncing = false;
    s.emit();
    s.emit();
    await tick();
    expect(run).toHaveBeenCalledTimes(2);
    stop();
  });

  it("does not post from an uncorrected day during a sync and still works after a failed pull", async () => {
    const { s, src } = source();
    s.ready = true;
    s.syncing = true;
    let day = "2027-03-15" as IsoDate;
    const posted: IsoDate[] = [];
    const stop = watchAutomatic(
      src,
      () => day,
      async () => {
        posted.push(day);
      },
    );
    s.emit();
    await tick();
    day = "2026-12-10" as IsoDate;
    s.synced = "2026-12-10T11:00:00Z";
    s.emit();
    expect(posted).toEqual([]);
    s.syncing = false;
    s.emit();
    await tick();
    expect(posted).toEqual(["2026-12-10"]);
    s.syncing = true;
    day = "2026-12-11" as IsoDate;
    s.emit();
    s.syncing = false;
    s.emit();
    await tick();
    expect(posted).toEqual(["2026-12-10", "2026-12-11"]);
    stop();
  });

  it("logs once the store opens, after each complete pull and when the day changes, not on every change", async () => {
    const { s, src } = source();
    let day = "2026-12-10" as IsoDate;
    let runs = 0;
    const stop = watchAutomatic(
      src,
      () => day,
      async () => {
        runs++;
      },
    );
    expect(runs).toBe(0);
    s.ready = true;
    s.emit();
    await tick();
    expect(runs).toBe(1);
    s.emit();
    await tick();
    expect(runs).toBe(1);
    s.synced = "2026-12-10T10:00:00.000Z";
    s.emit();
    await tick();
    expect(runs).toBe(2);
    day = "2026-12-11" as IsoDate;
    s.emit();
    await tick();
    expect(runs).toBe(3);
    stop();
    s.synced = "2026-12-11T10:00:00.000Z";
    s.emit();
    await tick();
    expect(runs).toBe(3);
  });

  it("never runs twice at once, and a failure doesn't stop the next", async () => {
    const { s, src } = source();
    s.ready = true;
    let running = 0;
    let most = 0;
    let runs = 0;
    let release: () => void = () => {};
    watchAutomatic(
      src,
      () => "2026-12-10" as IsoDate,
      () => {
        runs++;
        running++;
        most = Math.max(most, running);
        return new Promise<void>((resolve, reject) => {
          release = () => {
            running--;
            if (runs === 1) reject(new Error("refused"));
            else resolve();
          };
        });
      },
    );
    s.synced = "x";
    s.emit();
    release();
    await tick();
    await tick();
    expect(runs).toBe(2);
    expect(most).toBe(1);
  });

  it("a new day with the app open and nothing else moving: the day's entries are logged at midnight", async () => {
    const { s, src } = source();
    s.ready = true;
    let day = "2026-12-10" as IsoDate;
    let runs = 0;
    let fire: (() => void) | null = null;
    let cleared = 0;
    const stop = watchAutomatic(
      src,
      () => day,
      async () => {
        runs++;
      },
      (f) => {
        fire = f;
        return () => {
          cleared++;
        };
      },
    );
    await tick();
    expect(runs).toBe(1);
    // The timer fires early (a clock change): the same day, nothing logged.
    (fire as unknown as () => void)();
    await tick();
    expect(runs).toBe(1);
    // Midnight: no emit, no pull, the timer alone.
    day = "2026-12-11" as IsoDate;
    (fire as unknown as () => void)();
    await tick();
    expect(runs).toBe(2);
    stop();
    expect(cleared).toBeGreaterThan(0);
  });
});

describe("msToNextDay (Paris)", () => {
  it("waits until just after midnight in Paris, an hour at most at a time", () => {
    // 23:30 in Paris (winter, UTC+1): 30 minutes and a second.
    expect(msToNextDay(new Date("2026-12-10T22:30:00.000Z"))).toBe(
      30 * 60_000 + 1_000,
    );
    // 10:00 in Paris: an hour, then it looks again.
    expect(msToNextDay(new Date("2026-12-10T09:00:00.000Z"))).toBe(3_600_000);
    // 23:59:59.500 in Paris (summer, UTC+2).
    expect(msToNextDay(new Date("2026-07-01T21:59:59.500Z"))).toBe(1_500);
  });
});

describe("nextDayTimer", () => {
  afterEach(() => {
    setClockOffset(() => 0);
    vi.useRealTimers();
  });

  it("finds midnight on the corrected clock, not on a phone clock that is wrong", () => {
    // The phone says 10:00 in Paris in 2030; the relay, 23:30 on 10 December.
    const wall = Date.parse("2030-06-15T08:00:00.000Z");
    vi.useFakeTimers({ now: wall });
    setClockOffset(() => Date.parse("2026-12-10T22:30:00.000Z") - wall);
    const fire = vi.fn();
    nextDayTimer(fire);
    vi.advanceTimersByTime(30 * 60_000);
    expect(fire).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1_000);
    expect(fire).toHaveBeenCalledTimes(1);
  });
});
