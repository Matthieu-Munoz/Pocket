// Segmented buttons never ellipsize a label (10-accessibility § Text size and
// zoom). A selected segment whose label and check don't fit its equal share
// of the row drops the check (the selected fill and the radio's checked
// state still mark it); when a label doesn't fit its share even without the
// check, the segments stack (each on its own row, full width).
//
// Widths are Google Sans Flex Medium at `labelLarge` (14sp, 0.1 tracking),
// measured from the font: _Dépense_ 59.6, _Revenu_ 50.1, _Virement_ 62.6 at
// 100 %. Add's row beside the close button on a 360dp screen is 284dp (94.7
// a segment).
import { describe, expect, it } from "vitest";
import {
  checkFits,
  contentFits,
  SEGMENT_CHROME,
  SEGMENT_PADDING,
  segmentsFit,
} from "./segment-fit";

const add100 = [59.6, 50.1, 62.6];
const add115 = add100.map((w) => w * 1.15);

describe("segment chrome", () => {
  it("counts the padding and the borders beside a label", () => {
    // 12dp each side, 1.5dp borders.
    expect(SEGMENT_PADDING).toBe(27);
  });

  it("adds the check's slot and gap for a selected segment", () => {
    // An 18dp check and its 8dp gap.
    expect(SEGMENT_CHROME).toBe(53);
  });
});

describe("segmentsFit", () => {
  it("fits when every label fits the row's equal share", () => {
    // Plan's _Lignes_ / _À venir_ on a 328dp row at 100 %.
    expect(segmentsFit(328, [44, 56])).toBe(true);
  });

  it("fits Add's modes on a 360dp screen at 100 %, without the check", () => {
    expect(segmentsFit(284, add100)).toBe(true);
  });

  it("doesn't fit when one label is too wide for its share even alone", () => {
    // At 115 %, _Virement_ needs 72 + 27 of 94.7.
    expect(segmentsFit(284, add115)).toBe(false);
  });

  it("counts an option's own icon, which always keeps its slot", () => {
    expect(segmentsFit(284, add100, [false, false, true])).toBe(false);
  });

  it("is unknown until the row and every label are measured", () => {
    expect(segmentsFit(0, add100)).toBeNull();
    expect(segmentsFit(284, [58, undefined, 62])).toBeNull();
  });
});

describe("checkFits", () => {
  it("keeps the check when the label and the check fit the share", () => {
    expect(checkFits(328, 2, 44)).toBe(true);
  });

  it("drops it when they don't: Add's _Dépense_ on a 360dp screen", () => {
    expect(checkFits(284, 3, add100[0])).toBe(false);
    expect(checkFits(284, 3, add115[0])).toBe(false);
  });

  it("is unknown until measured", () => {
    expect(checkFits(0, 3, 59.6)).toBeNull();
    expect(checkFits(284, 3, undefined)).toBeNull();
  });
});

// G-25: sized to their content, Add's three types hold the chosen one's check
// on a 360dp screen: 172.3 of labels, 3 × 27 of padding, 26 of check = 279.3.
describe("contentFits", () => {
  it("fits Add's modes with the check at 100 % on a 360dp screen", () => {
    expect(contentFits(284, add100)).toBe(true);
    expect(contentFits(279, add100)).toBe(false);
  });

  it("doesn't fit them at 115 %", () => {
    expect(contentFits(284, add115)).toBe(false);
  });

  it("counts each option's own icon, where the check then goes", () => {
    expect(contentFits(305, [60, 50, 62], [false, false, true])).toBe(true);
    expect(contentFits(304, [60, 50, 62], [false, false, true])).toBe(false);
    // Every option has its icon: the check takes its place, no more room.
    expect(contentFits(331, [60, 50, 62], [true, true, true])).toBe(true);
  });

  it("is unknown until the row and every label are measured", () => {
    expect(contentFits(0, add100)).toBeNull();
    expect(contentFits(284, [58, undefined, 62])).toBeNull();
  });
});
