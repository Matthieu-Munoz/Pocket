import { describe, expect, it } from "vitest";
import { checkFits, segmentsFit } from "../system/segment-fit";
import { typeRowWidth } from "./type-row";

/** _Dépense_, _Revenu_, _Virement_ at `labelLarge`, rounded up to a pixel. */
const LABELS = [60, 50.5, 63];

describe("Add's type row (G-25)", () => {
  it.each([411.4, 412, 448])("the chosen type has its check at %s dp", (w) => {
    for (const label of LABELS)
      expect(checkFits(typeRowWidth(w), 3, label)).toBe(true);
  });

  it("at 360 dp the labels still fit one row, without the check", () => {
    expect(segmentsFit(typeRowWidth(360), LABELS)).toBe(true);
    expect(checkFits(typeRowWidth(360), 3, LABELS[2])).toBe(false);
  });
});
