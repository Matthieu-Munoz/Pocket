// _Reste à dépenser_ and its pace (Home redesign, F1): `forecast` = what is
// available − what each spending line still plans; `perDay` and
// `leftThisWeek` divide the forecast, rounded down.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { anyBudget } from "./budgets.testkit";
import { row } from "./first-month.testkit";
import { leftToSpend, lineProgress } from "./month";

const d = (s: string) => s as IsoDate;
const today = d("2026-12-10");
const L = X.lines;
const input = buildMonthInput(exampleWorld, "2026-12" as MonthKey);

/** Décembre with expenses typed today. */
const spend = (...expenses: [lineId: Id | null, amount: number][]) => ({
  ...input,
  transactions: [
    ...input.transactions,
    ...expenses.map(([lineId, amount]) =>
      row({
        date: today,
        amount,
        lineId,
        accountId: X.accounts.compteCourant,
      }),
    ),
  ],
});
/** Décembre with exactly `forecast` left: the difference spent hors plan. */
const leaving = (forecast: number) => spend([null, 50785 - forecast]);
const pick = (f: ReturnType<typeof leftToSpend>) => [
  f.forecast,
  f.perDay,
  f.leftThisWeek,
];

describe("forecast, the month's one figure", () => {
  it("the example: 785,65 − 277,80 = 507,85 €; ÷ 26 = 19,53 €; × 4 ÷ 26 = 78,13 €", () => {
    expect(leftToSpend(input, today)).toMatchObject({
      leftToSpend: 78565,
      forecast: 50785,
      perDay: 1953,
      leftThisWeek: 7813,
    });
  });

  it("a planned purchase leaves the three unchanged", () => {
    // Carburant has 30 € left of its 80 €.
    const f = leftToSpend(spend([L.carburant, 3000]), today);
    expect(pick(f)).toEqual([50785, 1953, 7813]);
    expect(f.leftToSpend).toBe(78565 - 3000);
  });

  it("an unplanned one of 10 € takes 10 € off: hors plan, or over its line", () => {
    // 497,85 ÷ 26 = 19,148; × 4 = 76,59.
    for (const lineId of [null, L.sorties]) {
      expect(pick(leftToSpend(spend([lineId, 1000]), today))).toEqual([
        49785, 1914, 7659,
      ]);
    }
    // Carburant, 10 € past the 30 € it had left.
    expect(leftToSpend(spend([L.carburant, 4000]), today).forecast).toBe(49785);
  });

  it("the month's last day: everything left is today's", () => {
    expect(leftToSpend(input, d("2027-01-04"))).toMatchObject({
      forecast: 50785,
      daysLeft: 1,
      perDay: 50785,
      leftThisWeek: 50785,
    });
  });

  it("a Sunday: the week is today", () => {
    // 13 December, 23 days left: 507,85 ÷ 23 = 22,08.
    expect(leftToSpend(input, d("2026-12-13"))).toMatchObject({
      daysLeftInWeek: 1,
      perDay: 2208,
      leftThisWeek: 2208,
    });
  });

  it("a week the month's end cuts: it stops with the month", () => {
    // Thursday 31 December: 5 days to the 4th, 4 to Sunday.
    expect(leftToSpend(input, d("2026-12-31"))).toMatchObject({
      daysLeft: 5,
      daysLeftInWeek: 4,
      perDay: 10157,
      leftThisWeek: 40628,
    });
    // Monday 4 January: the week's one day in the month.
    const cut = { ...input, range: { ...input.range, end: d("2026-12-11") } };
    expect(leftToSpend(cut, today)).toMatchObject({
      daysLeft: 2,
      daysLeftInWeek: 2,
      leftThisWeek: 50785,
    });
  });

  it("no pace at 0 and below, whatever is available", () => {
    expect(leftToSpend(leaving(0), today)).toMatchObject({
      leftToSpend: 27780,
      forecast: 0,
      perDay: 0,
      leftThisWeek: 0,
    });
    expect(leftToSpend(leaving(-5215), today)).toMatchObject({
      leftToSpend: 22565,
      forecast: -5215,
      perDay: 0,
      leftThisWeek: 0,
    });
  });

  it("0,10 €: nothing a day, 1 cent this week, both rounded down", () => {
    expect(pick(leftToSpend(leaving(10), today))).toEqual([10, 0, 1]);
  });

  it("holds on any budget: the lines' remaining plan comes off once, and the pace never spends more than the figure", () => {
    fc.assert(
      fc.property(anyBudget, ({ input: month, today: day }) => {
        const f = leftToSpend(month, day);
        const planned = lineProgress(month, day).reduce(
          (sum, p) => sum + Math.max(0, p.planned - p.spent),
          0,
        );
        expect(f.forecast).toBe(f.leftToSpend - planned);
        const positive = Math.max(0, f.forecast);
        expect(f.perDay * f.daysLeft).toBeLessThanOrEqual(positive);
        expect(f.leftThisWeek).toBe(
          Math.floor((positive * f.daysLeftInWeek) / f.daysLeft),
        );
      }),
      { numRuns: 300 },
    );
  });
});
