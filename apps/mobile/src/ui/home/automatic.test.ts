import type { IsoDate } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { watchAutomatic } from "./automatic";

function source() {
  const listeners = new Set<() => void>();
  const s = {
    ready: false,
    synced: null as string | null,
    emit: () => {
      for (const l of listeners) l();
    },
  };
  return {
    s,
    src: {
      ready: () => s.ready,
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
});
