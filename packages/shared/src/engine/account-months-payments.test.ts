// A change of an account's day never loses or doubles a payment (owner round
// 3, M1b): the month left without the line's day, the end that moves with it,
// and what instalments, loans, pots and subscriptions count from it.
import { describe, expect, it } from "vitest";
import type { Account, AccountMonthStart } from "../domain/accounts";
import type { Frequency, Line } from "../domain/lines";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { addMonths, type MonthStartRule, monthsBetween } from "./calendar";
import { subscriptionTotals } from "./month";
import { instalmentProgress, loanProgress, potTargetPace } from "./pots";
import {
  dayLeftOut,
  dueDate,
  instalmentMonths,
  lastMonthOf,
  plannedAmount,
  plannedIn,
  scheduledIn,
} from "./schedule";
import type { MonthInput } from "./types";

const m = (key: string) => key as MonthKey;
const NOV = m("2026-11");
const DEC = m("2026-12");
const JAN = m("2027-01");
const FEB = m("2027-02");
const CARD = X.accounts.carteTitresRestaurant;

const budget5: MonthStartRule[] = [{ fromMonth: m("2026-07"), startDay: 5 }];

/** The example world on the 5th, the voucher card on the given days. */
function world(monthStart: AccountMonthStart[], rules = budget5): MonthInput {
  return {
    ...buildMonthInput(W, DEC),
    rules,
    accounts: W.accounts.map((a) => (a.id === CARD ? { ...a, monthStart } : a)),
  };
}
/** The review's case: the budget's 5 until décembre, the 2nd from janvier. */
const cut = world([{ fromMonth: JAN, startDay: 2 }]);
const steady = world([]);

function lineOf(id: Id, changes: Partial<Line>): Line {
  const found = W.lines.find((l) => l.id === id);
  if (!found) throw new Error(`no line ${id}`);
  return { ...found, defaultAccountId: CARD, ...changes };
}
const bill = (changes: Partial<Line> = {}) =>
  lineOf(X.lines.loyer, {
    amount: 120000,
    dueDay: 3,
    startMonth: m("2026-07"),
    endMonth: null,
    ...changes,
  });

/** The months planned from `from`, `count` months on, with each one's date. */
function datesOf(line: Line, ctx: MonthInput, from = DEC, count = 14) {
  const dates: string[] = [];
  for (let i = 0; i < count; i += 1) {
    const month = addMonths(from, i);
    if (plannedIn(line, month, ctx)) {
      dates.push(`${month} ${dueDate(line, month, ctx)}`);
    }
  }
  return dates;
}

describe("a line the next month doesn't plan stays in the shortened month", () => {
  it("once: planned in décembre, on its last day", () => {
    const once = bill({ frequency: "once", anchorMonth: DEC });
    expect(datesOf(once, cut)).toEqual(["2026-12 2027-01-01"]);
    expect(plannedAmount(once, DEC, cut)).toBe(120000);
  });

  it("yearly: planned in décembre, then in décembre 2027", () => {
    const yearly = bill({
      frequency: "yearly",
      anchorMonth: DEC,
      startMonth: DEC,
    });
    expect(datesOf(yearly, cut)).toEqual([
      "2026-12 2027-01-01",
      "2027-12 2027-12-03",
    ]);
    expect(plannedAmount(yearly, DEC, cut)).toBe(120000);
  });

  it.each(["every2", "every3", "every6"] as const)("%s", (frequency) => {
    const line = bill({ frequency, anchorMonth: DEC, startMonth: DEC });
    expect(plannedIn(line, DEC, cut)).toBe(true);
    expect(dueDate(line, DEC, cut)).toBe("2027-01-01");
    expect(plannedIn(line, JAN, cut)).toBe(false);
  });

  it("archived in the shortened month: the next one won't plan it", () => {
    const archived = bill({ archivedAt: "2026-12-20T10:00:00.000Z" });
    expect(datesOf(archived, cut)).toEqual(["2026-12 2027-01-01"]);
    // Archived once janvier began: 3 January is janvier's.
    const later = bill({ archivedAt: "2027-01-03T10:00:00.000Z" });
    expect(datesOf(later, cut)).toEqual(["2027-01 2027-01-03"]);
  });
});

describe("a monthly line left out of a month keeps its day in the next", () => {
  it("from the 5th to the 2nd: 3 January once, in janvier", () => {
    expect(datesOf(bill(), cut, DEC, 3)).toEqual([
      "2027-01 2027-01-03",
      "2027-02 2027-02-03",
    ]);
    expect(dayLeftOut(bill(), DEC, cut)).toBe(true);
    expect(dayLeftOut(bill({ startMonth: JAN }), DEC, cut)).toBe(false);
    expect(dayLeftOut(bill({ endMonth: NOV }), DEC, cut)).toBe(false);
    expect(dayLeftOut(bill(), DEC, steady)).toBe(false);
  });

  it.each([29, 30])(
    "from the 31st to the 5th in février, day %i: one rent per calendar month",
    (dueDay) => {
      const ctx = world([
        { fromMonth: DEC, startDay: 31 },
        { fromMonth: FEB, startDay: 5 },
      ]);
      expect(datesOf(bill({ dueDay }), ctx, DEC, 4)).toEqual([
        `2026-12 2027-01-${dueDay}`,
        "2027-02 2027-02-28",
        `2027-03 2027-03-${dueDay}`,
      ]);
    },
  );

  it("a steady 31 plans every month", () => {
    const ctx = world([{ fromMonth: DEC, startDay: 31 }]);
    expect(datesOf(bill({ dueDay: 30 }), ctx, DEC, 5)).toEqual([
      "2026-12 2027-01-30",
      "2027-01 2027-02-27",
      "2027-02 2027-03-30",
      "2027-03 2027-04-29",
      "2027-04 2027-05-30",
    ]);
  });

  it("a change that moves no date of the month itself still plans once", () => {
    // Budget on the 31st, the account on the 30th from février: janvier runs
    // 31 January → 27 February on both, and février plans 28 February.
    const ctx = world(
      [{ fromMonth: FEB, startDay: 30 }],
      [{ fromMonth: m("2026-07"), startDay: 31 }],
    );
    expect(datesOf(bill({ dueDay: 30 }), ctx, JAN, 3)).toEqual([
      "2027-02 2027-02-28",
      "2027-03 2027-03-30",
    ]);
  });

  it("a lengthened month plans its day once", () => {
    const ctx = world([
      { fromMonth: DEC, startDay: 2 },
      { fromMonth: JAN, startDay: 10 },
    ]);
    expect(datesOf(bill({ dueDay: 5 }), ctx, DEC, 3)).toEqual([
      "2026-12 2026-12-05",
      "2027-01 2027-02-05",
      "2027-02 2027-03-05",
    ]);
  });
});

describe("a monthly line with an end keeps its number of payments", () => {
  it("ending in the shortened month: planned once, in janvier", () => {
    const line = bill({ endMonth: DEC });
    expect(lastMonthOf(line, cut)).toBe(JAN);
    expect(datesOf(line, cut)).toEqual(["2027-01 2027-01-03"]);
  });

  it("ended before, not started yet, or with no end: nothing moves", () => {
    expect(lastMonthOf(bill({ endMonth: NOV }), cut)).toBe(NOV);
    const later = bill({ startMonth: JAN, endMonth: m("2027-03") });
    expect(lastMonthOf(later, cut)).toBe("2027-03");
    expect(lastMonthOf(bill(), cut)).toBeNull();
    const yearly = bill({
      frequency: "yearly",
      anchorMonth: DEC,
      endMonth: DEC,
    });
    expect(lastMonthOf(yearly, cut)).toBe(DEC);
  });

  it("one month later for each month left out", () => {
    const twice = world([
      { fromMonth: JAN, startDay: 2 },
      { fromMonth: m("2027-03"), startDay: 10 },
      { fromMonth: m("2027-05"), startDay: 2 },
    ]);
    // Décembre (5 → 2) and avril (10 → 2) have no 3rd; the second one is
    // within the line only because the first moved its end.
    const line = bill({ startMonth: DEC, endMonth: m("2027-03") });
    expect(lastMonthOf(line, twice)).toBe("2027-05");
    expect(datesOf(line, twice)).toEqual([
      "2027-01 2027-01-03",
      "2027-02 2027-02-03",
      "2027-03 2027-04-03",
      "2027-05 2027-05-03",
    ]);
  });

  it("back to Comme le budget: its first months again", () => {
    const line = bill({ startMonth: DEC, endMonth: m("2027-03") });
    expect(lastMonthOf(line, cut)).toBe("2027-04");
    expect(lastMonthOf(line, steady)).toBe("2027-03");
    expect(datesOf(line, steady)[0]).toBe("2026-12 2027-01-03");
  });
});

describe("899,99 € in 4 at 225 €", () => {
  const computer = bill({
    amount: 22500,
    startMonth: DEC,
    endMonth: m("2027-03"),
    instalmentTotal: 89999,
    instalmentCount: 4,
  });
  const MONTHS = ["2027-01", "2027-02", "2027-03", "2027-04"].map(m);
  let seq = 0;
  const paid = (countsFor: MonthKey, amount: Cents, date: string) => {
    seq += 1;
    return {
      ...(W.transactions[0] as Transaction),
      id: `01939a00-0000-7000-8000-${String(seq).padStart(12, "0")}` as Id,
      type: "expense",
      amount,
      date: date as IsoDate,
      countsFor,
      lineId: computer.id,
      deletedAt: null,
    } as Transaction;
  };
  const progressOn = (ctx: MonthInput, transactions: Transaction[] = []) =>
    instalmentProgress(computer, { ...ctx, lines: [computer], transactions });

  it("the same four dates, the last payment the remainder", () => {
    expect(instalmentMonths(computer, steady)).toEqual([
      DEC,
      JAN,
      FEB,
      "2027-03",
    ]);
    expect(instalmentMonths(computer, cut)).toEqual(MONTHS);
    expect(datesOf(computer, cut).map((x) => x.slice(8))).toEqual(
      datesOf(computer, steady).map((x) => x.slice(8)),
    );
    expect(MONTHS.map((x) => plannedAmount(computer, x, cut))).toEqual([
      22500, 22500, 22500, 22499,
    ]);
    expect(plannedAmount(computer, DEC, cut)).toBe(0);
  });

  it("paid + to pay is the total, before and after each payment", () => {
    const rows: Transaction[] = [];
    for (let made = 0; made <= 4; made += 1) {
      const progress = progressOn(cut, rows);
      expect(progress).toMatchObject({ count: 4, made, lastMonth: "2027-04" });
      expect(progress.paid + progress.toPay).toBe(89999);
      const next = progress.payments[made];
      if (next) rows.push(paid(next.month, next.amount, `${next.month}-03`));
    }
  });

  it("a payment kept in the month left out is the next month's", () => {
    // Paid on 15 December for décembre, before the change of day.
    const progress = progressOn(cut, [paid(DEC, 22500, "2026-12-15")]);
    expect(progress).toMatchObject({ made: 1, paid: 22500, toPay: 67499 });
    expect(progress.payments[0]).toEqual({
      month: JAN,
      amount: 22500,
      settled: true,
    });
  });
});

// `account.monthStart` moves the stored amounts with their payments
// (`placeAgain`); the engine reads each in the month it is stored for.
describe("an amount set for a month is read in that month", () => {
  const uneven = bill({
    amount: 5000,
    startMonth: DEC,
    endMonth: m("2027-03"),
    instalmentTotal: 60000,
    instalmentCount: 4,
  });
  const set = (ctx: MonthInput, amounts: [MonthKey, Cents][]): MonthInput => ({
    ...ctx,
    overrides: amounts.map(([month, amount], i) => ({
      id: `01939b00-0000-7000-8000-${String(i).padStart(12, "0")}` as Id,
      createdAt: "2026-12-15T10:00:00.000Z",
      updatedAt: "2026-12-15T10:00:00.000Z",
      lineId: uneven.id,
      month,
      amount,
    })),
  });
  const payments = (line: Line, ctx: MonthInput) =>
    instalmentMonths(line, ctx).map((month) => [
      dueDate(line, month, ctx),
      plannedAmount(line, month, ctx),
    ]);

  it("Chaque paiement, 300, 200, 50 and 50 €: the same dates and amounts once moved", () => {
    const was = payments(
      uneven,
      set(steady, [
        [DEC, 30000],
        [JAN, 20000],
      ]),
    );
    expect(was).toEqual([
      ["2027-01-03", 30000],
      ["2027-02-03", 20000],
      ["2027-03-03", 5000],
      ["2027-04-03", 5000],
    ]);
    const moved = set(cut, [
      [JAN, 30000],
      [FEB, 20000],
    ]);
    expect(payments(uneven, moved)).toEqual(was);
  });

  it("an amount set after the change is that month's, not the next payment's", () => {
    const skipped = set(cut, [
      [JAN, 30000],
      [FEB, 0],
    ]);
    expect(payments(uneven, skipped)).toEqual([
      ["2027-01-03", 30000],
      ["2027-02-03", 0],
      ["2027-03-03", 5000],
      ["2027-04-03", 25000],
    ]);
    const rent = bill();
    const noJanuary = set(cut, [[JAN, 0]]);
    expect(plannedAmount(rent, JAN, noJanuary)).toBe(0);
    expect(plannedAmount(rent, FEB, noJanuary)).toBe(120000);
  });
});

describe("what counts payments reads the same months", () => {
  it("a loan: its payments made and in all, its end moved", () => {
    const loan = W.accounts.find((a) => a.id === X.accounts.pretAuto);
    if (!loan) throw new Error("example world");
    const line = lineOf(X.lines.pretAuto, { dueDay: 3 });
    const at = (ctx: MonthInput, month: MonthKey) =>
      loanProgress(
        loan as Account,
        { ...ctx, month, lines: [line], transactions: [] },
        324000,
        `${month}-10` as IsoDate,
      );
    expect(at(steady, DEC)).toMatchObject({ made: 32, total: 48 });
    expect(at(cut, DEC)).toMatchObject({
      made: 32,
      total: 48,
      endMonth: "2028-04",
      remainingPayments: 15,
      projectedEnd: "2028-03",
    });
    expect(at(steady, DEC)).toMatchObject({
      endMonth: "2028-03",
      projectedEnd: "2028-02",
    });
    expect(at(cut, JAN).made).toBe(32);
    expect(at(cut, FEB).made).toBe(33);
  });

  it("a pot fed until the shortened month still gets its last payment", () => {
    const voyage = W.pots.find((p) => p.id === X.pots.voyage);
    if (!voyage) throw new Error("example world");
    const line = lineOf(X.lines.voyage, {
      dueDay: 3,
      amount: 20000,
      endMonth: DEC,
    });
    const pace = potTargetPace(
      { ...voyage, balance: 100000, owedBack: 0 },
      { ...cut, month: JAN, lines: [line], transactions: [] },
      "2027-01-06" as IsoDate,
    );
    expect(pace).toMatchObject({ monthly: 20000, projectedAtTarget: 120000 });
  });

  it("subscriptions: a year is twelve payments, an end keeps its count", () => {
    const year = (line: Line, month: MonthKey, ctx: MonthInput) =>
      subscriptionTotals([line], month, ctx).yearly;
    const sub = bill({ amount: 1000, subscription: true });
    expect(year(sub, DEC, steady)).toBe(12000);
    expect(year(sub, DEC, cut)).toBe(12000);
    expect(year(sub, m("2026-09"), cut)).toBe(12000);
    const ending = { ...sub, endMonth: FEB };
    expect(year(ending, DEC, steady)).toBe(3000);
    expect(year(ending, DEC, cut)).toBe(3000); // janvier, février, mars
    expect(year(ending, m("2027-03"), cut)).toBe(1000);
    const yearly = {
      ...sub,
      frequency: "yearly" as const,
      anchorMonth: DEC,
      startMonth: DEC,
    };
    expect(year(yearly, DEC, cut)).toBe(1000);
  });
});

// Every start day before and after, every due day. The change is at janvier
// or at février (the short month); the steady calendar is the old day alone.
describe("any change of day", () => {
  const START = NOV;
  const MONTHS = Array.from({ length: 7 }, (_, i) => addMonths(START, i));
  /** Nearly 30 000 changes a test: time for a loaded machine. */
  const SLOW = 30_000;
  const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

  /** The calendar months of the dates planned, in order. */
  const paidIn = (line: Line, ctx: MonthInput) =>
    MONTHS.filter((month) => plannedIn(line, month, ctx)).map((month) =>
      dueDate(line, month, ctx)?.slice(0, 7),
    );

  /** The changes (the first few) that fail `test`, for the line of a due day. */
  function failing(
    at: MonthKey,
    lineOn: (dueDay: number) => Line,
    test: (args: {
      before: number;
      after: number;
      line: Line & { dueDay: number };
      was: (string | undefined)[];
      changed: MonthInput;
    }) => boolean,
  ): string[] {
    const failures: string[] = [];
    for (const before of DAYS) {
      const first = { fromMonth: m("2026-07"), startDay: before };
      const old = world([first]);
      const changes = DAYS.map((after) => ({
        after,
        changed: world([first, { fromMonth: at, startDay: after }]),
      }));
      for (const dueDay of DAYS) {
        const line = { ...lineOn(dueDay), dueDay };
        const was = paidIn(line, old);
        for (const { after, changed } of changes) {
          if (!test({ before, after, line, was, changed })) {
            failures.push(`${before} → ${after} in ${at}, day ${dueDay}`);
          }
        }
      }
    }
    return failures.slice(0, 5);
  }

  it.each([JAN, FEB])(
    "monthly, a new day in %s: no calendar month paid twice, none lost",
    (at) => {
      const lineOn = (dueDay: number) => bill({ dueDay, startMonth: START });
      expect(
        failing(at, lineOn, ({ before, after, line, was, changed }) => {
          const now = paidIn(line, changed);
          if (new Set(now).size !== now.length) return false;
          // The shown months stop at the same one, a date may be a month on.
          const last = now.at(-1) ?? "";
          const lost = was.filter((x) => x && x <= last && !now.includes(x));
          // A month lengthened over its day twice plans it once (design §4).
          const twice = before <= line.dueDay && line.dueDay < after;
          return lost.length === (twice ? 1 : 0);
        }),
      ).toEqual([]);
    },
    SLOW,
  );

  it.each([JAN, FEB])(
    "monthly with an end, a new day in %s: the same number of payments, the same dates when shortened",
    (at) => {
      // Ending in the last month of the old day, the one a change cuts.
      const endMonth = addMonths(at, -1);
      const lineOn = (dueDay: number) =>
        bill({ dueDay, startMonth: START, endMonth });
      expect(
        failing(at, lineOn, ({ before, after, line, was, changed }) => {
          const now = paidIn(line, changed);
          return (
            was.length === monthsBetween(START, at) &&
            now.length === was.length &&
            (after > before || now.join() === was.join())
          );
        }),
      ).toEqual([]);
    },
    SLOW,
  );

  it.each<Frequency>(["once", "every2", "every3", "every6", "yearly"])(
    "%s: the months it planned, with and without an end",
    (frequency) => {
      for (const at of [JAN, FEB]) {
        // Due in the month the change cuts.
        const month = addMonths(at, -1);
        const lineOn = (dueDay: number) =>
          bill({ dueDay, frequency, anchorMonth: month });
        expect(
          failing(at, lineOn, ({ line, changed }) => {
            const ended = { ...line, endMonth: month };
            return (
              plannedIn(line, month, changed) &&
              !plannedIn(line, at, changed) &&
              plannedIn(ended, month, changed) &&
              !scheduledIn(ended, at, changed)
            );
          }),
        ).toEqual([]);
      }
    },
    SLOW,
  );
});
