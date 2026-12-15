import { formatMoney, NBSP } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  NNBSP,
  SEPARATOR_WIDEN_EM,
  separatorPieces,
  separatorSpacing,
} from "./separator";

// 03-typography § Money: U+202F under 0,15 em is widened on screen so a gap
// shows after a 1 too (audit R3); the string never changes.
describe("separatorPieces", () => {
  it("leaves an amount under a thousand whole", () => {
    expect(separatorPieces("785,65 €")).toEqual([
      { text: "785,65 €", widen: false },
    ]);
  });

  it("marks each thousands separator, and the pieces give back the string", () => {
    const text = formatMoney(123456789, { centsMode: "always" });
    const pieces = separatorPieces(text);
    expect(pieces.filter((p) => p.widen)).toEqual([
      { text: NNBSP, widen: true },
      { text: NNBSP, widen: true },
    ]);
    expect(pieces.map((p) => p.text).join("")).toBe(text);
    expect(pieces[0]).toEqual({ text: "1", widen: false });
  });

  it("never touches the no-break space before €", () => {
    const pieces = separatorPieces(
      formatMoney(180000, { centsMode: "always" }),
    );
    expect(pieces).toEqual([
      { text: "1", widen: false },
      { text: NNBSP, widen: true },
      { text: `800,00${NBSP}€`, widen: false },
    ]);
  });
});

describe("separatorSpacing", () => {
  it("adds the widening on top of the style's own letter spacing", () => {
    expect(separatorSpacing(36, 0)).toBeCloseTo(36 * SEPARATOR_WIDEN_EM);
    expect(separatorSpacing(12, 0.4)).toBeCloseTo(
      0.4 + 12 * SEPARATOR_WIDEN_EM,
    );
  });

  // U+202F's advance in each app font (hmtx, in em), measured 11 December
  // 2026 from apps/mobile/assets/fonts: every one is under 0,15 em.
  it.each([
    ["PocketText-Regular (bodySmall)", 0.1175],
    ["PocketNum-Medium (amount.body, small, caption)", 0.117],
    ["PocketNum-Pencil", 0.117],
    ["PocketNum-SemiBold (amount.display, title)", 0.109],
    ["PocketNum-PencilLarge", 0.1095],
  ])("brings %s's %d em to about 0,23 em", (_font, advance) => {
    const widened = advance + SEPARATOR_WIDEN_EM;
    expect(widened).toBeGreaterThanOrEqual(0.22);
    expect(widened).toBeLessThanOrEqual(0.24);
  });

  // The blank between a _1_ and the next digit: the separator, the _1_'s
  // right side bearing and the least left one of the ten digits (glyf and
  // hmtx, in em, measured 15 December 2026). Audit R3: 0,3 em at least.
  it.each([
    ["PocketText-Regular", 0.1175, 0.088, 0.027],
    ["PocketText-Medium", 0.117, 0.086, 0.021],
    ["PocketText-SemiBold", 0.116, 0.083, 0.016],
    ["PocketNum-Medium", 0.117, 0.086, 0.022],
    ["PocketNum-SemiBold", 0.109, 0.08, 0.02],
    ["PocketHero-SemiBold", 0.1065, 0.071, 0.007],
  ])("leaves 0,3 em after a 1 in %s", (_font, advance, bearing, next) => {
    expect(
      advance + bearing + next + SEPARATOR_WIDEN_EM,
    ).toBeGreaterThanOrEqual(0.3);
  });
});
