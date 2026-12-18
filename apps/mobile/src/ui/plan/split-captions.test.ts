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

  it("never a legend: at 200 % or with a sliver, every part keeps its caption (hidden by the lock's rule, not dropped)", () => {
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

// FZ-01: one row, under each part; the lock hides narrow parts' captions and
// an overlap hides the lower priority.
describe("placeCaptions", () => {
  const GAP = 3;
  const cap = (
    kind: PlanSlice["kind"],
    start: number,
    end: number,
    align: "left" | "right" = "left",
    hidden = false,
  ): SplitCaption => ({ kind, lines: [kind], start, end, align, hidden });

  it("captions that fit stay at their part's start on one row, Marge at the end", () => {
    const at = placeCaptions(
      [
        cap("bill", 0, 0.38),
        cap("spending", 0.38, 0.69),
        cap("margin", 0.69, 1, "right"),
      ],
      320,
      { bill: 60, spending: 70, margin: 40 },
      GAP,
    );
    expect(at).toEqual([
      { left: 0, row: 0, hidden: false },
      // 0.38 of what the gaps and the least widths leave, past one of each.
      {
        left: expect.closeTo(0.38 * (320 - 5 * GAP) + 2 * GAP, 5),
        row: 0,
        hidden: false,
      },
      { left: 280, row: 0, hidden: false },
    ]);
  });

  it("a caption the lock hides stays hidden", () => {
    const at = placeCaptions(
      [cap("bill", 0, 0.9), cap("spending", 0.9, 1, "left", true)],
      200,
      { bill: 40, spending: 40 },
      GAP,
    );
    expect(at.map((a) => a.hidden)).toEqual([false, true]);
  });

  it("on an overlap the lower priority hides: Marge over Épargne, À date fixe over Au fil du mois", () => {
    const at = placeCaptions(
      [
        cap("bill", 0, 0.2),
        cap("spending", 0.2, 0.5),
        cap("savings", 0.8, 0.9),
        cap("margin", 0.9, 1, "right"),
      ],
      200,
      { bill: 60, spending: 60, savings: 50, margin: 40 },
      GAP,
    );
    expect(at.map((a) => a.hidden)).toEqual([false, true, true, false]);
    expect(at.every((a) => a.row === 0)).toBe(true);
  });

  it("stays inside the bar", () => {
    const [a] = placeCaptions(
      [cap("savings", 0.95, 1)],
      100,
      { savings: 50 },
      GAP,
    );
    expect(a?.left).toBe(50);
  });
});
