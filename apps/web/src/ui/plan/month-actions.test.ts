import {
  type IsoDate,
  type Line,
  type MonthKey,
  monthInputFor,
  plannedAmount,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { TestStore } from "@pocket/shared/views/testing";
import { describe, expect, it } from "vitest";
import { monthActions } from "./month-actions";

const DEC = "2026-12" as MonthKey;
const TODAY = "2026-12-10" as IsoDate;

const at = (month: MonthKey, closed = false) => {
  const input = monthInputFor(new TestStore(exampleWorld, TODAY).state, month);
  const line = (name: string) =>
    input.lines.find((l) => l.name === name) as Line;
  const actions = monthActions(input, { closed, current: DEC, today: TODAY });
  return { input, line, actions };
};

describe("Pas ce mois-ci in a line's menu", () => {
  it("is for a line the month plans and nothing has touched yet", () => {
    const { actions, line } = at("2027-01" as MonthKey);
    expect(actions.skip(line("Loyer"))).toBe(0);
    // Yearly, in July.
    expect(actions.skip(line("Assurance auto"))).toBeNull();
  });

  it("takes a weekly line's whole month away, not one week of it", () => {
    const { input, actions, line } = at("2027-01" as MonthKey);
    const courses = line("Courses");
    const amount = actions.skip(courses);
    expect(amount).toBeLessThan(0);
    expect(
      plannedAmount(courses, input.month, {
        ...input,
        overrides: [
          {
            ...(input.overrides[0] as (typeof input.overrides)[number]),
            lineId: courses.id,
            month: input.month,
            amount: amount as number,
          },
        ],
      }),
    ).toBe(0);
  });

  it("isn't offered once paid or spent from, nor for one payment of a purchase", () => {
    const { actions, line } = at(DEC);
    expect(actions.skip(line("Loyer"))).toBeNull();
    expect(actions.skip(line("Courses"))).toBeNull();
    const next = at("2027-01" as MonthKey);
    expect(
      next.actions.skip({ ...next.line("Loyer"), instalmentCount: 4 }),
    ).toBeNull();
  });
});

describe("Prendre sur une autre ligne in a line's menu", () => {
  it("is for any spending line the month plans, over or not", () => {
    const { actions, line } = at(DEC);
    expect(actions.takes(line("Carburant"))).toBe(true);
    expect(actions.over(line("Carburant"))).toBe(0);
    expect(actions.over(line("Sorties"))).toBe(2000);
    expect(actions.takes(line("Loyer"))).toBe(false);
  });
});

it("a closed month changes nothing", () => {
  const { actions, line } = at("2026-11" as MonthKey, true);
  expect(actions.skip(line("Loyer"))).toBeNull();
  expect(actions.takes(line("Carburant"))).toBe(false);
  expect(actions.over(line("Carburant"))).toBe(0);
});
