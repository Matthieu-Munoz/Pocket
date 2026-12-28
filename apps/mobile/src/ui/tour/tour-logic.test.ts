import {
  TOUR_END,
  TOUR_LINES,
  TOUR_START,
  type TourAction,
  type TourState,
  tourReducer,
} from "@pocket/shared";
import { expect, it } from "vitest";
import {
  noteKey,
  priceAt,
  ratioAt,
  tourFoot,
  tourReplayed,
  triesMade,
} from "./tour-logic";

const play = (...actions: TourAction[]): TourState =>
  actions.reduce(tourReducer, TOUR_START);
const next: TourAction = { type: "next" };
const planned = TOUR_LINES.map(
  ({ key }): TourAction => ({ type: "plan", line: key }),
);
const spend: TourAction = { type: "spend", line: "courses", amount: 2_400 };

it("a tour is a replay when asked for, and once setup began", () => {
  const fresh = { step: "start-day", doneAt: null } as const;
  expect(tourReplayed(fresh, { again: false })).toBe(false);
  expect(tourReplayed(fresh, { again: true })).toBe(true);
  expect(
    tourReplayed({ step: "accounts", doneAt: null }, { again: false }),
  ).toBe(true);
  expect(
    tourReplayed(
      { step: null, doneAt: "2026-12-10T10:00:00.000Z" },
      { again: false },
    ),
  ).toBe(true);
});

it("the bottom holds what the gesture needs, and Continuer once it is made", () => {
  const two = play({ type: "pay" }, next, ...planned);
  const three = tourReducer(two, next);
  const four = play({ type: "pay" }, next, ...planned, next, spend, next);
  expect(tourFoot(TOUR_START, false)).toBe("none");
  expect(tourFoot(play({ type: "pay" }), false)).toBe("continue");
  expect(tourFoot(two, true)).toBe("none");
  expect(tourFoot(two, false)).toBe("continue");
  expect(tourFoot(three, false)).toBe("add");
  expect(tourFoot(four, false)).toBe("test");
  expect(tourFoot({ ...TOUR_START, gesture: TOUR_END }, false)).toBe("end");
});

it("a gesture made counts its feature as tried, not one left halfway", () => {
  expect(triesMade(TOUR_START)).toEqual([]);
  expect(triesMade(play({ type: "pay" }, next, ...planned.slice(1)))).toEqual(
    [],
  );
  expect(triesMade(play({ type: "pay" }, next, ...planned))).toEqual(["lines"]);
  expect(triesMade({ ...TOUR_START, gesture: TOUR_END })).toEqual([
    "lines",
    "expense",
    "test",
    "upcoming",
  ]);
});

it("a finger is somewhere across, never outside", () => {
  expect([-5, 0, 50, 200, 400].map((x) => ratioAt(x, 200))).toEqual([
    0, 0, 0.25, 1, 1,
  ]);
  expect(ratioAt(10, 0)).toBe(0);
});

it("the price goes by tens of euros, from 20 to 1 200", () => {
  expect([0, 0.5, 1].map(priceAt)).toEqual([2_000, 61_000, 120_000]);
  expect(priceAt(0.0851)).toBe(12_000);
});

it("the example's amount stops at four digits; a refused key changes nothing", () => {
  const typed = (...keys: Parameters<typeof noteKey>[1][]) =>
    keys.reduce(noteKey, "");
  expect(typed("2", "4")).toBe("24");
  expect(typed("1", "2", "3", "4", "5")).toBe("1234");
  expect(typed("1", "2", "3", "4", ",", "5", "0", "9")).toBe("1234,50");
  expect(typed("2", ",", "back", "back", "back")).toBe("");
  expect(typed("2", "4", "clear")).toBe("");
});
