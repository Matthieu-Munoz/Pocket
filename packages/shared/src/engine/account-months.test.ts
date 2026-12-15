// An account's own month (owner round 3, design §4): the calendar a line and a
// row read, and what it changes in the plan.
import { describe, expect, it } from "vitest";
import { accountSchema } from "../domain/accounts";
import type { Line } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import {
  accountRules,
  type CalendarContext,
  countedMonthOf,
  lineMonthOf,
  lineRules,
  rowRules,
} from "./account-months";
import { countsForMonth } from "./balances";
import {
  budgetMonthOf,
  budgetMonthRange,
  type MonthStartRule,
} from "./calendar";
import { rowsOfMonth } from "./month";
import { dueDate, planFor, plannedAmount, plannedIn } from "./schedule";
import type { MonthInput } from "./types";

const m = (key: string) => key as MonthKey;
const d = (date: string) => date as IsoDate;
const DEC = m("2026-12");
const JAN = m("2027-01");

type Starts = { fromMonth: MonthKey; startDay: number | null }[];
const base: MonthStartRule[] = [{ fromMonth: DEC, startDay: 5 }];
const vouchers = { monthStart: [{ fromMonth: DEC, startDay: 2 }] };

const CARD = X.accounts.carteTitresRestaurant;
const CURRENT = X.accounts.compteCourant;

/** The example world, the voucher card on the given days. */
function world(monthStart: Starts, rules = base): MonthInput {
  return {
    ...buildMonthInput(W, DEC),
    rules,
    accounts: W.accounts.map((a) => (a.id === CARD ? { ...a, monthStart } : a)),
  };
}
const ctxOwn = world(vouchers.monthStart);
const ctxBudget = world([]);

function lineOf(id: Id, changes: Partial<Line>): Line {
  const found = W.lines.find((l) => l.id === id);
  if (!found) throw new Error(`no line ${id}`);
  return { ...found, ...changes };
}
/** 35 € every Wednesday, paid with the voucher card. */
const courses = lineOf(X.lines.courses, {
  weekDay: 3,
  defaultAccountId: CARD,
});
const titres = lineOf(X.lines.titresRestaurant, {
  dueDay: 2,
  defaultAccountId: CARD,
});
const bill = (dueDay: number, changes: Partial<Line> = {}) =>
  lineOf(X.lines.loyer, { dueDay, defaultAccountId: CARD, ...changes });

describe("accountRules", () => {
  it("no setting: the budget's own array", () => {
    expect(accountRules({ monthStart: [] }, base)).toBe(base);
    expect(accountRules(null, base)).toBe(base);
    expect(accountRules(undefined, base)).toBe(base);
  });

  it("its own day", () => {
    const r = accountRules(vouchers, base);
    expect(budgetMonthRange(DEC, r)).toMatchObject({
      start: "2026-12-02",
      end: "2027-01-01",
    });
    expect(budgetMonthOf(d("2027-01-03"), r)).toBe("2027-01");
    expect(accountRules(vouchers, base)).toBe(r);
  });

  it("another budget calendar: another array", () => {
    const other: MonthStartRule[] = [{ fromMonth: DEC, startDay: 5 }];
    expect(accountRules(vouchers, other)).not.toBe(
      accountRules(vouchers, base),
    );
  });

  it("back to the budget from mars", () => {
    const r = accountRules(
      {
        monthStart: [
          ...vouchers.monthStart,
          { fromMonth: m("2027-03"), startDay: null },
        ],
      },
      base,
    );
    expect(budgetMonthRange(m("2027-02"), r)).toMatchObject({
      start: "2027-02-02",
      end: "2027-03-04",
    });
  });

  it("keeps its day when the budget changes its own, and follows it before", () => {
    const changing: MonthStartRule[] = [
      { fromMonth: m("2026-07"), startDay: 5 },
      { fromMonth: m("2027-03"), startDay: 10 },
    ];
    expect(accountRules(vouchers, changing)).toEqual([
      { fromMonth: "2026-07", startDay: 5 },
      { fromMonth: "2026-12", startDay: 2 },
      { fromMonth: "2027-03", startDay: 2 },
    ]);
  });

  it("back to the budget: the budget's later changes are its own again", () => {
    const changing: MonthStartRule[] = [
      { fromMonth: DEC, startDay: 5 },
      { fromMonth: m("2027-06"), startDay: 10 },
    ];
    expect(
      accountRules(
        {
          // In any order: the latest entry counts, not the last one stored.
          monthStart: [
            { fromMonth: m("2027-03"), startDay: null },
            ...vouchers.monthStart,
          ],
        },
        changing,
      ),
    ).toEqual([
      { fromMonth: "2026-12", startDay: 2 },
      { fromMonth: "2027-03", startDay: 5 },
      { fromMonth: "2027-06", startDay: 10 },
    ]);
  });

  it("an account stored before the setting reads as Comme le budget", () => {
    const { monthStart: _, ...old } = accountSchema.parse(W.accounts[0]);
    expect(accountSchema.parse(old).monthStart).toEqual([]);
  });
});

describe("a line follows its default account", () => {
  it("its calendar, and the month today is in for it", () => {
    expect(lineRules(courses, ctxBudget)).toBe(base);
    expect(lineRules({ defaultAccountId: null }, ctxOwn)).toBe(base);
    expect(lineRules({ defaultAccountId: CURRENT }, ctxOwn)).toBe(base);
    expect(lineMonthOf(courses, d("2027-01-03"), ctxOwn)).toBe(JAN);
    expect(lineMonthOf(courses, d("2027-01-03"), ctxBudget)).toBe(DEC);
    expect(
      lineMonthOf({ defaultAccountId: null }, d("2027-01-03"), ctxOwn),
    ).toBe(DEC);
  });

  it("Courses, 35 € every Wednesday", () => {
    expect(plannedAmount(courses, DEC, ctxOwn)).toBe(17500); // 2, 9, 16, 23, 30
    expect(plannedAmount(courses, JAN, ctxOwn)).toBe(14000); // 3 Feb goes to février
    expect(plannedAmount(courses, DEC, ctxBudget)).toBe(14000);
    expect(plannedAmount(courses, JAN, ctxBudget)).toBe(17500);
  });

  it("income on the 2nd is due on 2 December", () => {
    expect(dueDate(titres, DEC, ctxOwn)).toBe("2026-12-02");
    expect(dueDate(titres, DEC, ctxBudget)).toBe("2027-01-02");
  });

  it("archived on 3 January: janvier is still planned on its own month", () => {
    const archivedAt = "2027-01-03T10:00:00.000Z";
    expect(plannedIn({ ...courses, archivedAt }, JAN, ctxOwn)).toBe(true);
    expect(plannedIn({ ...courses, archivedAt }, JAN, ctxBudget)).toBe(false);
  });
});

describe("a month shortened by a change of day", () => {
  const until = (startDay: number, next: number): CalendarContext =>
    world([
      { fromMonth: DEC, startDay },
      { fromMonth: JAN, startDay: next },
    ]);

  it("a shortened month without the line's day doesn't plan it", () => {
    const ctx = world([{ fromMonth: JAN, startDay: 2 }]);
    const line3rd = bill(3);
    expect(plannedIn(line3rd, DEC, ctx)).toBe(false); // 5 Dec → 1 Jan holds no 3rd
    expect(plannedIn(line3rd, JAN, ctx)).toBe(true); // 3 January
    expect(plannedAmount(line3rd, DEC, ctx)).toBe(0);
    expect(dueDate(line3rd, JAN, ctx)).toBe("2027-01-03");
    const lines = [line3rd];
    expect(planFor(DEC, { ...ctx, lines })).toEqual([]);
  });

  it("a day the month still has, and a line with no day, stay planned", () => {
    const ctx = world([{ fromMonth: JAN, startDay: 2 }]);
    expect(plannedIn(bill(1), DEC, ctx)).toBe(true); // 1 January
    expect(plannedIn(bill(20), DEC, ctx)).toBe(true);
    expect(plannedIn(courses, DEC, ctx)).toBe(true);
  });

  it("a longer month plans the day once", () => {
    const ctx = until(2, 10); // 2 December → 9 January
    expect(dueDate(bill(5), DEC, ctx)).toBe("2026-12-05");
    expect(plannedIn(bill(5), DEC, ctx)).toBe(true);
    expect(dueDate(bill(5), JAN, ctx)).toBe("2027-02-05");
  });

  it("the budget's own change keeps its clamp", () => {
    const changing: MonthStartRule[] = [
      { fromMonth: DEC, startDay: 5 },
      { fromMonth: JAN, startDay: 2 },
    ];
    const onBudget = world([], changing);
    expect(plannedIn(bill(3), DEC, onBudget)).toBe(true);
    expect(dueDate(bill(3), DEC, onBudget)).toBe("2027-01-01");
    // An account back on the budget's month reads it the same way.
    const back = world(
      [
        { fromMonth: m("2026-10"), startDay: 2 },
        { fromMonth: DEC, startDay: null },
      ],
      changing,
    );
    expect(plannedIn(bill(3), DEC, back)).toBe(true);
  });

  it("a month short by the calendar alone keeps its line", () => {
    // Start day 31: 31 March → 29 April holds no 30th, with no change of day.
    const ctx = world([{ fromMonth: DEC, startDay: 31 }]);
    expect(plannedIn(bill(30), m("2027-03"), ctx)).toBe(true);
    expect(dueDate(bill(30), m("2027-03"), ctx)).toBe("2027-04-29");
  });
});

describe("a row follows its line, then its account", () => {
  const lines = [courses, titres];
  const ctx = { ...ctxOwn, lines };
  const row = (lineId: Id | null, accountId: Id, countsFor?: MonthKey) => ({
    lineId,
    accountId,
    date: d("2027-01-03"),
    countsFor: countsFor ?? null,
  });

  it("3 January, between the two starts", () => {
    expect(countedMonthOf(row(courses.id, CURRENT), ctx)).toBe(JAN);
    expect(countedMonthOf(row(null, CARD), ctx)).toBe(JAN);
    expect(countedMonthOf(row(null, CURRENT), ctx)).toBe(DEC);
    expect(countedMonthOf(row(courses.id, CURRENT, DEC), ctx)).toBe(DEC);
  });

  it("a line on the budget's month wins over the account that paid", () => {
    const onBudget = { ...courses, defaultAccountId: CURRENT };
    expect(
      countedMonthOf(row(courses.id, CARD), { ...ctx, lines: [onBudget] }),
    ).toBe(DEC);
  });

  it("a line that is gone: the account that paid", () => {
    expect(countedMonthOf(row(courses.id, CARD), { ...ctx, lines: [] })).toBe(
      JAN,
    );
  });

  it("no account setting: the budget's array for every row", () => {
    expect(rowRules(row(courses.id, CARD), { ...ctxBudget, lines })).toBe(base);
  });

  it("countsForMonth reads the same calendar, and its due dates", () => {
    const tx = (fields: Partial<Transaction>): Transaction => ({
      ...(W.transactions[0] as Transaction),
      countsFor: null,
      ...fields,
    });
    const on = (lineId: Id | null, accountId: Id, date: string) =>
      tx({ lineId, accountId, date: d(date) });
    expect(
      countsForMonth(on(courses.id, CURRENT, "2027-01-03"), lines, ctxOwn),
    ).toBe(JAN);
    expect(countsForMonth(on(null, CARD, "2027-01-03"), lines, ctxOwn)).toBe(
      JAN,
    );
    expect(countsForMonth(on(null, CURRENT, "2027-01-03"), lines, ctxOwn)).toBe(
      DEC,
    );
    // Due 2 January on its own month: three days early counts for janvier.
    expect(
      countsForMonth(on(titres.id, CARD, "2026-12-30"), lines, ctxOwn),
    ).toBe(JAN);
    // On the budget's month the same payment is décembre's, due 2 January.
    expect(
      countsForMonth(on(titres.id, CARD, "2026-12-30"), lines, ctxBudget),
    ).toBe(DEC);
  });

  it("rowsOfMonth groups by each row's month, again when an account changes", () => {
    const tx: Transaction = {
      ...(W.transactions[0] as Transaction),
      ...row(courses.id, CURRENT),
    };
    const transactions = [tx];
    const at = (input: MonthInput, month: MonthKey) =>
      rowsOfMonth({ ...input, lines, transactions, month });
    expect(at(ctxBudget, DEC)).toEqual([tx]);
    expect(at(ctxOwn, DEC)).toEqual([]);
    expect(at(ctxOwn, JAN)).toEqual([tx]);
    expect(at(ctxBudget, JAN)).toEqual([]);
  });
});
