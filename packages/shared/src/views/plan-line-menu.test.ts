import { describe, expect, it } from "vitest";
import type { Line } from "../domain/lines";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { plannedAmount } from "../engine/schedule";
import { exampleWorld } from "../fixtures/example-world";
import { monthInputFor } from "./month-input";
import { lineMovePatches, lineNeighbour, monthActions } from "./plan-line-menu";
import { TestStore } from "./testing";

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

const line = (id: string, sortOrder: number) =>
  ({ id, groupId: "g", sortOrder }) as unknown as Line;

const order = (lines: Line[], patches: { id: string; sortOrder: number }[]) =>
  lines
    .map((l) => ({ ...l, ...patches.find((p) => p.id === l.id) }))
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((l) => l.id);

describe("moving a line among those drawn beside it (plan B3)", () => {
  const first = line("first", 0);
  const yearly = line("yearly", 1);
  const last = line("last", 2);
  const all = [first, yearly, last];
  /** The month doesn't show the yearly one. */
  const drawn = [first, last];

  it("steps past the line drawn next, not the hidden one between them", () => {
    expect(order(all, lineMovePatches(all, drawn, first, 1))).toEqual([
      "last",
      "yearly",
      "first",
    ]);
    expect(order(all, lineMovePatches(all, drawn, last, -1))).toEqual([
      "last",
      "yearly",
      "first",
    ]);
  });

  it("has nowhere to go at an edge, or when the month doesn't draw it", () => {
    expect(lineNeighbour(drawn, first, -1)).toBeNull();
    expect(lineNeighbour(drawn, last, 1)).toBeNull();
    expect(lineNeighbour(drawn, yearly, 1)).toBeNull();
    expect(lineMovePatches(all, drawn, last, 1)).toEqual([]);
  });

  it("numbers the group again when both hold one place", () => {
    const tied = [line("a", 3), line("b", 3), line("c", 3)];
    expect(
      order(tied, lineMovePatches(tied, tied, tied[0] as Line, 1)),
    ).toEqual(["b", "a", "c"]);
  });
});
