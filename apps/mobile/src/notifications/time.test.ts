// A reminder's time to and from the Compose time picker, which works in the
// phone's own zone: only the hour and the minute pass, never an instant.
import { afterEach, describe, expect, it, vi } from "vitest";
import { pickerInitial, timeFromPicker } from "./time";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the time picker's values", () => {
  it("opens on the stored time and reads back the one picked", () => {
    const start = new Date(pickerInitial("20:30"));
    expect([start.getHours(), start.getMinutes()]).toEqual([20, 30]);
    expect(timeFromPicker(new Date(2026, 11, 13, 7, 5))).toBe("07:05");
    expect(timeFromPicker(new Date(2026, 11, 13, 0, 0))).toBe("00:00");
  });

  it("whatever the phone's zone", () => {
    vi.stubEnv("TZ", "Asia/Tokyo");
    const start = new Date(pickerInitial("19:00"));
    expect([start.getHours(), start.getMinutes()]).toEqual([19, 0]);
    expect(timeFromPicker(start)).toBe("19:00");
  });
});
