import { describe, expect, it } from "vitest";
import { LABEL_GAP, placeLabels } from "./split-labels";

// Plan's stress pocket at 390 (FV-01): a 318px bar, Épargne and Marge thin.
const bar = 318;
const fixe = { start: 0, width: 141, min: 38, max: 88 };
const fil = { start: 144, width: 108, min: 26, max: 98 };
const epargne = { start: 255, width: 39, min: 56, max: 56 };
const marge = { start: 297, width: 21, min: 46, max: 46 };

const end = (p?: { x: number; width: number }) => (p ? p.x + p.width : NaN);
const overlaps = (places: ReturnType<typeof placeLabels>) =>
  places.some((a, i) =>
    places.some(
      (b, j) =>
        i < j &&
        a.row === b.row &&
        a.x < b.x + b.width + LABEL_GAP &&
        b.x < a.x + a.width + LABEL_GAP,
    ),
  );

describe("placeLabels (FV-01)", () => {
  it("keeps every name under its part when each one fits", () => {
    const places = placeLabels(
      [fixe, fil, { ...marge, start: 258, width: 60 }],
      bar,
    );
    expect(places.map((p) => [p.row, p.inPart])).toEqual([
      [0, true],
      [0, true],
      [0, true],
    ]);
    // The last ends at the bar's end.
    expect(end(places[2])).toBe(bar);
  });

  it("never prints two names on the same x: a thin part's name moves to the row under it", () => {
    const places = placeLabels([fixe, fil, epargne, marge], bar);
    expect(overlaps(places)).toBe(false);
    // Épargne, wider than its part, steps down under its part; Marge, the
    // last, ends at the bar's end on the first row.
    expect(places[2]).toMatchObject({ row: 1, inPart: false });
    expect(places[2]?.x).toBeLessThanOrEqual(epargne.start);
    expect(places[3]).toMatchObject({ row: 0, x: bar - marge.max });
  });

  it("sends the last name down too when the row above is taken at the bar's end", () => {
    const wide = { ...fil, max: 108 };
    const places = placeLabels(
      [fixe, wide, { ...marge, width: 10, min: 70, max: 70 }],
      bar,
    );
    expect(overlaps(places)).toBe(false);
    expect(places[2]?.row).toBe(1);
    expect(end(places[2])).toBe(bar);
  });

  it("stacks more rows rather than overlap, and keeps every name inside the bar", () => {
    const thin = (start: number) => ({ start, width: 8, min: 60, max: 60 });
    const places = placeLabels(
      [fixe, thin(260), thin(272), thin(284), { ...marge, width: 20 }],
      bar,
    );
    expect(overlaps(places)).toBe(false);
    for (const p of places) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x + p.width).toBeLessThanOrEqual(bar);
    }
    expect(new Set(places.map((p) => p.row)).size).toBeGreaterThan(2);
  });
});
