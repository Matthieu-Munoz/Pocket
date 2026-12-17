// The first month starts from today's balances (owner round 4, design §1.1,
// §1.2; plan, Task E1).
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Line, LineOverride } from "../domain/lines";
import type { MonthClose } from "../domain/months";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { addDays } from "../domain/primitives";
import { idFor } from "../local/ids";
import { accountBalance, countsForMonth } from "./balances";
import { weekOf } from "./calendar";
import { weekReview } from "./checkin";
import { closePreview, closeSnapshot } from "./close";
import {
  countedInput,
  countedRange,
  countedRows,
  firstMonthOf,
  ignoredIn,
} from "./first-month";
import {
  ACCOUNTS,
  AT,
  account,
  DEC,
  d,
  exampleInput,
  ID,
  JAN,
  LINES,
  line,
  m,
  row,
  startOn,
} from "./first-month.testkit";
import {
  automaticToLog,
  dueItems,
  inputOfMonth,
  leftToSpend,
  lineProgress,
  moveMoney,
} from "./month";
import { instalmentProgress, loanProgress, potTargetPace } from "./pots";
import { comingMonths, yearGrid, yearGridColumns } from "./projection";
import { monthlyTotals, plannedByGroup, spendingByGroup } from "./reports";
import { planFor, planSummary } from "./schedule";
import type { MonthInput } from "./types";

const TODAY = d("2026-12-15");
const ids = (items: { lineId: Id }[]) => items.map((i) => i.lineId);
const plannedOf = (input: MonthInput, id: Id) =>
  planFor(input.month, input).find((p) => p.line.id === id)?.planned ?? null;
const withLine = (id: Id, patch: Partial<Line>) =>
  LINES.map((l) => (l.id === id ? { ...l, ...patch } : l));
const override = (lineId: Id, amount: number, month = DEC): LineOverride => ({
  id: `${lineId.slice(0, -2)}ee` as Id,
  lineId,
  month,
  amount,
  createdAt: AT,
  updatedAt: AT,
});

describe("the worked example, 15 December", () => {
  const input = exampleInput(DEC);

  it("1 200 € − 16 € − 100 € = 1 084 €", () => {
    expect(leftToSpend(input, TODAY)).toMatchObject({
      leftToSpend: 108400,
      opening: 120000,
      expectedIncome: 0,
      committed: 11600,
      spent: 0,
      daysLeft: 21,
    });
  });

  it("Salaire and Loyer are planned, due, logged and closed nowhere", () => {
    const gone = [ID.salaire, ID.loyer];
    const automatic = exampleInput(DEC, undefined, {
      lines: LINES.map((l) => ({ ...l, automatic: l.kind !== "spending" })),
    });
    const left = [ID.telephone, ID.epargne];
    expect(planFor(DEC, input).map((p) => p.line.id)).toEqual([
      ...left,
      ID.courses,
    ]);
    expect(ids(dueItems(input, TODAY))).toEqual(left);
    expect(ids(automaticToLog(automatic, d("2027-01-04")))).toEqual(left);
    const close = closePreview(input, []);
    expect(ids(close.lines)).toEqual([...left, ID.courses]);
    expect(ids(close.unresolved)).toEqual(left);
    const [december] = comingMonths(input, DEC, 1, TODAY);
    expect(december).toMatchObject({ income: 0, bills: 1600, savings: 10000 });
    const cells = yearGrid(input, 2026, TODAY);
    for (const id of gone) {
      expect(cells.some((r) => r.lineId === id)).toBe(false);
    }
  });

  it("janvier is a month like any other", () => {
    const january = exampleInput(JAN);
    const before = exampleInput(JAN, null);
    const today = d("2027-01-06");
    expect(planFor(JAN, january)).toEqual(planFor(JAN, before));
    expect(leftToSpend(january, today)).toEqual(leftToSpend(before, today));
    expect(dueItems(january, today)).toEqual(dueItems(before, today));
    expect(lineProgress(january, today)).toEqual(lineProgress(before, today));
    expect(closePreview(january, [])).toEqual(closePreview(before, []));
    expect(comingMonths(january, JAN, 12, today)).toEqual(
      comingMonths(before, JAN, 12, today),
    );
  });

  it("the margin adds the opening", () => {
    const planned = planFor(DEC, input);
    expect(planSummary(planned, 120000)).toEqual({
      income: 0,
      expenses: 31900,
      margin: 88100,
      opening: 120000,
    });
    expect(planSummary(planned)).toEqual({
      income: 0,
      expenses: 31900,
      margin: -31900,
    });
    expect(yearGridColumns(input, 2026, TODAY)[0]).toMatchObject({
      // 108400 available − 20300 of Courses.
      endOfMonthActual: 88100,
      endOfMonthPlanned: 88100,
    });
    expect(comingMonths(input, DEC, 1, TODAY)[0]).toMatchObject({
      margin: 88100,
      opening: 120000,
    });
  });

  it("an opening below zero", () => {
    const start = startOn("2026-12-15", { opening: -5000 });
    expect(leftToSpend(exampleInput(DEC, start), TODAY).leftToSpend).toBe(
      -16600,
    );
  });
});

describe("the days it can start on", () => {
  it("the month's first day: all of Courses", () => {
    const input = exampleInput(DEC, startOn("2026-12-05"));
    expect(plannedOf(input, ID.courses)).toBe(30000);
    expect(plannedOf(input, ID.loyer)).toBe(78000);
    // An amount in cents isn't rounded when nothing is shared.
    const cents = exampleInput(DEC, startOn("2026-12-05"), {
      lines: withLine(ID.courses, { amount: 30049 }),
    });
    expect(plannedOf(cents, ID.courses)).toBe(30049);
  });

  it("its last day: a day's share, nothing to come", () => {
    const input = exampleInput(DEC, startOn("2027-01-04"));
    expect(plannedOf(input, ID.courses)).toBe(1000);
    expect(dueItems(input, d("2027-01-04"))).toEqual([]);
    expect(leftToSpend(input, d("2027-01-04"))).toMatchObject({
      leftToSpend: 120000,
      daysLeft: 1,
    });
  });
});

describe("everyday lines", () => {
  it("keeps a one-time train budget whole even on the last day of setup", () => {
    const lines = withLine(ID.courses, {
      frequency: "once",
      anchorMonth: DEC,
      amount: 6001,
    });
    for (const day of ["2026-12-15", "2027-01-04"]) {
      const input = exampleInput(DEC, startOn(day), { lines });
      expect(plannedOf(input, ID.courses)).toBe(6001);
      expect(plannedOf(inputOfMonth(input, JAN), ID.courses)).toBeNull();
    }
  });

  it("the share of the month left, to the euro", () => {
    expect(plannedOf(exampleInput(DEC), ID.courses)).toBe(20300);
    expect(countedRange(LINES[4] as Line, DEC, exampleInput(DEC))).toEqual({
      start: "2026-12-15",
      end: "2027-01-04",
      days: 21,
    });
  });

  it("an amount changed by hand is taken as typed", () => {
    const input = exampleInput(DEC, undefined, {
      overrides: [override(ID.courses, 25000)],
    });
    expect(plannedOf(input, ID.courses)).toBe(25000);
  });

  it("a weekly line counts its days left, money moved on top", () => {
    const lines = withLine(ID.courses, {
      amount: 3500,
      frequency: "weekly",
      weekDay: 3,
    });
    const input = exampleInput(DEC, undefined, { lines });
    expect(plannedOf(input, ID.courses)).toBe(10500);
    expect(moveMoney(input, ID.courses, null, 10500)).toEqual([
      { lineId: ID.courses, month: DEC, amount: -10500 },
    ]);
    expect(() => moveMoney(input, ID.courses, null, 10501)).toThrow(RangeError);
    const noDay = exampleInput(DEC, undefined, {
      lines: withLine(ID.courses, { amount: 3500, frequency: "weekly" }),
    });
    expect(plannedOf(noDay, ID.courses)).toBe(10500);
  });
});

describe("dated lines, before and after the start", () => {
  const passed = startOn("2026-12-15", { passed: [ID.telephone] });

  it("one already in the balance isn't planned, whatever its day becomes", () => {
    expect(plannedOf(exampleInput(DEC, passed), ID.telephone)).toBeNull();
    const lines = withLine(ID.telephone, { dueDay: 22 });
    expect(
      plannedOf(exampleInput(DEC, passed, { lines }), ID.telephone),
    ).toBeNull();
    expect(plannedOf(exampleInput(JAN, passed), ID.telephone)).toBe(1600);
  });

  it("an earlier one moved past the start is planned", () => {
    const lines = withLine(ID.loyer, { dueDay: 25 });
    expect(plannedOf(exampleInput(DEC, undefined, { lines }), ID.loyer)).toBe(
      78000,
    );
  });

  it("a line added after setup follows its day", () => {
    const added = (dueDay: number) =>
      exampleInput(DEC, undefined, {
        lines: [
          ...LINES,
          line({
            id: ID.extra,
            name: "Box",
            kind: "bill",
            amount: 3000,
            dueDay,
          }),
        ],
      });
    expect(plannedOf(added(10), ID.extra)).toBeNull();
    expect(plannedOf(added(20), ID.extra)).toBe(3000);
  });

  it("an expense on Loyer after the start counts at its amount", () => {
    const transactions = [
      row({ date: d("2026-12-17"), lineId: ID.loyer, amount: 5000 }),
    ];
    const input = exampleInput(DEC, undefined, { transactions });
    expect(leftToSpend(input, d("2026-12-17"))).toMatchObject({
      leftToSpend: 103400,
      committed: 16600,
    });
  });
});

describe("rows from before the start", () => {
  const before = [
    row({ date: d("2026-12-14"), lineId: ID.courses, amount: 4000 }),
    row({ date: d("2026-12-15"), lineId: ID.courses, amount: 2500 }),
    row({
      date: d("2026-12-14"),
      amount: 900,
      createdAt: "2026-12-16T09:00:00.000Z",
    }),
  ];
  const input = exampleInput(DEC, undefined, { transactions: before });

  it("count in no figure of décembre, nor in the week's", () => {
    const today = d("2026-12-16");
    expect(leftToSpend(input, today).leftToSpend).toBe(108400);
    const [courses] = lineProgress(input, today);
    expect(courses?.spent).toBe(0);
    const review = weekReview(input, weekOf(today), today);
    expect(review.spent).toBe(0);
    expect(review.unplanned).toEqual([]);
    expect(review.firstWeek).toBe("2026-12-15");
    expect(spendingByGroup(input)[0]?.amount).toBe(0);
    expect(plannedByGroup(input)[0]?.amount).toBe(21900);
  });

  it("still make the balances", () => {
    const accounts = ACCOUNTS.map((a) => ({
      ...a,
      startingDate: d("2026-12-01"),
    }));
    const all = exampleInput(DEC, undefined, {
      transactions: before,
      accounts,
    });
    const review = weekReview(all, weekOf(TODAY), TODAY);
    expect(review.balanceCheck?.balance).toBe(115000 - 7400);
    expect(all.history).toBe(before);
  });

  it("one that already counted for janvier still does", () => {
    const transactions = [
      row({
        date: d("2026-12-14"),
        type: "income",
        amount: 240000,
        lineId: ID.salaire,
        countsFor: JAN,
      }),
    ];
    const start = startOn("2026-12-15", {
      later: transactions.map((t) => t.id),
    });
    const january = exampleInput(JAN, start, { transactions });
    expect(dueItems(january, d("2027-01-05"))[0]).toMatchObject({
      lineId: ID.salaire,
      status: "settled",
    });
    // Not one the start let out (moved to janvier since): the opening holds it.
    expect(exampleInput(JAN, undefined, { transactions }).transactions).toEqual(
      [],
    );
    // Typed after the start, the balance given then already holds it.
    const late = transactions.map((t) => ({
      ...t,
      createdAt: "2026-12-16T09:00:00.000Z",
    }));
    expect(
      exampleInput(JAN, undefined, { transactions: late }).transactions,
    ).toEqual([]);
  });

  it("an automatic entry is judged by its date and `passed`", () => {
    const entry = row({
      id: idFor("transaction", [ID.telephone, DEC]),
      date: d("2026-12-15"),
      lineId: ID.telephone,
      amount: 1600,
      source: "automatic",
      occurrenceMonth: DEC,
      createdAt: "2026-12-14T23:00:00.000Z",
    });
    const kept = exampleInput(DEC, undefined, { transactions: [entry] });
    expect(kept.transactions).toEqual([entry]);
    const start = startOn("2026-12-15", { passed: [ID.telephone] });
    const gone = exampleInput(DEC, start, { transactions: [entry] });
    expect(gone.transactions).toEqual([]);
  });

  it("the same array without a start, one array per rows and start with one", () => {
    const none = exampleInput(DEC, null, { transactions: before });
    expect(countedRows(before, none)).toBe(before);
    expect(countedInput(before, none)).toEqual({ transactions: before });
    expect(countedRows(before, input)).toBe(countedRows(before, input));
    expect(countedRows(before, input)).toBe(input.transactions);
  });

  it("the input works out what the opening paid from its own rows", () => {
    const held = row({
      date: d("2026-12-10"),
      lineId: ID.telephone,
      countsFor: JAN,
    });
    const input = exampleInput(JAN, undefined, { transactions: [held] });
    expect(input.rules[0]?.paid).toEqual([
      { lineId: ID.telephone, month: JAN },
    ]);
    expect(plannedOf(input, ID.telephone)).toBeNull();
    expect(plannedOf(inputOfMonth(input, m("2027-02")), ID.telephone)).toBe(
      1600,
    );
    // The rules of an earlier read, the row deleted since.
    const gone = [{ ...held, deletedAt: AT }];
    const again = { ...input, ...countedInput(gone, input) };
    expect(again.rules[0]).not.toHaveProperty("paid");
    expect(plannedOf(again, ID.telephone)).toBe(1600);
    // Unchanged, the same array.
    expect(countedInput([held], input).rules).toBe(input.rules);
  });
});

describe("an account on a month of its own", () => {
  const accounts = [
    ...ACCOUNTS,
    account({
      id: ID.titres,
      name: "Titres-restaurant",
      kind: "mealVoucher",
      monthStart: [{ fromMonth: DEC, startDay: 2 }],
    }),
  ];
  const lines = LINES.map((l) =>
    l.id === ID.courses ? { ...l, defaultAccountId: ID.titres } : l,
  );
  const start = startOn("2027-01-03");

  it("its janvier holds the start, so janvier is shared and décembre empty", () => {
    const december = exampleInput(DEC, start, { accounts, lines });
    expect(plannedOf(december, ID.courses)).toBeNull();
    // 3 January → 1 February, 30 of 31 days.
    expect(plannedOf(inputOfMonth(december, JAN), ID.courses)).toBe(29000);
    expect(leftToSpend(december, d("2027-01-03")).leftToSpend).toBe(120000);
  });

  it("a dated line of it already paid: its janvier is ignored", () => {
    const dated = line({
      id: ID.extra,
      name: "Cantine",
      kind: "bill",
      amount: 4000,
      dueDay: 4,
      defaultAccountId: ID.titres,
    });
    const input = exampleInput(
      JAN,
      { ...start, passed: [ID.extra] },
      { accounts, lines: [...lines, dated] },
    );
    expect(ignoredIn(dated, JAN, input)).toBe(true);
    expect(ignoredIn(dated, m("2027-02"), input)).toBe(false);
  });
});

describe("what an ignored payment is to a purchase, a loan and a pot", () => {
  it("an instalment's counts as made", () => {
    const tv = line({
      id: ID.extra,
      name: "Télé",
      kind: "bill",
      amount: 22500,
      dueDay: 10,
      endMonth: m("2027-03"),
      instalmentTotal: 89999,
      instalmentCount: 4,
    });
    const progress = instalmentProgress(
      tv,
      exampleInput(DEC, undefined, { lines: [...LINES, tv] }),
    );
    expect(progress).toMatchObject({ made: 1, paid: 22500, toPay: 67499 });
    expect(progress.payments[0]).toEqual({
      month: DEC,
      amount: 22500,
      settled: true,
    });
  });

  it("a loan's counts as made", () => {
    const loan = account({
      id: ID.pret,
      name: "Prêt",
      kind: "loan",
      startingBalance: 40000,
      startingDate: d("2026-12-01"),
    });
    const payment = line({
      id: ID.extra,
      name: "Prêt",
      kind: "bill",
      amount: 20000,
      dueDay: 10,
      startMonth: m("2026-10"),
      endMonth: m("2027-02"),
      loanAccountId: ID.pret,
    });
    const input = exampleInput(DEC, undefined, {
      accounts: [...ACCOUNTS, loan],
      lines: [...LINES, payment],
    });
    expect(loanProgress(loan, input, 40000, TODAY)).toMatchObject({
      made: 3,
      total: 5,
      projectedEnd: "2027-02",
    });
  });

  it("a loan's, its row moved to a later month", () => {
    const loan = account({
      id: ID.pret,
      name: "Prêt",
      kind: "loan",
      startingBalance: 60000,
      startingDate: d("2026-12-01"),
    });
    const payment = line({
      id: ID.extra,
      name: "Prêt",
      kind: "bill",
      amount: 20000,
      dueDay: 10,
      startMonth: m("2026-10"),
      endMonth: m("2027-03"),
      loanAccountId: ID.pret,
    });
    const held = row({
      date: d("2026-12-12"),
      amount: 20000,
      lineId: ID.extra,
      countsFor: JAN,
    });
    const input = exampleInput(DEC, undefined, {
      accounts: [...ACCOUNTS, loan],
      lines: [...LINES, payment],
      transactions: [held],
    });
    // Octobre, novembre, décembre and janvier: février and mars are left.
    expect(loanProgress(loan, input, 40000, TODAY)).toMatchObject({
      made: 4,
      total: 6,
      projectedEnd: "2027-03",
    });
    expect(
      countsForMonth({ ...held, countsFor: null }, input.lines, input),
    ).toBe(DEC);
    // Typed on 5 January: the month of its due date, paid already or not.
    expect(
      countsForMonth(
        { ...held, date: d("2027-01-04"), countsFor: null },
        input.lines,
        input,
      ),
    ).toBe(JAN);
  });

  it("a pot's pace starts next month", () => {
    const lines = withLine(ID.epargne, { dueDay: 10 });
    const input = exampleInput(DEC, undefined, { lines });
    const pot = {
      ...(input.pots[0] as MonthInput["pots"][number]),
      targetAmount: 330000,
      targetMonth: m("2027-02"),
    };
    expect(potTargetPace(pot, input, TODAY)).toMatchObject({
      months: 2,
      projectedAtTarget: 320000,
      neededMonthly: 15000,
    });
  });

  it("a coming month reads a loan's every payment", () => {
    const loan = account({
      id: ID.pret,
      name: "Prêt",
      kind: "loan",
      startingBalance: 40000,
      startingDate: d("2026-12-01"),
    });
    const payment = line({
      id: ID.extra,
      name: "Prêt",
      kind: "bill",
      amount: 20000,
      dueDay: 10,
      loanAccountId: ID.pret,
    });
    const input = exampleInput(DEC, undefined, {
      accounts: [...ACCOUNTS, loan],
      lines: [...LINES, payment],
      transactions: [
        row({ date: d("2026-12-10"), lineId: ID.extra, amount: 20000 }),
      ],
    });
    expect(comingMonths(input, JAN, 1, TODAY)[0]?.loans).toEqual([
      { accountId: ID.pret, remaining: 0 },
    ]);
  });
});

describe("the close of décembre", () => {
  const transactions = [
    row({ date: d("2026-12-20"), lineId: ID.telephone, amount: 1800 }),
    row({ date: d("2026-12-22"), lineId: ID.courses, amount: 6000 }),
    row({ date: d("2026-12-23"), amount: 1200 }),
    row({ date: d("2026-12-24"), type: "income", amount: 500 }),
  ];
  const input = exampleInput(DEC, undefined, { transactions });

  it("leftover = opening − what was paid and spent", () => {
    expect(closePreview(input, [])).toMatchObject({
      opening: 120000,
      income: 500,
      bills: 1800,
      savings: 0,
      spending: 6000,
      unplanned: 1200,
      leftToSpend: 111500,
      leftover: 111500,
      planned: { income: 0, bills: 1600, savings: 0, spending: 20300 },
    });
    expect(closeSnapshot(closePreview(input, [])).opening).toBe(120000);
  });

  it("a row dated before the start, typed after the close, changes nothing", () => {
    const close: MonthClose = {
      id: ID.group,
      createdAt: "2027-01-05T09:00:00.000Z",
      updatedAt: "2027-01-05T09:00:00.000Z",
      month: DEC,
      closedAt: "2027-01-05T09:00:00.000Z",
      reopenedAt: null,
      leftoverChoice: null,
      snapshot: closeSnapshot(closePreview(input, [])),
      effects: {
        skippedLineIds: [],
        replacedOverrides: [],
        archivedLineIds: [],
        archivedAccountIds: [],
      },
      lateChangesIn: {},
    };
    const late = row({
      date: d("2026-12-10"),
      amount: 3000,
      beforePocket: true,
      createdAt: "2027-01-06T09:00:00.000Z",
    });
    const after = exampleInput(DEC, undefined, {
      transactions: [...transactions, late],
      closes: [close],
    });
    expect(closePreview(after, []).lateChange).toBe(0);
    expect(monthlyTotals(after, DEC, DEC)).toEqual([
      { month: DEC, income: 500, spending: 9000, saved: 0 },
    ]);
    expect(yearGridColumns(after, 2026, d("2027-01-06"))[0]).toMatchObject({
      status: "closed",
      endOfMonthActual: 111500,
      endOfMonthPlanned: 120000 - 1600 - 20300,
    });
  });
});

describe("the sum always holds", () => {
  it("left to spend = balances + income to come − bills to come", () => {
    const accounts = ACCOUNTS.slice(0, 2);
    const lines = LINES.filter((l) => l.kind !== "savings");
    const dated: [Id, "income" | "bill"][] = [
      [ID.salaire, "income"],
      [ID.loyer, "bill"],
      [ID.telephone, "bill"],
    ];
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            day: fc.integer({ min: 0, max: 20 }),
            type: fc.constantFrom("expense", "income", "refund"),
            amount: fc.integer({ min: 1, max: 50000 }),
            cash: fc.boolean(),
            target: fc.constantFrom(null, ID.courses, ID.loyer, ID.telephone),
          }),
          { maxLength: 12 },
        ),
        fc.array(fc.integer({ min: 1, max: 31 }), {
          minLength: 3,
          maxLength: 3,
        }),
        fc.integer({ min: 0, max: 20 }),
        (made, days, since) => {
          const start = startOn("2026-12-15");
          const today = addDays(start.day, since) as IsoDate;
          const transactions = made.map((r) =>
            row({
              date: addDays(start.day, r.day) as IsoDate,
              createdAt: `${addDays(start.day, r.day)}T20:00:00.000Z`,
              type: r.type as "expense" | "income" | "refund",
              amount: r.amount,
              accountId: r.cash ? ID.especes : ID.courant,
              lineId: r.type === "income" ? null : r.target,
              countsFor: DEC,
            }),
          );
          const input = exampleInput(DEC, start, {
            accounts,
            lines: lines.map((l) => {
              const at = dated.findIndex(([id]) => id === l.id);
              return at < 0 ? l : { ...l, dueDay: days[at] as number };
            }),
            transactions,
          });
          const balances = accounts.reduce(
            (sum, a) => sum + accountBalance(a, transactions),
            0,
          );
          const toCome = dueItems(input, today)
            .filter((i) => i.status !== "settled")
            .reduce(
              (sum, i) => sum + (i.kind === "income" ? i.planned : -i.planned),
              0,
            );
          expect(leftToSpend(input, today).leftToSpend).toBe(balances + toCome);
        },
      ),
    );
  });
});

describe("with no start", () => {
  it("no new key anywhere", () => {
    const input = exampleInput(DEC, null, {
      transactions: [row({ date: d("2026-12-10"), amount: 1200 })],
    });
    expect(firstMonthOf(input.rules)).toBeNull();
    expect("history" in input).toBe(false);
    expect("opening" in leftToSpend(input, TODAY)).toBe(false);
    expect("opening" in closePreview(input, [])).toBe(false);
    expect("opening" in planSummary(planFor(DEC, input))).toBe(false);
    expect("opening" in (comingMonths(input, DEC, 1, TODAY)[0] ?? {})).toBe(
      false,
    );
    expect(leftToSpend(input, TODAY)).toMatchObject({
      expectedIncome: 240000,
      committed: 78000 + 11600,
      spent: 1200,
    });
    expect(plannedOf(input, ID.courses)).toBe(30000);
    expect(ignoredIn(LINES[0] as Line, DEC, input)).toBe(false);
    const month: MonthKey = DEC;
    expect(countedRange(LINES[4] as Line, month, input)).toEqual(input.range);
  });
});
