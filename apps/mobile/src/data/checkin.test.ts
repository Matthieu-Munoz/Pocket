import {
  type BootstrapResponse,
  budgetMonthRange,
  buildMonthInput,
  type CheckIn,
  type IsoDate,
  type MonthInput,
  type WeekReview,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { describe, expect, it, vi } from "vitest";
import { checkInInput, localWeekReview } from "./checkin";
import { emptyQueue } from "./storage";
import { bootstrapFixture, date, month, tid } from "./test-fixtures";
import { applyQueue } from "./view";

// The check-in offline (Phase 6 plan, Task D1): the engine's `weekReview`
// run on the phone's cache, with the input the server's `GET check-in`
// builds (the budget month today falls in, and the next one when the week or
// next week reaches it).
const SUNDAY = date("2026-12-13");
const DEC = month("2026-12");
const JAN = month("2027-01");

/** The cache as fetched on `today`, nothing queued. */
function localOn(today: IsoDate, change?: (b: BootstrapResponse) => void) {
  const b = bootstrapFixture();
  b.today = today;
  change?.(b);
  return applyQueue(b, emptyQueue());
}

function expectSameInput(input: MonthInput | undefined, expected: MonthInput) {
  expect(input).toBeDefined();
  for (const key of Object.keys(expected) as (keyof MonthInput)[]) {
    expect({ [key]: input?.[key] }).toEqual({ [key]: expected[key] });
  }
}

describe("checkInInput", () => {
  it("on Sunday 13 December: the week 7 → 13 décembre, décembre's input as the server builds it, no next month", () => {
    const args = checkInInput(localOn(SUNDAY), SUNDAY);
    expect(args?.week).toEqual({
      start: date("2026-12-07"),
      end: date("2026-12-13"),
    });
    expect(args?.today).toBe(SUNDAY);
    expectSameInput(args?.input, buildMonthInput(exampleWorld, DEC));
    expect(args?.others).toEqual([]);
  });

  it("any day of the week names it (the route's `?week=`)", () => {
    const args = checkInInput(localOn(SUNDAY), SUNDAY, date("2026-12-09"));
    expect(args?.week).toEqual({
      start: date("2026-12-07"),
      end: date("2026-12-13"),
    });
  });

  it("a straddling week: next week (4 → 10 janvier) reaches janvier, so janvier's input is passed as `next`", () => {
    // Wednesday 30 December: the week 28 déc. → 3 janv. is all décembre's
    // (5 déc. → 4 janv.), next week runs into janvier (from the 5th).
    const today = date("2026-12-30");
    const args = checkInInput(localOn(today), today);
    expect(args?.week).toEqual({
      start: date("2026-12-28"),
      end: date("2027-01-03"),
    });
    expect(args?.input.month).toBe(DEC);
    expect(args?.others.map((o) => o.month)).toEqual([JAN]);
    expect(args?.others[0]?.range).toEqual(
      budgetMonthRange(JAN, exampleWorld.rules),
    );
    expectSameInput(args?.others[0], buildMonthInput(exampleWorld, JAN));
  });

  it("a week across the month's last day (Monday 4 janvier is décembre's, the rest janvier's) passes `next`", () => {
    const today = date("2027-01-04");
    const args = checkInInput(localOn(today), today);
    expect(args?.week).toEqual({
      start: date("2027-01-04"),
      end: date("2027-01-10"),
    });
    expect(args?.input.month).toBe(DEC);
    expect(args?.others.map((o) => o.month)).toEqual([JAN]);
  });

  it("null before setup has chosen a start day", () => {
    expect(
      checkInInput(
        localOn(SUNDAY, (b) => {
          b.rules = [];
        }),
        SUNDAY,
      ),
    ).toBeNull();
  });
});

describe("localWeekReview", () => {
  const review = (week: WeekReview["week"]): WeekReview => ({
    week,
    weeklyLines: [],
    spent: 0,
    unplanned: [],
    dueNextWeek: [],
    balanceCheck: null,
    monthReminder: {
      month: DEC,
      leftToSpend: 0,
      forecast: 0,
      perDay: 0,
      monthEnd: date("2027-01-04"),
    },
    lateChanges: [],
    straddle: null,
    firstWeek: null,
    doneAt: null,
  });

  it("runs the engine on checkInInput's arguments", () => {
    const local = localOn(date("2026-12-30"));
    const engine = vi.fn((_input, week) => review(week));
    localWeekReview(local, date("2026-12-30"), undefined, engine);
    const args = checkInInput(local, date("2026-12-30"));
    expect(engine).toHaveBeenCalledWith(
      args?.input,
      args?.week,
      date("2026-12-30"),
      args?.others[0],
    );
  });

  it("fills doneAt from the phone's check-ins (the engine leaves it null)", () => {
    const done: CheckIn = {
      id: tid("c1"),
      createdAt: "2026-12-13T18:05:00.000Z",
      updatedAt: "2026-12-13T18:05:00.000Z",
      week: date("2026-12-07"),
      doneAt: "2026-12-13T18:05:00.000Z",
    };
    const local = localOn(SUNDAY, (b) => {
      b.checkIns = [done];
    });
    const engine = vi.fn((_input, week) => review(week));
    expect(localWeekReview(local, SUNDAY, undefined, engine)?.doneAt).toBe(
      "2026-12-13T18:05:00.000Z",
    );
    expect(
      localWeekReview(local, SUNDAY, date("2026-12-14"), engine)?.doneAt,
    ).toBeNull();
  });

  it("null before setup", () => {
    const local = localOn(SUNDAY, (b) => {
      b.rules = [];
    });
    expect(localWeekReview(local, SUNDAY, undefined, vi.fn())).toBeNull();
  });
});
