// Plan's pocket names each part of its bar (RC29, AP-04, AP-11): under the
// bar at the lock's caption size, on the lock's lines, never broken inside a
// word; from 130 % (or when a caption can't be drawn) a legend under the
// bar instead. Every non-zero part is named once, at 100 % and at 200 %.
import type { PlanSlice } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { splitCaptions } from "./split-captions";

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
  s.kind === "legend"
    ? s.items.map((i) => i.kind)
    : s.captions.map((c) => c.kind);

describe("splitCaptions", () => {
  it("at 100 % names all four parts under the bar, Épargne included", () => {
    const s = splitCaptions(WORLD, 1);
    expect(s.kind).toBe("captions");
    expect(named(s)).toEqual(["bill", "spending", "savings", "margin"]);
  });

  it("sets the lock's lines: a third of the bar or less on two, never a word cut", () => {
    const s = splitCaptions(WORLD, 1);
    if (s.kind !== "captions") throw new Error();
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
    const s = splitCaptions(WORLD, 1);
    if (s.kind !== "captions") throw new Error();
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
      1,
    );
    if (s.kind !== "captions") throw new Error();
    expect(s.captions[0]?.lines).toEqual(["À date", "fixe"]);
    expect(s.captions[1]?.lines).toEqual(["Au fil du mois"]);
  });

  it("at 200 % is a legend: every part once, on one line each", () => {
    const s = splitCaptions(WORLD, 2);
    expect(s.kind).toBe("legend");
    expect(named(s)).toEqual(["bill", "spending", "savings", "margin"]);
  });

  it("a part too narrow for its caption turns the captions into the legend", () => {
    const s = splitCaptions(
      slices([
        ["bill", 80],
        ["spending", 5],
        ["savings", 5],
        ["margin", 10],
      ]),
      1,
    );
    expect(s.kind).toBe("legend");
    expect(named(s)).toEqual(["bill", "spending", "savings", "margin"]);
  });
});
