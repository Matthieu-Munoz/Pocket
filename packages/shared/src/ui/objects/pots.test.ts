// The pots as small pockets filled to their goal (pocket-objects.md § Filled
// pocket).
import { describe, expect, it } from "vitest";
import type { Id } from "../../domain/primitives";
import { type ObjectPot, potsView } from "./pots";

const plain = (s: string | null | undefined) =>
  s?.replace(/[  ]/g, " ") ?? null;
let made = 0;
const pot = (over: Partial<ObjectPot> = {}): ObjectPot => ({
  id: `0193a5b2-7c00-7000-8000-${String(++made).padStart(12, "0")}` as Id,
  name: "Voyage",
  icon: "flight",
  color: "mimosa",
  balance: 180000,
  goal: 300000,
  ...over,
});
const one = (over: Partial<ObjectPot>) => {
  const [view] = potsView([pot(over)]).pots;
  if (!view) throw new Error("no pot");
  return {
    ...view,
    amount: plain(view.amount),
    goal: plain(view.goal),
    spoken: plain(view.spoken),
  };
};

describe("a filled pocket", () => {
  it("filled to what it holds of its goal", () => {
    expect(one({})).toMatchObject({
      name: "Voyage",
      icon: "flight",
      color: "mimosa",
      amount: "1 800 €",
      goal: "sur 3 000 €",
      level: 0.6,
      spoken: "Voyage, 1800 euros sur 3000 euros",
    });
  });

  it("no goal: full", () => {
    expect(one({ goal: null })).toMatchObject({
      goal: "sans objectif",
      level: 1,
      spoken: "Voyage, 1800 euros, sans objectif",
    });
  });

  it("goal reached, or passed: full", () => {
    for (const balance of [300000, 310000]) {
      expect(one({ balance })).toMatchObject({
        goal: "objectif atteint",
        level: 1,
      });
    }
    expect(one({ balance: 300000 }).spoken).toBe(
      "Voyage, 3000 euros, objectif atteint",
    );
  });

  it("empty: no fill, with or without a goal", () => {
    expect(one({ balance: 0 })).toMatchObject({
      amount: "0 €",
      goal: "sur 3 000 €",
      level: 0,
    });
    expect(one({ balance: 0, goal: null })).toMatchObject({
      level: 0,
      goal: "sans objectif",
    });
    expect(one({ balance: -100 }).level).toBe(0);
  });

  it("no later level on Home", () => {
    expect(one({}).laterLevel).toBeUndefined();
  });
});

describe("the list", () => {
  const some = (n: number) =>
    potsView(Array.from({ length: n }, (_, i) => pot({ name: `P${i}` })));

  it("six at most, in the order given, then the link to all of them", () => {
    expect(some(6).all).toBeNull();
    const nine = some(9);
    expect(nine.pots.map((p) => p.name)).toEqual([
      "P0",
      "P1",
      "P2",
      "P3",
      "P4",
      "P5",
    ]);
    expect(nine.all).toBe("Toutes les poches (9)");
    expect(some(0)).toEqual({ pots: [], all: null });
  });
});
