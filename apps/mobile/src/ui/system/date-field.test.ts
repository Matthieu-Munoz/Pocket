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
  it.each(["2027-01-01", "2028-02-29", "2026-03-08", "2026-10-25"])(
    "keeps %s selectable when Expo reads the bound as a local day",
    (iso) => {
      const end = pickerBound(iso as IsoDate);
      expect([end.getFullYear(), end.getMonth() + 1, end.getDate()]).toEqual(
        iso.split("-").map(Number),
      );
    },
  );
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
