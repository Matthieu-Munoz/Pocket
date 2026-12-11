// A pinned "today" for tests and the emulator (phase 3 plan § Decisions).
import { describe, expect, it } from "vitest";
import { serverToday, todayOverride } from "./today";

// 9 December 2026, 23:30 UTC: already the 10th in Paris.
const lateEvening = new Date("2026-12-09T23:30:00Z");

describe("serverToday", () => {
  it("is today in Europe/Paris without an override", () => {
    expect(serverToday(lateEvening, {})).toBe("2026-12-10");
    expect(serverToday(lateEvening, { NODE_ENV: "production" })).toBe(
      "2026-12-10",
    );
  });

  it("honours POCKET_TODAY outside production", () => {
    expect(
      serverToday(lateEvening, {
        POCKET_TODAY: "2026-12-10",
        NODE_ENV: "development",
      }),
    ).toBe("2026-12-10");
    expect(serverToday(lateEvening, { POCKET_TODAY: "2027-01-04" })).toBe(
      "2027-01-04",
    );
  });

  it("treats an empty POCKET_TODAY as unset", () => {
    expect(todayOverride({ POCKET_TODAY: "" })).toBeNull();
  });

  it("refuses a malformed date", () => {
    expect(() => todayOverride({ POCKET_TODAY: "10/12/2026" })).toThrow(
      /POCKET_TODAY/,
    );
    expect(() => todayOverride({ POCKET_TODAY: "2026-02-30" })).toThrow(
      /POCKET_TODAY/,
    );
  });

  it("refuses an override in production", () => {
    expect(() =>
      todayOverride({ POCKET_TODAY: "2026-12-10", NODE_ENV: "production" }),
    ).toThrow(/production/);
    expect(() =>
      serverToday(lateEvening, {
        POCKET_TODAY: "2026-12-10",
        NODE_ENV: "production",
      }),
    ).toThrow(/production/);
  });

  it("honours POCKET_TODAY in the E2E suite's production server only", () => {
    expect(
      todayOverride({
        POCKET_TODAY: "2026-12-10",
        NODE_ENV: "production",
        POCKET_E2E: "1",
      }),
    ).toBe("2026-12-10");
    expect(() =>
      todayOverride({
        POCKET_TODAY: "2026-12-10",
        NODE_ENV: "production",
        POCKET_E2E: "true",
      }),
    ).toThrow(/production/);
  });
});
