import type { IsoDate } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  dateFieldSpoken,
  dateFieldText,
  isoFromPicker,
  pickerBound,
} from "./date-field";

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

describe("dateFieldText (03-typography § Dates and time, forms: R24)", () => {
  it("shows the date as dd/mm/yyyy", () => {
    expect(dateFieldText("2026-12-07" as IsoDate)).toBe("07/12/2026");
    expect(dateFieldText("2027-01-01" as IsoDate)).toBe("01/01/2027");
  });
});

describe("dateFieldSpoken (what TalkBack says for the field's value)", () => {
  it("says the date in words, 1er for the first", () => {
    expect(dateFieldSpoken("2026-12-07" as IsoDate)).toBe("7 décembre 2026");
    expect(dateFieldSpoken("2027-01-01" as IsoDate)).toBe("1er janvier 2027");
  });
});
