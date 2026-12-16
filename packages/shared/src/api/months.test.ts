// Phase 3 contract changes (phase 3 plan § Decisions): a move from the hero
// has no target line, and move and skip answers carry what undo puts back.
import { describe, expect, it } from "vitest";
import { exampleIds } from "../fixtures/example-world";
import {
  dueSkipResponseSchema,
  leftToSpendSchema,
  planMoveRequestSchema,
  planMoveResponseSchema,
} from "./months";

const override = {
  id: "0192f0a0-0000-7000-8000-0000000000a1",
  lineId: exampleIds.lines.coiffeur,
  month: "2026-12",
  amount: 500,
  createdAt: "2026-12-10T10:00:00.000Z",
  updatedAt: "2026-12-10T10:00:00.000Z",
};

describe("planMove", () => {
  it("takes a target line, or null for a move from the hero", () => {
    const base = {
      month: "2026-12",
      fromLineId: exampleIds.lines.provision,
      amount: 2000,
    };
    expect(
      planMoveRequestSchema.safeParse({
        ...base,
        toLineId: exampleIds.lines.sorties,
      }).success,
    ).toBe(true);
    expect(
      planMoveRequestSchema.safeParse({ ...base, toLineId: null }).success,
    ).toBe(true);
    expect(planMoveRequestSchema.safeParse(base).success).toBe(false);
  });

  it("answers the overrides and each touched line's previous override", () => {
    const answer = {
      overrides: [override],
      previous: [
        { lineId: exampleIds.lines.coiffeur, month: "2026-12", amount: null },
        { lineId: exampleIds.lines.sorties, month: "2026-12", amount: 7000 },
      ],
    };
    expect(planMoveResponseSchema.parse(answer)).toEqual(answer);
    expect(
      planMoveResponseSchema.safeParse({ overrides: [override] }).success,
    ).toBe(false);
  });
});

describe("dueSkip", () => {
  it("answers the override and the previous amount (null: none)", () => {
    const skipped = { ...override, amount: 0 };
    expect(
      dueSkipResponseSchema.parse({ override: skipped, previous: null }),
    ).toEqual({ override: skipped, previous: null });
    expect(
      dueSkipResponseSchema.parse({ override: skipped, previous: 2917 })
        .previous,
    ).toBe(2917);
    expect(dueSkipResponseSchema.safeParse({ override: skipped }).success).toBe(
      false,
    );
  });
});

describe("leftToSpend", () => {
  it("carries the before-Pocket part of spent (_Dont avant Pocket_)", () => {
    const figures = {
      expectedIncome: 258000,
      carriedIn: 1800,
      committed: 151765,
      spent: 29470,
      beforePocketSpent: 0,
      leftToSpend: 78565,
      forecast: 50785,
      perDay: 1953,
      leftThisWeek: 7813,
      daysLeft: 26,
      daysLeftInWeek: 4,
    };
    expect(leftToSpendSchema.parse(figures)).toEqual(figures);
    const { beforePocketSpent: _, ...without } = figures;
    expect(leftToSpendSchema.safeParse(without).success).toBe(false);
    const { forecast: _forecast, ...noForecast } = figures;
    expect(leftToSpendSchema.safeParse(noForecast).success).toBe(false);
  });
});
