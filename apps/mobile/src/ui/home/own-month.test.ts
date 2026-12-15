// An account on a month of its own, on the phone (owner round 3, design §4):
// Home's lines, the move sheet, the check-in's months and the close read the
// shared formulas, as the web's bundles do.
import {
  checkInReviewOf,
  type IsoDate,
  type MonthInput,
  type MonthKey,
  monthSummaryOf,
} from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import {
  ownMonthExpense,
  ownMonthWorld,
} from "@pocket/shared/fixtures/own-month";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { checkInInput, localWeekReview } from "@/data/checkin";
import { monthToCloseFor } from "@/data/close";
import { monthInputFor } from "@/data/month-input";
import { linkContext } from "@/notifications/links";
import { closeScreenState } from "@/ui/close/close-model";
import {
  homeContext,
  homeModel,
  moveSheetInput,
  summaryFromInput,
} from "./home-model";
import { localDataOf } from "./local-data";

const d = (s: string) => s as IsoDate;
const DEC = "2026-12" as MonthKey;
const JAN = "2027-01" as MonthKey;
const THIRD = d("2027-01-03");
const COURSES = X.lines.courses;

function phone(startDay: number, today: IsoDate) {
  const world = ownMonthWorld(startDay);
  const state = stateFromWorld({
    ...world,
    transactions: [
      ...world.transactions,
      ownMonthExpense({ date: THIRD, amount: 21000 }),
    ],
  });
  return { state, data: localDataOf(state, today, `${today}T09:00:00.000Z`) };
}

describe("3 January, the vouchers on the 2nd", () => {
  const { state, data } = phone(2, THIRD);
  const summary = summaryFromInput(
    monthInputFor(data, DEC, THIRD) as MonthInput,
    THIRD,
  );

  it("Home's lines and due items are the shared summary's", () => {
    const shared = monthSummaryOf(state, DEC, THIRD);
    expect(summary.lines).toEqual(shared?.lines);
    expect(summary.due).toEqual(shared?.due);
    expect(summary.monthLines).toEqual(shared?.monthLines);
    expect(summary.figures).toEqual(shared?.figures);
  });

  it("Courses' row is janvier's, and its move is janvier's _ce mois-ci_", () => {
    const ctx = homeContext(data, THIRD);
    const row = homeModel(summary, ctx).lines.find(
      (l) => l.line.id === COURSES,
    );
    expect(row?.month).toBe(JAN);
    const over = row?.view.move ?? 0;
    expect(over).toBeGreaterThan(0);
    const target = { lineId: COURSES, amount: over };
    const titleIn = (month: MonthKey) =>
      moveSheetInput(
        monthInputFor(data, month, THIRD) as MonthInput,
        ctx,
        target,
      ).view.title;
    expect(titleIn(JAN)).not.toContain("janvier");
    expect(titleIn(DEC)).toContain("décembre");
  });

  it("the check-in of 21 → 27 December reads janvier, as the web's", () => {
    const today = d("2026-12-27");
    const then = phone(2, today);
    expect(checkInInput(then.data, today)?.others.map((m) => m.month)).toEqual([
      JAN,
    ]);
    expect(localWeekReview(then.data, today)?.dueNextWeek).toEqual(
      checkInReviewOf(then.state, { today })?.dueNextWeek,
    );
  });
});

describe("an account on the 10th", () => {
  it("décembre waits for 10 January", () => {
    const fifth = d("2027-01-05");
    const { data } = phone(10, fifth);
    expect(closeScreenState(data, DEC, fifth)).toEqual({
      kind: "notOver",
      text: "Décembre se termine le 9 janvier.",
    });
    expect(monthToCloseFor(data, fifth)).toBeNull();
    expect(linkContext(data, fifth).monthToClose).toBeNull();
    const tenth = d("2027-01-10");
    expect(closeScreenState(data, DEC, tenth).kind).toBe("open");
    expect(monthToCloseFor(data, tenth)).toBe(DEC);
    expect(linkContext(data, tenth).monthToClose).toBe(DEC);
  });
});
