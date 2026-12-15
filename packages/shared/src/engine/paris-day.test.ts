import { describe, expect, it } from "vitest";
import { parisDayOf } from "./paris-day";

describe("parisDayOf", () => {
  it("is the Paris day of the timestamp, winter and summer, asked again or not", () => {
    for (let i = 0; i < 2; i++) {
      expect(parisDayOf("2026-12-13T22:59:59.000Z")).toBe("2026-12-13");
      expect(parisDayOf("2026-12-13T23:00:00.000Z")).toBe("2026-12-14");
      expect(parisDayOf("2027-07-04T21:59:59.000Z")).toBe("2027-07-04");
      expect(parisDayOf("2027-07-04T22:00:00.000Z")).toBe("2027-07-05");
    }
  });
});
