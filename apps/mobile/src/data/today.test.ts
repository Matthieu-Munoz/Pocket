import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { correctedNow, deviceToday, setClockOffset } from "./today";

// The phone's "today" (plan 2026-12-09, Decisions: a pinned today for tests
// and the emulator).
describe("deviceToday", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  const MARCH = new Date("2027-03-01T12:00:00.000Z");

  it("is today in Paris without the variable", () => {
    vi.stubGlobal("__DEV__", true);
    vi.stubEnv("EXPO_PUBLIC_POCKET_TODAY", undefined);
    // 23:30 UTC on the 9th is already the 10th in Paris.
    expect(deviceToday(new Date("2026-12-09T23:30:00.000Z"))).toBe(
      "2026-12-10",
    );
  });

  it("honours EXPO_PUBLIC_POCKET_TODAY in a development build", () => {
    vi.stubGlobal("__DEV__", true);
    vi.stubEnv("EXPO_PUBLIC_POCKET_TODAY", "2026-12-10");
    expect(deviceToday(MARCH)).toBe("2026-12-10");
  });

  it("ignores it outside __DEV__ (a release build)", () => {
    vi.stubGlobal("__DEV__", false);
    vi.stubEnv("EXPO_PUBLIC_POCKET_TODAY", "2026-12-10");
    expect(deviceToday(MARCH)).toBe("2027-03-01");
  });

  it("ignores it where __DEV__ isn't defined at all", () => {
    vi.stubEnv("EXPO_PUBLIC_POCKET_TODAY", "2026-12-10");
    expect(deviceToday(MARCH)).toBe("2027-03-01");
  });

  it("ignores a value that isn't a date", () => {
    vi.stubGlobal("__DEV__", true);
    for (const value of ["10/12/2026", "2026-02-30", "demain", ""]) {
      vi.stubEnv("EXPO_PUBLIC_POCKET_TODAY", value);
      expect(deviceToday(MARCH)).toBe("2027-03-01");
    }
  });
});

describe("the corrected today (R4, C-3)", () => {
  afterEach(() => {
    setClockOffset(() => 0);
    vi.useRealTimers();
  });

  it("with no date given: the wall clock plus the store's offset to the relay", () => {
    // The phone set to 2030; the relay says 10 December 2026.
    vi.useFakeTimers({ now: new Date("2030-06-01T12:00:00.000Z") });
    const offset =
      Date.parse("2026-12-10T12:00:00.000Z") -
      Date.parse("2030-06-01T12:00:00.000Z");
    setClockOffset(() => offset);
    expect(deviceToday()).toBe("2026-12-10");
  });

  it("a date given is read as it is (the store passes its corrected clock)", () => {
    setClockOffset(() => 86_400_000);
    expect(deviceToday(new Date("2027-03-01T12:00:00.000Z"))).toBe(
      "2027-03-01",
    );
  });

  it("correctedNow(): the wall clock plus the offset, to the millisecond", () => {
    vi.useFakeTimers({ now: new Date("2030-06-01T12:00:00.000Z") });
    setClockOffset(() => -90_000);
    expect(correctedNow().toISOString()).toBe("2030-06-01T11:58:30.000Z");
  });

  it("no offset known: the device's own clock", () => {
    vi.useFakeTimers({ now: new Date("2027-03-01T12:00:00.000Z") });
    expect(deviceToday()).toBe("2027-03-01");
  });
});

describe("every screen reads today through deviceToday()", () => {
  const SRC = join(import.meta.dirname, "..");
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) return files(path);
      return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
    });

  it("no source file but data/today.ts calls todayIn() itself", () => {
    // Otherwise EXPO_PUBLIC_POCKET_TODAY pins part of the app only: an
    // expense was dated by the device clock and listed under Hier.
    const offenders = files(SRC)
      .filter((path) => !path.endsWith(join("data", "today.ts")))
      .filter((path) => /\btodayIn\(/.test(readFileSync(path, "utf8")))
      .map((path) => path.slice(SRC.length + 1));
    expect(offenders).toEqual([]);
  });
});
