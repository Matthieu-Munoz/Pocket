import { describe, expect, it } from "vitest";
import { heroChange, rollColumns } from "./roll";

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
