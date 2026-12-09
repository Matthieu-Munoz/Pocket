// Segmented buttons never ellipsize a label (10-accessibility § Text size and
// zoom): when a label and the check don't fit their equal share of the row
// on one line, the segments stack (each on its own row, full width).
import { describe, expect, it } from "vitest";
import { SEGMENT_CHROME, segmentsFit } from "./segment-fit";

describe("segmentsFit", () => {
  it("counts the padding, the check's slot and the borders beside a label", () => {
    // 12dp each side, an 18dp check and its 8dp gap, 1.5dp borders.
    expect(SEGMENT_CHROME).toBe(53);
  });

  it("fits when every label and the check fit the row's equal share", () => {
    // Plan's _Lignes_ / _À venir_ on a 328dp row at 100 %.
    expect(segmentsFit(328, [44, 56])).toBe(true);
  });

  it("doesn't fit when one label is too wide for its share", () => {
    // Add's _Dépense_ / _Revenu_ / _Virement_ beside the close button on a
    // 360dp screen (284dp): 94.7dp each, _Virement_ needs 62 + 53.
    expect(segmentsFit(284, [58, 49, 62])).toBe(false);
  });

  it("is unknown until the row and every label are measured", () => {
    expect(segmentsFit(0, [58, 49, 62])).toBeNull();
    expect(segmentsFit(284, [58, undefined, 62])).toBeNull();
  });
});
