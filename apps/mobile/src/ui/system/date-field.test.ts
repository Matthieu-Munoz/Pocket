import type { IsoDate } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { dateFieldText, isoFromPicker, pickerBound } from "./date-field";

describe("isoFromPicker", () => {
  it("reads the picker's UTC midnight as the civil date", () => {
    expect(isoFromPicker(new Date(Date.UTC(2026, 11, 10)))).toBe("2026-12-10");
    expect(isoFromPicker(new Date(Date.UTC(2027, 0, 1)))).toBe("2027-01-01");
  });
});

describe("pickerBound", () => {
  it("gives the picker the last selectable day at UTC midnight", () => {
    expect(pickerBound("2026-12-10" as IsoDate).getTime()).toBe(
      Date.UTC(2026, 11, 10),
    );
  });
});

describe("dateFieldText", () => {
  it("writes the day and the month, the year only when it isn't the current one", () => {
    expect(dateFieldText("2026-12-10" as IsoDate, 2026)).toBe("10 décembre");
    expect(dateFieldText("2026-12-01" as IsoDate, 2027)).toBe(
      "1er décembre 2026",
    );
  });
});
