import { space } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { checkFits, contentFits, segmentsFit } from "../system/segment-fit";
import { typeRowTop, typeRowWidth } from "./type-row";

/** _Dépense_, _Revenu_, _Virement_ at `labelLarge`, rounded up to a pixel. */
const LABELS = [60, 50.5, 63];

describe("Add's type row (G-25)", () => {
  it.each([411.4, 412, 448])("the chosen type has its check at %s dp", (w) => {
    for (const label of LABELS)
      expect(checkFits(typeRowWidth(w), 3, label)).toBe(true);
  });

  it("at 360 dp the check stays, the segments sized to their content", () => {
    expect(segmentsFit(typeRowWidth(360), LABELS)).toBe(true);
    expect(checkFits(typeRowWidth(360), 3, LABELS[2])).toBe(false);
    expect(contentFits(typeRowWidth(360), LABELS)).toBe(true);
  });
});

describe("Add's type row at large text (AT-12)", () => {
  it("leaves air under the status bar once the types stack; none at 100 %", () => {
    expect(typeRowTop(1)).toBe(0);
    expect(typeRowTop(Math.fround(1.3))).toBe(space[2]);
    expect(typeRowTop(2)).toBe(space[2]);
  });
});
