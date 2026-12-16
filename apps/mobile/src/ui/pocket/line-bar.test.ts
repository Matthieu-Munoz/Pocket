import { describe, expect, it } from "vitest";
import { barGeometry } from "./line-bar";

// pocket-components § Line progress: geometry of the bar in dp.
describe("barGeometry", () => {
  const W = 200;

  it("fills spent ÷ planned under plan, no mark, no stripes", () => {
    expect(barGeometry({ spent: 5000, planned: 8000, carried: 0 }, W)).toEqual({
      fill: 125,
      mark: null,
      stripesFrom: null,
      rollover: null,
    });
  });

  it("shows a 6dp dot for a tiny expense", () => {
    expect(
      barGeometry({ spent: 100, planned: 50000, carried: 0 }, W).fill,
    ).toBe(6);
  });

  it("draws nothing for nothing spent", () => {
    expect(barGeometry({ spent: 0, planned: 2500, carried: 0 }, W).fill).toBe(
      0,
    );
  });

  it("over plan: the track is the spent amount, mark at planned ÷ spent, stripes after it", () => {
    // Sorties: 80 € on 60 €.
    const g = barGeometry({ spent: 8000, planned: 6000, carried: 0 }, W);
    expect(g.mark).toBe(150);
    expect(g.fill).toBe(150);
    expect(g.stripesFrom).toBe(150);
  });

  it("keeps the mark at least 8dp from the start when there is a plan", () => {
    const g = barGeometry({ spent: 100000, planned: 1000, carried: 0 }, W);
    expect(g.mark).toBe(8);
  });

  it("zero plan, spent: all stripes, the mark at the very start", () => {
    const g = barGeometry({ spent: 3800, planned: 0, carried: 0 }, W);
    expect(g).toEqual({ fill: 0, mark: 0, stripesFrom: 0, rollover: null });
  });

  it("rollover: the marker at the plan before the carry", () => {
    // Cadeaux: 120 € + 30 € carried, 45 € spent.
    const g = barGeometry({ spent: 4500, planned: 15000, carried: 3000 }, W);
    expect(g.rollover).toBe(160);
    expect(g.fill).toBe(60);
  });
});
