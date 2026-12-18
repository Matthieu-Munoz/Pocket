import { describe, expect, it } from "vitest";
import { LABEL_GAP, labelLines, placeLabels } from "./split-labels";

describe("labelLines (FZ-01, the lock's rule)", () => {
  it("writes a part over 34 % on one line, a narrower one in two", () => {
    expect(labelLines("bill", "À date fixe", 0.45).lines).toEqual([
      "À date fixe",
    ]);
    expect(labelLines("bill", "À date fixe", 0.3).lines).toEqual([
      "À date",
      "fixe",
    ]);
    expect(labelLines("spending", "Au fil du mois", 0.2).lines).toEqual([
      "Au fil",
      "du mois",
    ]);
    expect(labelLines("savings", "Épargne", 0.05).lines).toEqual(["Épargne"]);
  });

  it("hides a line part's name under 13 %, never Épargne's, and Marge's up to 14 %", () => {
    expect(labelLines("bill", "À date fixe", 0.12).shown).toBe(false);
    expect(labelLines("spending", "Au fil du mois", 0.13).shown).toBe(true);
    expect(labelLines("savings", "Épargne", 0.02).shown).toBe(true);
    expect(labelLines("margin", "Marge", 0.14).shown).toBe(false);
    expect(labelLines("margin", "Marge", 0.15).shown).toBe(true);
  });
});

// Plan's stress pocket at 390: a 318px bar, Épargne and Marge thin.
const bar = 318;
const fixe = { kind: "bill", start: 0, width: 141, label: 88, shown: true };
const fil = {
  kind: "spending",
  start: 144,
  width: 108,
  label: 50,
  shown: true,
};
const epargne = {
  kind: "savings",
  start: 255,
  width: 39,
  label: 56,
  shown: true,
};
const marge = {
  kind: "margin",
  start: 297,
  width: 21,
  label: 40,
  shown: false,
};

describe("placeLabels (FZ-01)", () => {
  it("keeps every name on one row, under its part, the last at the bar's end", () => {
    const places = placeLabels(
      [fixe, fil, { ...marge, start: 258, width: 60, shown: true }] as never,
      bar,
    );
    expect(places).toEqual([
      { shift: 0, hidden: false },
      { shift: 0, hidden: false },
      { shift: 0, hidden: false },
    ]);
  });

  it("draws a name back so it never runs past the bar's end", () => {
    const places = placeLabels(
      [fixe, fil, { ...epargne, start: 290, width: 20 }, marge] as never,
      bar,
    );
    expect(places[2]).toEqual({ shift: 318 - 56 - 290, hidden: false });
  });

  it("hides the lesser of two names that would still run into each other", () => {
    // Épargne's name runs under Marge's: Marge stays.
    const places = placeLabels(
      [
        fixe,
        fil,
        epargne,
        { ...marge, start: 270, width: 48, shown: true },
      ] as never,
      bar,
    );
    expect(places.map((p) => p.hidden)).toEqual([false, false, true, false]);
    // Names a gap apart both stay.
    const apart = placeLabels(
      [
        { ...fixe, width: 100, label: 100 - LABEL_GAP },
        { ...fil, start: 100, label: 40 },
      ] as never,
      bar,
    );
    expect(apart.map((p) => p.hidden)).toEqual([false, false]);
  });

  it("keeps a name hidden by the lock's rule hidden, and out of the way", () => {
    const places = placeLabels([fixe, fil, epargne, marge] as never, bar);
    expect(places.map((p) => p.hidden)).toEqual([false, false, false, true]);
  });
});
