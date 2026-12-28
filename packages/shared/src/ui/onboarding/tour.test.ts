// The tour's sums against the app's own: the same example month, made with
// the app's commands, must read the same.
import { describe, expect, it } from "vitest";
import type { CommandInput } from "../../commands/types";
import type { Id, IsoDate, MonthKey } from "../../domain/primitives";
import { testPurchase } from "../../engine/purchase";
import { homeBundle } from "../../views/home";
import { TestStore } from "../../views/testing";
import {
  TOUR_END,
  TOUR_LAST_MONTH,
  TOUR_LINES,
  TOUR_PAY,
  TOUR_PRICE,
  TOUR_START,
  type TourAction,
  type TourLineKey,
  type TourState,
  tourBars,
  tourLabel,
  tourMade,
  tourMonthText,
  tourReducer,
  tourRest,
  tourRestWhile,
  tourSaved,
  tourTest,
  tourText,
} from "./tour";

const today = "2026-12-10" as IsoDate;
const month = "2026-12" as MonthKey;
const NB = "\u00a0";

const play = (...actions: TourAction[]): TourState =>
  actions.reduce(tourReducer, TOUR_START);
const planAll = TOUR_LINES.map(
  (l): TourAction => ({ type: "plan", line: l.key }),
);
const next: TourAction = { type: "next" };
const planned = play({ type: "pay" }, next, ...planAll, next);
const spend = (line: TourLineKey, amount: number) =>
  tourReducer(planned, { type: "spend", line, amount });

/** The same month in the app: a pay, four lines, and maybe one expense. */
function appForecast(expense?: { line: TourLineKey; amount: number }): number {
  const s = new TestStore(null, today);
  const id = () => s.ctx.newId();
  const [account, savings, pot, group] = [id(), id(), id(), id()];
  const lines = new Map<TourLineKey, Id>();
  const run = (c: CommandInput) => s.ok(c as never);
  run({ type: "settings.startDay", body: { startDay: 1 } } as never);
  run({
    type: "account.create",
    body: {
      id: account,
      name: "Compte courant",
      kind: "current",
      startingBalance: 0,
      startingDate: "2026-12-01",
    },
  } as never);
  run({
    type: "account.create",
    body: {
      id: savings,
      name: "Livret",
      kind: "savings",
      startingBalance: 0,
      startingDate: "2026-12-01",
    },
  } as never);
  run({
    type: "pot.create",
    body: {
      id: pot,
      accountId: savings,
      name: "Voyage",
      icon: "flight",
      startingBalance: 0,
    },
  } as never);
  run({
    type: "group.create",
    body: { id: group, name: "Tout", icon: "cottage", color: "ardoise" },
  } as never);
  const line = (body: object) =>
    run({
      type: "line.create",
      body: {
        groupId: group,
        frequency: "monthly",
        startMonth: month,
        automatic: false,
        ...body,
      },
    } as never);
  line({
    id: id(),
    name: "Salaire",
    kind: "income",
    amount: TOUR_PAY,
    dueDay: 28,
  });
  for (const l of TOUR_LINES) {
    const lineId = id();
    lines.set(l.key, lineId);
    line({
      id: lineId,
      name: l.name,
      amount: l.planned,
      ...(l.key === "loyer"
        ? { kind: "bill", dueDay: 28 }
        : l.key === "voyage"
          ? { kind: "savings", dueDay: 28, potId: pot }
          : { kind: "spending", dueDay: null }),
    });
  }
  run({ type: "setup.patch", body: { done: true } } as never);
  if (expense)
    run({
      type: "transaction.upsert",
      id: id(),
      body: {
        type: "expense",
        amount: expense.amount,
        date: today,
        accountId: account,
        lineId: lines.get(expense.line),
      },
    } as never);
  const b = homeBundle(s.state, { today, month });
  if (b.kind !== "month") throw new Error("setup");
  return b.summary.figures.forecast;
}

describe("the tour's sums are the app's", () => {
  it("the plan leaves the app's own forecast", () => {
    expect(tourRest(planned)).toBe(60_000);
    expect(tourRest(planned)).toBe(appForecast());
  });

  it.each([
    ["courses", 2_400],
    ["courses", 32_000],
    ["courses", 40_000],
    ["sorties", 12_550],
    ["sorties", 90_000],
  ] as const)("an expense on %s of %i leaves the same", (line, amount) => {
    expect(tourRest(spend(line, amount))).toBe(appForecast({ line, amount }));
  });

  it("a planned expense never moves the figure; one over its plan lowers it", () => {
    expect(tourRest(spend("courses", 32_000))).toBe(60_000);
    expect(tourRest(spend("courses", 32_001))).toBe(59_999);
  });
});

describe("the five gestures", () => {
  it("each one waits to be made, then Continuer moves on", () => {
    expect(tourMade(TOUR_START)).toBe(false);
    expect(tourReducer(TOUR_START, next)).toBe(TOUR_START);
    expect(tourRest(TOUR_START)).toBe(0);
    let s = play({ type: "pay" });
    expect(tourRest(s)).toBe(TOUR_PAY);
    s = tourReducer(s, next);
    for (const a of planAll) {
      expect(tourMade(s)).toBe(false);
      s = tourReducer(s, a);
    }
    s = tourReducer(tourReducer(s, next), {
      type: "spend",
      line: "courses",
      amount: 2_400,
    });
    s = tourReducer(tourReducer(s, next), { type: "test" });
    s = tourReducer(s, next);
    s = tourReducer(s, { type: "month", index: 3 });
    expect(tourMade(s)).toBe(false);
    s = tourReducer(s, { type: "month", index: 99 });
    expect(s.month).toBe(TOUR_LAST_MONTH);
    // Going back over the months keeps it made.
    s = tourReducer(s, { type: "month", index: 1 });
    expect(tourMade(s)).toBe(true);
    s = tourReducer(s, next);
    expect(s.gesture).toBe(TOUR_END);
    expect(tourReducer(s, next)).toBe(s);
  });

  it("an action of another gesture, or a wrong one, changes nothing", () => {
    expect(play({ type: "plan", line: "loyer" })).toEqual(TOUR_START);
    expect(tourReducer(planned, { type: "pay" })).toBe(planned);
    expect(spend("courses", 0)).toBe(planned);
    expect(spend("loyer", 100)).toBe(planned);
    const once = spend("courses", 100);
    expect(
      tourReducer(once, { type: "spend", line: "sorties", amount: 100 }),
    ).toBe(once);
  });

  it("back makes the previous gesture again and keeps the ones before it", () => {
    expect(tourReducer(TOUR_START, { type: "back" })).toBe(TOUR_START);
    const back = tourReducer(spend("courses", 2_400), { type: "back" });
    expect(back).toEqual({ ...TOUR_START, gesture: 1, paid: true });
    expect(tourRest(back)).toBe(TOUR_PAY);
  });

  it("colouring takes its part of the figure, to the euro", () => {
    const s = play({ type: "pay" }, next);
    expect(tourRestWhile(s, "loyer", 0)).toBe(200_000);
    expect(tourRestWhile(s, "loyer", 0.5)).toBe(161_000);
    expect(tourRestWhile(s, "loyer", 2)).toBe(122_000);
    expect(tourRestWhile(s, "sorties", 0.333) % 100).toBe(0);
  });
});

describe("what the tour says", () => {
  const margin = appForecast();
  const appForecasts = new Map(
    [2_400, 40_000, 60_000, 90_000].map((amount) => [
      amount,
      appForecast({ line: "sorties", amount }),
    ]),
  );
  it("the expense: within, over, and more than is left", () => {
    expect(tourText(spend("courses", 2_400)).title).toBe(
      "Ta ligne raccourcit, ton reste ne bouge pas.",
    );
    expect(tourText(spend("courses", 40_000))).toEqual({
      title: "Un peu plus que prévu.",
      detail: `Ton reste couvre les 80${NB}€ en trop.`,
    });
    const short = spend("sorties", 90_000);
    expect(tourRest(short)).toBe(-20_000);
    expect(tourLabel(short)).toBe("Il manque");
    expect(tourText(short)).toEqual({
      title: "Bien plus que prévu.",
      detail: `Il manque 200${NB}€ pour finir le mois.`,
    });
  });

  it("the lines after it", () => {
    expect(tourBars(planned).map((b) => [b.key, b.level, b.end])).toEqual([
      ["courses", 1, null],
      ["sorties", 1, null],
    ]);
    expect(tourBars(spend("courses", 2_400))[0]).toMatchObject({
      level: 0.925,
      over: false,
      end: `reste 296${NB}€`,
    });
    expect(tourBars(spend("sorties", 12_000))[1]).toMatchObject({
      level: 0,
      over: true,
      end: "dépassé",
    });
  });

  it("a test: yes up to what is left, then in two payments", () => {
    const s = spend("courses", 2_400);
    expect(tourTest(s, 60_000)).toMatchObject({
      ok: true,
      verdict: `Oui. Il te restera 0${NB}€.`,
    });
    expect(tourTest(s, 61_000)).toEqual({
      ok: false,
      verdict: "Pas d’un coup. En deux fois, oui.",
      detail: `305${NB}€ en décembre, 305${NB}€ en janvier.`,
    });
    expect(tourTest(s, 120_000).verdict).toContain("En deux fois");
  });

  it("yes or no is always the app's own answer", () => {
    const expenses = [2_400, 40_000, 60_000, 90_000];
    for (const amount of expenses)
      for (
        let price = TOUR_PRICE.min;
        price <= TOUR_PRICE.max;
        price += TOUR_PRICE.step
      ) {
        const s = spend("sorties", amount);
        const app = testPurchase(
          {
            month,
            forecast: appForecasts.get(amount) ?? 0,
            coming: [
              { month: "2027-01" as MonthKey, margin },
              { month: "2027-02" as MonthKey, margin },
            ],
          },
          { amount: price, when: "now" },
        );
        expect([price, tourTest(s, price).ok]).toEqual([price, app.ok]);
      }
  });

  it("after a large expense, a test never promises two payments that don't fit", () => {
    const s = spend("sorties", 60_000);
    expect(tourRest(s)).toBe(10_000);
    const t = tourTest(s, 50_000);
    expect(t.ok).toBe(false);
    expect(t.verdict).toContain("En janvier, oui.");
    expect(tourTest(spend("sorties", 90_000), 2_000).ok).toBe(false);
  });

  it("the trip is paid for in June", () => {
    expect(tourSaved(0)).toBe(20_000);
    expect(tourSaved(TOUR_LAST_MONTH)).toBe(140_000);
    expect(tourMonthText(2)).toEqual({
      month: "février",
      goal: `600${NB}€ sur 1\u202f400${NB}€`,
      spoken: "février, 600 euros de côté",
    });
  });

  it("a replay's end promises no step", () => {
    const end = { ...planned, gesture: TOUR_END };
    expect(tourText(end).detail).toContain("Quatre étapes");
    expect(tourText(end, { replay: true })).toEqual({
      title: "À toi.",
      detail: null,
    });
  });
});
