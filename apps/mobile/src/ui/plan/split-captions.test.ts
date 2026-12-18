// Plan's pocket names each part of its bar (RC29, AP-04, AP-11): under the
// bar at the lock's caption size, on the lock's lines, never broken inside a
// word. Never a dot legend (D16.13, FP-01): a caption that would touch its
// neighbour moves along the bar. Every non-zero part is named once.
import type { PlanSlice } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  placeCaptions,
  type SplitCaption,
  splitCaptions,
} from "./split-captions";

const slice = (kind: PlanSlice["kind"], amount: number): PlanSlice => ({
  kind,
  amount,
  ratio: 0,
  label:
    (
      {
        bill: "À date fixe",
        spending: "Au fil du mois",
        savings: "Épargne",
        margin: "Marge",
      } as Record<string, string>
    )[kind] ?? kind,
  spoken: kind,
});
function slices(parts: [PlanSlice["kind"], number][]): PlanSlice[] {
  const total = parts.reduce((s, [, n]) => s + n, 0);
  return parts.map(([k, n]) => ({ ...slice(k, n), ratio: n / total }));
}
// The example world's month: Épargne is 12,7 % of it (AP-11).
const WORLD = slices([
  ["bill", 98000],
  ["spending", 82000],
  ["savings", 32917],
  ["margin", 46083],
]);
const named = (s: ReturnType<typeof splitCaptions>) =>
  s.captions.map((c) => c.kind);

describe("splitCaptions", () => {
  it("at 100 % names all four parts under the bar, Épargne included", () => {
    const s = splitCaptions(WORLD);
    expect(s.kind).toBe("captions");
    expect(named(s)).toEqual(["bill", "spending", "savings", "margin"]);
  });

  it("sets the lock's lines: a third of the bar or less on two, never a word cut", () => {
    const s = splitCaptions(WORLD);
    expect(s.captions.map((c) => c.lines)).toEqual([
      ["À date fixe"],
      ["Au fil", "du mois"],
      ["Épargne"],
      ["Marge"],
    ]);
    for (const c of s.captions)
      for (const line of c.lines) expect(c.lines.join(" ")).toContain(line);
  });

  it("puts each caption at its part's start, Marge at the bar's end", () => {
    const s = splitCaptions(WORLD);
    expect(s.captions[0]?.start).toBe(0);
    expect(s.captions[1]?.start).toBeCloseTo(98000 / 259000);
    expect(s.captions.at(-1)?.align).toBe("right");
  });

  it("a part of a third or less reads on two lines, a wider one on one", () => {
    const s = splitCaptions(
      slices([
        ["bill", 30],
        ["spending", 50],
        ["margin", 20],
      ]),
    );
    expect(s.captions[0]?.lines).toEqual(["À date", "fixe"]);
    expect(s.captions[1]?.lines).toEqual(["Au fil du mois"]);
  });

  it("never a legend: at 200 % or with a sliver, every part keeps its caption", () => {
    const s = splitCaptions(
      slices([
        ["bill", 80],
        ["spending", 5],
        ["savings", 5],
        ["margin", 10],
      ]),
    );
    expect(s.kind).toBe("captions");
    expect(named(s)).toEqual(["bill", "spending", "savings", "margin"]);
    expect(s.captions[1]?.lines).toEqual(["Au fil", "du mois"]);
  });
});

// FV-01: a caption stays under its part. One that doesn't fit its part goes
// to a row under, still under its part; the last aligns to the bar's end.
// Two captions on one row never touch; nothing is dropped or run together.
describe("placeCaptions", () => {
  const GAP = 3;
  const cap = (
    kind: PlanSlice["kind"],
    start: number,
    end: number,
    align: "left" | "right" = "left",
  ): SplitCaption => ({ kind, lines: [kind], start, end, align });
  /** No two captions on a row share an x, a gap apart. */
  const apart = (
    at: { left: number; row: number }[],
    widths: number[],
    width: number,
  ) => {
    at.forEach((a, i) => {
      expect(a.left).toBeGreaterThanOrEqual(0);
      expect(a.left + (widths[i] ?? 0)).toBeLessThanOrEqual(width);
      at.forEach((b, j) => {
        if (j <= i || a.row !== b.row) return;
        const [l, r] = a.left < b.left ? [i, j] : [j, i];
        expect((at[l]?.left ?? 0) + (widths[l] ?? 0) + GAP).toBeLessThanOrEqual(
          at[r]?.left ?? 0,
        );
      });
    });
  };

  it("captions that each fit stay at their part's start on one row, Marge at the end", () => {
    const captions = [
      cap("bill", 0, 0.38),
      cap("spending", 0.38, 0.69),
      cap("margin", 0.69, 1, "right"),
    ];
    expect(
      placeCaptions(captions, 320, { bill: 60, spending: 70, margin: 40 }, GAP),
    ).toEqual([
      { left: 0, row: 0 },
      { left: 121.6, row: 0 },
      { left: 280, row: 0 },
    ]);
  });

  it("a thin Épargne goes under its part on a second row, never into Marge (FV-01)", () => {
    const captions = [
      cap("bill", 0, 0.44),
      cap("spending", 0.44, 0.78),
      cap("savings", 0.78, 0.91),
      cap("margin", 0.91, 1, "right"),
    ];
    const widths = { bill: 75, spending: 75, savings: 50, margin: 40 };
    const at = placeCaptions(captions, 296, widths, GAP);
    expect(at.map((a) => a.row)).toEqual([0, 0, 1, 0]);
    expect(at[2]?.left).toBeCloseTo(0.78 * 296);
    expect(at[3]?.left).toBe(256);
    apart(at, Object.values(widths), 296);
  });

  it("a caption wider than its part moves to the next row, under its part, inside the bar", () => {
    const at = placeCaptions(
      [cap("spending", 0.7, 0.95), cap("margin", 0.95, 1, "right")],
      200,
      { spending: 80, margin: 50 },
      GAP,
    );
    expect(at).toEqual([
      { left: 120, row: 1 },
      { left: 150, row: 0 },
    ]);
  });

  it("the last caption aligns to the bar's end, on the first row it doesn't touch", () => {
    expect(
      placeCaptions(
        [cap("bill", 0, 0.9), cap("margin", 0.9, 1, "right")],
        200,
        { bill: 40, margin: 60 },
        GAP,
      ),
    ).toEqual([
      { left: 0, row: 0 },
      { left: 140, row: 0 },
    ]);
    const [, last] = placeCaptions(
      [cap("bill", 0, 0.5), cap("savings", 0.89, 1)],
      288,
      { bill: 80, savings: 60 },
      GAP,
    );
    expect(last).toEqual({ left: 228, row: 0 });
    const [, end] = placeCaptions(
      [cap("bill", 0, 0.9), cap("margin", 0.9, 1, "right")],
      200,
      { bill: 170, margin: 60 },
      GAP,
    );
    expect(end).toEqual({ left: 140, row: 1 });
  });

  it("slivers at the end each keep a place of their own", () => {
    const captions = [
      cap("bill", 0, 0.7),
      cap("spending", 0.7, 0.8),
      cap("savings", 0.8, 0.9),
      cap("margin", 0.9, 1, "right"),
    ];
    const widths = { bill: 60, spending: 70, savings: 50, margin: 40 };
    const at = placeCaptions(captions, 300, widths, GAP);
    apart(at, Object.values(widths), 300);
    expect(at[0]).toEqual({ left: 0, row: 0 });
    expect(at[3]).toEqual({ left: 260, row: 0 });
  });
});
