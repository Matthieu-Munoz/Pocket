import { describe, expect, it } from "vitest";
import { barGeometry, heroChange, localWriteKey, rollColumns } from "./visuals";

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

describe("rollColumns", () => {
  it("rolls each digit from the old value, right-aligned, rightmost first", () => {
    const cols = rollColumns("785,65 €", "743,15 €");
    const digits = cols.filter((c) => c.to !== null);
    expect(digits.map((c) => [c.from, c.to])).toEqual([
      [7, 7],
      [8, 4],
      [5, 3],
      [6, 1],
      [5, 5],
    ]);
    // Rightmost digit first.
    expect(digits.map((c) => c.order)).toEqual([4, 3, 2, 1, 0]);
    expect(cols.map((c) => c.char).join("")).toBe("743,15 €");
  });

  it("brings a new leading digit in from 0", () => {
    const cols = rollColumns("99,00 €", "100,00 €");
    expect(cols[0]).toMatchObject({ char: "1", from: 0, to: 1 });
  });

  it("keeps signs, separators and the euro still", () => {
    const cols = rollColumns("1 000,00 €", "−48,00 €");
    expect(cols.find((c) => c.char === "−")?.to).toBeNull();
    expect(cols.find((c) => c.char === "€")?.to).toBeNull();
  });
});

describe("heroChange", () => {
  const base = { month: "2026-12", amount: 78565, key: "a" };

  it("does nothing when the figure didn't move", () => {
    expect(heroChange(base, { ...base, key: "b" })).toBe("none");
  });

  it("rolls after a write made on the phone", () => {
    expect(heroChange(base, { ...base, amount: 74315, key: "b" })).toBe("roll");
  });

  it("cross-fades when a sync moved it", () => {
    expect(heroChange(base, { ...base, amount: 74315 })).toBe("fade");
  });

  it("cross-fades between months", () => {
    expect(
      heroChange(base, { month: "2027-01", amount: 58235, key: "b" }),
    ).toBe("fade");
  });

  it("does nothing on the first figure", () => {
    expect(heroChange(null, base)).toBe("none");
  });
});

describe("localWriteKey", () => {
  it("changes when a write is queued, not when the server's rows change", () => {
    const tx = (id: string, updatedAt = "t1") => ({
      id,
      updatedAt,
      deletedAt: null,
    });
    const a = localWriteKey({
      transactions: [tx("s1")],
      delivery: { s1: "sent" },
    });
    const sync = localWriteKey({
      transactions: [tx("s1"), tx("s2")],
      delivery: { s1: "sent", s2: "sent" },
    });
    const queued = localWriteKey({
      transactions: [tx("s1"), tx("q1")],
      delivery: { s1: "sent", q1: "queued" },
    });
    expect(sync).toBe(a);
    expect(queued).not.toBe(a);
  });
});
