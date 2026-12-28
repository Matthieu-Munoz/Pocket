import {
  TOUR_START,
  type TourAction,
  type TourState,
  tourReducer,
} from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  monthAt,
  noteKey,
  strokeAt,
  tourFoot,
  tourMode,
  triesMade,
} from "./tour-logic";

const played = (...actions: TourAction[]): TourState =>
  actions.reduce(tourReducer, TOUR_START);
const paid = played({ type: "pay" });
const LINES = ["loyer", "courses", "sorties", "voyage"] as const;
const planned: TourAction[] = [
  { type: "pay" },
  { type: "next" },
  ...LINES.map((line) => ({ type: "plan", line }) as const),
];

describe("who the tour's page is for", () => {
  const begun = { step: "accounts", doneAt: null } as const;
  const fresh = { step: "start-day", doneAt: null } as const;
  const at = { tour: false, later: false, again: false };

  it("a new Pocket plays it once, then goes to setup, a reload after the end too", () => {
    expect(tourMode(fresh, at)).toBe("first");
    expect(tourMode(fresh, { ...at, tour: true })).toBe("setup");
  });

  it("a Pocket whose setup is begun or done replays it", () => {
    expect(tourMode(begun, at)).toBe("replay");
    expect(
      tourMode({ step: "already", doneAt: "2026-12-10T08:00:00.000Z" }, at),
    ).toBe("replay");
  });

  it("after Plus tard, Découvrir can play it again before setup", () => {
    expect(tourMode(fresh, { tour: true, later: true, again: true })).toBe(
      "replay",
    );
    expect(tourMode(fresh, { tour: true, later: true, again: false })).toBe(
      "first",
    );
  });
});

describe("the bottom of the page", () => {
  it("has nothing to press before the pay is in, then Continuer", () => {
    expect(tourFoot(TOUR_START, false)).toBe("none");
    expect(tourFoot(paid, false)).toBe("continue");
  });

  it("waits for the last colour to be in before Continuer", () => {
    expect(tourFoot(played(...planned), true)).toBe("none");
    expect(tourFoot(played(...planned), false)).toBe("continue");
  });

  it("offers Add for the expense and the test, and the two exits at the end", () => {
    const expense = played(...planned, { type: "next" });
    expect(tourFoot(expense, false)).toBe("add");
    const test = [
      { type: "spend", line: "courses", amount: 2_400 },
      { type: "next" },
    ] as const;
    expect(tourFoot(played(...planned, { type: "next" }, ...test), false)).toBe(
      "test",
    );
    expect(tourFoot({ ...TOUR_START, gesture: 5 }, false)).toBe("end");
  });
});

it("what was made counts as tried, and nothing that was only shown", () => {
  expect(triesMade(TOUR_START)).toEqual([]);
  expect(triesMade(paid)).toEqual([]);
  expect(triesMade(played(...planned.slice(0, 4)))).toEqual([]);
  expect(triesMade(played(...planned))).toEqual(["lines"]);
  expect(triesMade(played(...planned, { type: "next" }))).toEqual(["lines"]);
  expect(triesMade({ ...TOUR_START, gesture: 5 })).toEqual([
    "lines",
    "expense",
    "test",
    "upcoming",
  ]);
});

it("the marker is under the finger, from one end of the line to the other", () => {
  const box = { left: 16, width: 200 };
  expect(strokeAt(116, box)).toBe(0.5);
  expect(strokeAt(0, box)).toBe(0);
  expect(strokeAt(999, box)).toBe(1);
});

it("a finger on the months reads the one it is over, the ends beyond them", () => {
  const box = { left: 0, width: 700 };
  expect(monthAt(0, box)).toBe(0);
  expect(monthAt(350, box)).toBe(3);
  expect(monthAt(699, box)).toBe(6);
  expect(monthAt(900, box)).toBe(6);
  expect(monthAt(-5, box)).toBe(0);
});

it("the example's amount takes four digits and two decimals", () => {
  const typed = (keys: string) =>
    [...keys].reduce((raw, key) => noteKey(raw, key as never), "");
  expect(typed("24")).toBe("24");
  expect(typed("0024")).toBe("24");
  expect(typed("12345")).toBe("1234");
  expect(typed(",5")).toBe("0,5");
  expect(typed("1,234")).toBe("1,23");
  expect(noteKey("12,", "back")).toBe("12");
  expect(noteKey("", "back")).toBe("");
});
