// D16.1: Activité's _Par ligne_ bar, finished as the lock's cut.
import type { ActivitySegment } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { barCut, barParts, cutSkew, partInsets, showsIcon } from "./pocket-bar";

const part = (key: string, share: number, line = true) =>
  ({
    key,
    name: key,
    amount: Math.round(share * 10_000),
    group: line ? { id: key, color: "abricot", icon: "local_bar" } : null,
    share,
  }) as unknown as ActivitySegment;

describe("barParts", () => {
  it("closes the bar on Hors plan, after the lines largest first (FA-02)", () => {
    const parts = barParts([
      part("Sorties", 0.5),
      part("unplanned", 0.2, false),
      part("Courses", 0.2),
      part("Animaux", 0.1),
    ]);
    expect(parts.map((p) => p.key)).toEqual([
      "Sorties",
      "Courses",
      "Animaux",
      "unplanned",
    ]);
  });

  it("draws nothing for a part with no share", () => {
    expect(barParts([part("Sorties", 1), part("Cadeaux", 0)])).toHaveLength(1);
  });
});

describe("the cut (FA-03)", () => {
  it("leans 4dp across the bar and leaves 3dp gaps, at least 12dp a part", () => {
    expect(barCut).toEqual({ slant: 4, gap: 3, least: 12, iconRoom: 6 });
    const lean = Number.parseFloat(cutSkew(48));
    expect(Math.tan((-lean * Math.PI) / 180) * 48).toBeCloseTo(4, 5);
  });

  it("brings inner sides in by half the gap, so the slanted gap is a parallel strip", () => {
    const [a, b] = [partInsets(0, 3), partInsets(1, 3)];
    // a's right side and b's left side, top and bottom, around their shared
    // edge at 0: the skew moves the top by +2 and the bottom by -2.
    const aTop = -a.right + barCut.slant / 2;
    const aBottom = -a.right - barCut.slant / 2;
    const bTop = b.left + barCut.slant / 2;
    const bBottom = b.left - barCut.slant / 2;
    expect(bTop - aTop).toBe(3);
    expect(bBottom - aBottom).toBe(3);
  });

  it("runs the bar's ends out, for its rounded corners to cut them straight", () => {
    expect(partInsets(0, 3).left).toBe(-4);
    expect(partInsets(2, 3).right).toBe(-4);
    expect(partInsets(0, 1)).toEqual({ left: -4, right: -4 });
  });
});

describe("before Hors plan (FX-13)", () => {
  it("keeps the slant and the full gap at the top, as web", () => {
    const { left, right } = partInsets(2, 4, true);
    expect(left).toBe(partInsets(2, 4).left);
    // The slant leans half its width past the inset at the top; the tile's
    // own side stands half a gap in from the same edge.
    expect(right - barCut.slant / 2 + barCut.gap / 2).toBe(barCut.gap);
  });
});

describe("showsIcon (FA-04)", () => {
  it("shows a 20dp icon only with 6dp on each side", () => {
    expect(showsIcon(31.9)).toBe(false);
    expect(showsIcon(32)).toBe(true);
    expect(showsIcon(12)).toBe(false);
  });
});
