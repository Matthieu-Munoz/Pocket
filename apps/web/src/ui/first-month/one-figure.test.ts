// _Reste à dépenser_ is one figure (Home redesign, task C1): on one budget, Home,
// the check-in and the year view give the same amount, and setup's last step
// announces the one Home shows after the save.
import {
  aheadYearOf,
  type CommandContext,
  homeBundle,
  homeObjects,
  type Id,
  type IsoDate,
  type IsoDateTime,
  type LocalState,
  ledgerWithWrites,
  type MonthKey,
  newId,
  runCommand,
} from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import {
  beginBody,
  beginOutcome,
  beginStep,
  EMPTY_DRAFT,
} from "@/app/setup/first-month";
import { checkInDataOf } from "@/ui/checkin/checkin-view";
import { firstMonthWorld } from "./first-month.testing";

const SUNDAY = "2026-12-13" as IsoDate;
const SUNDAY_NOW = "2026-12-13T18:00:00.000Z" as IsoDateTime;
const DEC = "2026-12" as MonthKey;

function homeFigure(state: LocalState, today: IsoDate, now: IsoDateTime) {
  const home = homeBundle(state, { today, now });
  if (home.kind !== "month") throw new Error("no month");
  return homeObjects(state, home, home.summary.figures.forecast).figure;
}

/** The check-in's and the year view's amounts. */
function others(state: LocalState, today: IsoDate, now: IsoDateTime) {
  const review = checkInDataOf(state, { today, now: new Date(now) });
  if (review.kind !== "review") throw new Error("no review");
  const year = aheadYearOf(state, { year: 2026 }, today);
  if (!year || "error" in year) throw new Error("no year");
  return [
    review.review.monthReminder.forecast,
    year.columns.find((c) => c.month === DEC)?.endOfMonthActual,
  ];
}

describe("Reste à dépenser, one figure", () => {
  it("Home, the check-in and the year view agree, above zero and below", () => {
    const state = stateFromWorld(exampleWorld);
    const { amount } = homeFigure(state, SUNDAY, SUNDAY_NOW);
    expect(amount).toBeGreaterThan(0);
    expect(others(state, SUNDAY, SUNDAY_NOW)).toEqual([amount, amount]);

    // 1 000 € hors plan: short.
    const ctx: CommandContext = {
      today: SUNDAY,
      now: SUNDAY_NOW,
      deviceId: newId(),
      newId,
    };
    const id = newId();
    const out = runCommand(
      state,
      {
        type: "transaction.upsert",
        id,
        body: {
          id,
          type: "expense",
          amount: 100000,
          date: SUNDAY,
          accountId: exampleWorld.accounts[0]?.id as Id,
        },
      } as never,
      ctx,
    );
    if ("error" in out) throw new Error(out.error);
    const short = ledgerWithWrites(state, out.writes, ctx);
    const below = homeFigure(short, SUNDAY, SUNDAY_NOW);
    expect(below).toMatchObject({
      label: "Il manque",
      amount: amount - 100000,
    });
    expect(others(short, SUNDAY, SUNDAY_NOW)).toEqual([
      below.amount,
      below.amount,
    ]);
  });

  it("setup's last step announces Home's figure after the save", () => {
    const today = "2026-12-15" as IsoDate;
    const now = "2026-12-15T17:00:00.000Z" as IsoDateTime;
    const state = stateFromWorld(
      firstMonthWorld({ current: 115000, cash: 5000 }),
    );
    const step = beginStep(state, today, now);
    const body = beginBody(step, EMPTY_DRAFT);
    const announced = beginOutcome(state, step, EMPTY_DRAFT, today, now).left;
    expect(announced).toBe(88100);

    const ctx = { today, now, deviceId: newId(), newId };
    const out = runCommand(state, { type: "month.begin", body }, ctx);
    if ("error" in out) throw new Error(out.error);
    const saved = ledgerWithWrites(state, out.writes, ctx);
    expect(homeFigure(saved, today, now).amount).toBe(announced);
    expect(others(saved, "2026-12-20" as IsoDate, now)[0]).toBe(announced);
  });
});
