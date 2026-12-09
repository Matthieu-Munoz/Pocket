// engine-month lane (Phase 3) and the pot parts of engine-pots (Phase 4).
// "Proven by", roadmap §4 Phases 3 and 4, and the golden test of roadmap §2.3.
import { describe, expect, expectTypeOf, it } from "vitest";
import type { LineOverride } from "../domain/lines";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import {
  automaticToLog,
  dueItems,
  leftToSpend,
  lineProgress,
  moveMoney,
  moveSources,
  subscriptionTotals,
} from "./month";
import {
  type AutomaticEntry,
  type MoveSources,
  NotImplementedError,
} from "./types";

const DEC = "2026-12" as MonthKey;
const today = W.today as IsoDate;
const input = buildMonthInput(W, DEC);

describe("month: the golden test (roadmap §2.3, example world, today 2026-12-10)", () => {
  it("has the golden month and week (fixture adapter, live now)", () => {
    expect(input.range).toEqual({
      start: "2026-12-05",
      end: "2027-01-04",
      days: 31,
    });
  });

  // Unskip in Phase 3 (engine-month): these are the exact figures to reach.
  it.skip("left to spend is 785,65 €, 30,21 € a day, 120,86 € this week", () => {
    expect(leftToSpend(input, today)).toEqual({
      expectedIncome: 258000, // Salaire 2 400 + Titres-restaurant 180
      carriedIn: 1800, // Cadeaux rollover +30, late change −12
      committed: 151765, // bills 1 188,48 (Électricité at its planned 68 €) + savings 329,17
      spent: 29470,
      leftToSpend: 78565,
      perDay: 3021, // floor(78565 ÷ 26)
      leftThisWeek: 12086, // floor(78565 × 4 ÷ 26)
      daysLeft: 26,
      daysLeftInWeek: 4,
    });
  });

  it.skip("Courses plans 155,00 € this month, 22,00 € spent this week", () => {
    const courses = lineProgress(input, today).find(
      (p) => p.lineId === X.lines.courses,
    );
    expect(courses).toEqual({
      lineId: X.lines.courses,
      planned: 15500,
      carried: 0,
      spent: 6430,
      over: 0,
      week: {
        start: "2026-12-07",
        end: "2026-12-13",
        planned: 3500,
        spent: 2200,
        over: 0,
      },
    });
  });

  it.todo("Ordinateur is left out of every golden figure");
});

describe("month (Phase 3)", () => {
  it.todo("Sorties shows 20 € over: planned 6000, spent 8000, over 2000");
  it.todo(
    "moving 20 € (2000) from Coiffeur to Sorties writes overrides Coiffeur 5,00 € (500) and Sorties 80,00 € (8000)",
  );
  it.todo(
    "moving money into Courses writes an extra override for the month, the weekly amount (3500) unchanged",
  );
});

describe("month: automatic entries and moved money (types live now, figures in Phase 3)", () => {
  // A line's default account is optional (lineCreateSchema defaults it to
  // null) and the account-wide default lives in settings, outside MonthInput.
  it("an automatic entry's account may be null: the caller then uses settings.defaultAccountId", () => {
    expectTypeOf<AutomaticEntry["accountId"]>().toEqualTypeOf<Id | null>();
  });

  it.skip("an automatic bill with no default account is logged with accountId null", () => {
    const noDefault = {
      ...input,
      lines: input.lines.map((l) =>
        l.id === X.lines.loyer ? { ...l, defaultAccountId: null } : l,
      ),
      transactions: input.transactions.filter(
        (t) => t.lineId !== X.lines.loyer,
      ),
    };
    const loyer = automaticToLog(noDefault, today).find(
      (e) => e.lineId === X.lines.loyer,
    );
    expect(loyer).toMatchObject({
      lineId: X.lines.loyer,
      type: "expense",
      amount: 78000,
      accountId: null,
    });
  });

  // The engine never reads a clock or mints ids: moveMoney returns the
  // overrides' content and the route stores them as LineOverride rows
  // (roadmap §2.3 contract change requested: LineOverride[] → LineOverrideChange[]).
  it("moveMoney returns override content without ids or timestamps", () => {
    expectTypeOf(moveMoney).returns.toEqualTypeOf<
      Pick<LineOverride, "lineId" | "month" | "amount">[]
    >();
  });

  // Phase 3 K1: a move from a negative hero has no target line.
  it("moveMoney takes a null target (the move from a negative hero)", () => {
    expectTypeOf(moveMoney).parameter(2).toEqualTypeOf<Id | null>();
  });

  it("moveSources answers the two source sections and the preselected line", () => {
    expectTypeOf(moveSources).returns.toEqualTypeOf<MoveSources>();
    expectTypeOf<MoveSources>().toEqualTypeOf<{
      spending: { lineId: Id; room: Cents }[];
      savings: { lineId: Id; room: Cents }[];
      preselected: Id | null;
    }>();
  });
});

describe("month: moving money (Phase 3, phase 3 plan Task E4)", () => {
  it.todo(
    "moveMoney(Coiffeur → Sorties, 2000) = overrides Coiffeur 500 and Sorties 8000 for 2026-12",
  );
  it.todo(
    "moveMoney into Courses (weekly) writes an extra override of +2000, the weekly amount 3500 unchanged",
  );
  it.todo(
    "moveMoney adjusts a line's existing override instead of adding a second one",
  );
  it.todo(
    "moveMoney with to = null writes only the source's override (savings line lowered by the amount)",
  );
  it.todo(
    "moveSources for Sorties 2000 at 2026-12-10: spending Cadeaux 10500 (preselected), Courses 9070, Carburant 3000, Animaux 2710, Coiffeur 2500; savings Provision assurance auto 2917",
  );
  it.todo("moveSources never offers bill lines, nor the target itself");
  it.todo(
    "moveSources with lineId null (negative hero) offers only unsettled savings lines due this month",
  );
});

describe("month: pots and loans (Phase 4, engine-pots)", () => {
  it.todo(
    "a pot-paid bill is excluded from committed up to what the pot covered",
  );
  it.todo(
    "an expense of 250 € (25000) from a pot holding 180 € (18000): 70 € (7000) counts in spent",
  );
});

describe("month", () => {
  it("is a stub until Phase 3", () => {
    const calls = [
      () => leftToSpend(input, today),
      () => lineProgress(input, today),
      () => dueItems(input, today),
      () => automaticToLog(input, today),
      () => subscriptionTotals(input.lines, DEC, input),
      () => moveMoney(input, X.lines.coiffeur, X.lines.sorties, 2000),
      () =>
        moveSources(input, today, { lineId: X.lines.sorties, amount: 2000 }),
    ];
    for (const call of calls) expect(call).toThrow(NotImplementedError);
  });
});
