// The month's formulas with an account on a month of its own (owner round 3,
// design §4, M2): each line reads its own dates, the budget's figures don't move.
import { describe, expect, it } from "vitest";
import type { LineOverride } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { ownMonthExpense, ownMonthWorld } from "../fixtures/own-month";
import { potTileView } from "../ui/accounts";
import { ownRange } from "./account-months";
import { loanRemaining } from "./balances";
import { weekOf } from "./calendar";
import { checkInMonths, weekReview } from "./checkin";
import { isSettled, likelyLines } from "./logging";
import {
  dueToday,
  leftToSpend,
  lineProgress,
  moveMoney,
  progressToday,
} from "./month";
import { loanProgress, potTargetPace } from "./pots";
import { comingMonths, milestones } from "./projection";
import type { MonthInput } from "./types";

const DEC = "2026-12" as MonthKey;
const JAN = "2027-01" as MonthKey;
const d = (date: string) => date as IsoDate;
const COURSES = X.lines.courses;
const TITRES = X.lines.titresRestaurant;

const inputOf = (
  month: MonthKey,
  startDay: number | null = 2,
  rows: ReturnType<typeof ownMonthExpense>[] = [],
): MonthInput => {
  const world = ownMonthWorld(startDay);
  return buildMonthInput(
    { ...world, transactions: [...world.transactions, ...rows] },
    month,
  );
};
const of = <T extends { lineId: Id }>(rows: T[], id: Id): T => {
  const row = rows.find((r) => r.lineId === id);
  if (!row) throw new Error(`no row for ${id}`);
  return row;
};
const courses3 = ownMonthExpense({ date: d("2027-01-03") });
const extra = (month: MonthKey, updatedAt: string): LineOverride => ({
  id: "0193a5b2-7c00-7000-8000-00000000ee01" as Id,
  lineId: COURSES,
  month,
  amount: 1000,
  createdAt: updatedAt,
  updatedAt,
});

describe("ownRange", () => {
  it("the line's own dates, the budget's without a setting", () => {
    const line = of(
      inputOf(DEC).lines.map((l) => ({ ...l, lineId: l.id })),
      COURSES,
    );
    expect(ownRange(line, DEC, inputOf(DEC))).toMatchObject({
      start: "2026-12-02",
      end: "2027-01-01",
    });
    expect(ownRange(line, DEC, inputOf(DEC, null))).toMatchObject({
      start: "2026-12-05",
      end: "2027-01-04",
    });
  });
});

describe("lineProgress", () => {
  it("says the month it is for", () => {
    expect(of(lineProgress(inputOf(DEC), d("2026-12-10")), COURSES).month).toBe(
      DEC,
    );
    expect(of(lineProgress(inputOf(JAN), d("2026-12-10")), COURSES).month).toBe(
      JAN,
    );
  });

  it("décembre on 4 January: the week nearest its own end, 28 December → 3 January", () => {
    const today = d("2027-01-04");
    expect(of(lineProgress(inputOf(DEC), today), COURSES).week).toMatchObject({
      start: "2026-12-28",
      end: "2027-01-03",
    });
    expect(
      of(lineProgress(inputOf(DEC, null), today), COURSES).week,
    ).toMatchObject({ start: "2027-01-04", end: "2027-01-10" });
  });

  it("an extra moved after its month ended shows on its last week", () => {
    const input = {
      ...inputOf(DEC),
      overrides: [extra(DEC, "2027-01-04T10:00:00.000Z")],
    };
    expect(
      of(lineProgress(input, d("2027-01-04")), COURSES).week?.planned,
    ).toBe(4500);
  });
});

describe("leftToSpend", () => {
  it("décembre leaves a Courses row of 3 January out, and still runs to 4 January", () => {
    const today = d("2027-01-03");
    const own = leftToSpend(inputOf(DEC, 2, [courses3]), today);
    expect(own.spent).toBe(leftToSpend(inputOf(DEC), today).spent);
    expect(own.daysLeft).toBe(2);
    expect(leftToSpend(inputOf(JAN, 2, [courses3]), today).spent).toBe(2000);
    expect(leftToSpend(inputOf(DEC, null, [courses3]), today).spent).toBe(
      own.spent + 2000,
    );
  });
});

describe("moveMoney", () => {
  it("into Courses for janvier starts from 14000, its own 4 Wednesdays", () => {
    const input = inputOf(JAN);
    expect(moveMoney(input, X.lines.sorties, COURSES, 1000)[1]).toEqual({
      lineId: COURSES,
      month: JAN,
      amount: 1000,
    });
    expect(moveMoney(input, COURSES, null, 14000)).toEqual([
      { lineId: COURSES, month: JAN, amount: -14000 },
    ]);
    expect(() => moveMoney(input, COURSES, null, 14001)).toThrow(RangeError);
    // The budget's janvier holds 5 Wednesdays.
    expect(moveMoney(inputOf(JAN, null), COURSES, null, 17500)).toHaveLength(1);
  });
});

describe("today, each line in its own month", () => {
  it("3 January: Courses shows janvier, the others décembre, in plan order", () => {
    const today = d("2027-01-03");
    const rows = progressToday(inputOf(DEC, 2, [courses3]), today);
    expect(of(rows, COURSES)).toMatchObject({
      month: JAN,
      planned: 14000,
      spent: 2000,
    });
    expect(of(rows, X.lines.sorties).month).toBe(DEC);
    expect(rows.map((r) => r.lineId)).toEqual(
      lineProgress(inputOf(DEC), today).map((r) => r.lineId),
    );
  });

  it("3 January: Titres-restaurant is due for janvier; a décembre item still to validate stays", () => {
    const today = d("2027-01-03");
    const input = inputOf(DEC);
    const without = {
      ...input,
      transactions: input.transactions.filter(
        (t) => !(t.lineId === TITRES && t.date >= "2026-12-01"),
      ),
    };
    const items = (i: MonthInput) =>
      dueToday(i, today)
        .filter((x) => x.lineId === TITRES)
        .map((x) => [x.month, x.dueDate, x.status]);
    expect(items(input)).toEqual([[JAN, "2027-01-02", "due"]]);
    expect(items(without)).toEqual([
      [DEC, "2026-12-02", "due"],
      [JAN, "2027-01-02", "due"],
    ]);
    const dates = dueToday(without, today).map((x) => x.dueDate);
    expect(dates).toEqual([...dates].sort());
  });

  it("an account on the 10th: on 7 January Courses is still in décembre", () => {
    const row = of(progressToday(inputOf(JAN, 10), d("2027-01-07")), COURSES);
    expect(row).toMatchObject({ month: DEC, week: { start: "2027-01-04" } });
  });

  it("no setting: lineProgress and dueItems themselves", () => {
    const today = d("2027-01-03");
    const input = inputOf(DEC, null);
    expect(progressToday(input, today)).toEqual(lineProgress(input, today));
  });
});

describe("the weekly check-in", () => {
  const week = weekOf(d("2026-12-27")); // 21 → 27 December
  const review = (today: string, w = week, startDay: number | null = 2) => {
    const budget = today >= "2027-01-05" ? JAN : DEC;
    const input = inputOf(budget, startDay);
    return weekReview(
      input,
      w,
      d(today),
      ...checkInMonths(w, d(today), input).map((m) => inputOf(m, startDay)),
    );
  };

  it("reads the next month as soon as an account reaches it", () => {
    expect(checkInMonths(week, d("2026-12-27"), inputOf(DEC))).toEqual([JAN]);
    expect(checkInMonths(week, d("2026-12-27"), inputOf(DEC, null))).toEqual(
      [],
    );
    // An account later than the budget is still in décembre.
    expect(
      checkInMonths(weekOf(d("2027-01-12")), d("2027-01-12"), inputOf(JAN, 20)),
    ).toEqual([DEC]);
  });

  it("21 → 27 December: next week holds Titres-restaurant of 2 January, once", () => {
    const due = review("2026-12-27").dueNextWeek.filter(
      (x) => x.lineId === TITRES,
    );
    expect(due.map((x) => [x.month, x.dueDate])).toEqual([[JAN, "2027-01-02"]]);
  });

  it("4 → 10 January, décembre's last budget day: Courses once, in its plan order", () => {
    const w = weekOf(d("2027-01-04"));
    const lines = review("2027-01-04", w).weeklyLines;
    expect(lines.filter((l) => l.lineId === COURSES)).toEqual([
      { lineId: COURSES, planned: 3500, spent: 0 },
    ]);
    expect(lines.map((l) => l.lineId)).toEqual(
      review("2027-01-04", w, null).weeklyLines.map((l) => l.lineId),
    );
  });

  it("janvier's extra moved on 3 January counts in its week", () => {
    const today = d("2027-01-03");
    const w = weekOf(today);
    const withExtra = (m: MonthKey) => ({
      ...inputOf(m),
      overrides: [extra(JAN, "2027-01-03T10:00:00.000Z")],
    });
    const r = weekReview(withExtra(DEC), w, today, withExtra(JAN));
    expect(of(r.weeklyLines, COURSES).planned).toBe(4500);
  });
});

describe("Add's likely lines", () => {
  const titres = (today: string, startDay: number | null, month: MonthKey) =>
    likelyLines({
      mode: "income",
      month,
      today: d(today),
      ctx: inputOf(month, startDay),
    }).find((l) => l.line.id === TITRES);

  it("3 January: janvier's Titres-restaurant is due, though décembre's is settled", () => {
    const input = inputOf(DEC);
    const line = input.lines.find((l) => l.id === TITRES);
    if (!line) throw new Error("no line");
    expect(isSettled(line, DEC, input)).toBe(true);
    expect(titres("2027-01-03", 2, DEC)?.due).toBe(true);
    expect(titres("2027-01-03", null, DEC)?.due).toBe(false);
  });

  it("a month that isn't today's is read as asked", () => {
    expect(titres("2027-01-03", 2, "2027-02" as MonthKey)?.due).toBe(false);
  });
});

describe("comingMonths", () => {
  it("a saving of the line's own janvier already made on 3 January isn't added again", () => {
    const base = inputOf(DEC);
    const line = base.lines.find((l) => l.id === X.lines.voyage);
    const card = X.accounts.carteTitresRestaurant;
    if (!line?.potId) throw new Error("no savings line");
    const lines = base.lines.map((l) =>
      l.id === line.id ? { ...l, dueDay: 2, defaultAccountId: card } : l,
    );
    const made = ownMonthExpense({
      date: d("2027-01-02"),
      type: "transfer",
      lineId: line.id,
      amount: line.amount,
      toPotId: line.potId,
    });
    const janvier = (transactions: MonthInput["transactions"]) =>
      comingMonths(
        { ...base, lines, transactions },
        JAN,
        1,
        d("2027-01-03"),
      )[0]?.pots.find((p) => p.potId === line.potId)?.balance ?? 0;
    // `base.pots` are today's balances either way: the row itself only settles.
    expect(
      janvier(base.transactions) - janvier([...base.transactions, made]),
    ).toBe(line.amount);
  });

  // The card on the 10th: on 7 January it is still in décembre, whose saving
  // and car loan payment are due on 8 January.
  describe("an account later than the budget, its décembre not paid yet", () => {
    const card = X.accounts.carteTitresRestaurant;
    const { voyage, pretAuto } = X.lines;
    const own = ownMonthWorld(10);
    const lines = own.lines.map((l) =>
      l.id === voyage || l.id === pretAuto
        ? { ...l, dueDay: 8, defaultAccountId: card, endMonth: null }
        : l,
    );
    const potId = lines.find((l) => l.id === voyage)?.potId as Id;
    const amountOf = (id: Id) => lines.find((l) => l.id === id)?.amount ?? 0;
    // Nothing of the card's décembre, 10 December → 9 January, is logged.
    const unpaid = own.transactions.filter(
      (t) =>
        !(
          (t.lineId === voyage || t.lineId === pretAuto) &&
          t.date >= "2026-12-10"
        ),
    );
    const paid = [
      ownMonthExpense({
        id: "0193a5b2-7c00-7000-8000-f00000000a01" as Id,
        date: d("2027-01-08"),
        type: "transfer",
        lineId: voyage,
        amount: amountOf(voyage),
        toPotId: potId,
      }),
      ownMonthExpense({
        id: "0193a5b2-7c00-7000-8000-f00000000a02" as Id,
        date: d("2027-01-08"),
        lineId: pretAuto,
        amount: amountOf(pretAuto),
      }),
    ];
    const at = (
      today: string,
      transactions: MonthInput["transactions"],
      patch: Partial<typeof own> = {},
    ) => {
      const input = buildMonthInput(
        { ...own, lines, transactions, ...patch },
        JAN,
      );
      const months = comingMonths(input, JAN, 2, d(today));
      return {
        pots: months.map(
          (m) => m.pots.find((p) => p.potId === potId)?.balance ?? 0,
        ),
        loans: months.map(
          (m) =>
            m.loans.find((l) => l.accountId === X.accounts.pretAuto)?.remaining,
        ),
        margins: months.map((m) => m.margin),
        loanEnd: milestones(input, JAN, 24, d(today)).find(
          (m) => m.kind === "loanEnd" && m.lineId === pretAuto,
        )?.month,
      };
    };

    it("the same figures before and after the two payments", () => {
      const before = at("2027-01-07", unpaid);
      expect(before).toEqual(at("2027-01-08", [...unpaid, ...paid]));
      expect(before.pots[0]).toBe(202000);
      expect(before.loans[0]).toBe(302400);
      expect(before.loanEnd).toBe("2028-03");
    });

    it("décembre over for the card too: a payment never made isn't awaited", () => {
      const late = at("2027-01-10", unpaid);
      expect(late.pots[0]).toBe(182000);
      expect(late.loans[0]).toBe(324000);
      expect(late.loanEnd).toBe("2028-04");
    });

    it("a skipped payment, or a closed décembre, adds nothing", () => {
      const skipped = at("2027-01-07", unpaid, {
        overrides: [
          {
            ...extra(DEC, "2027-01-06T10:00:00.000Z"),
            lineId: voyage,
            amount: 0,
          },
        ],
      });
      expect(skipped.pots[0]).toBe(182000);
      const [close] = own.closes;
      if (!close) throw new Error("no close");
      const closed = at("2027-01-07", unpaid, {
        closes: [...own.closes, { ...close, month: DEC, reopenedAt: null }],
      });
      expect(closed.pots[0]).toBe(182000);
    });

    it("a bill its pot pays comes out of the pot, not out of janvier's margin", () => {
      const netflix = X.lines.netflix;
      const world = (transactions: MonthInput["transactions"]) => ({
        transactions,
        lines: lines.map((l) =>
          l.id === netflix
            ? {
                ...l,
                amount: 300000,
                dueDay: 9,
                defaultAccountId: card,
                paidFromPotId: potId,
                endMonth: DEC,
              }
            : l,
        ),
      });
      const without = unpaid.filter(
        (t) => !(t.lineId === netflix && t.date >= "2026-12-05"),
      );
      const input = buildMonthInput({ ...own, ...world(without) }, JAN);
      const today = d("2027-01-07");
      const [janvier] = comingMonths(input, JAN, 1, today);
      // 1 620 today + 200 of décembre, all taken on 9 January; then janvier's 200.
      expect(janvier?.pots.find((p) => p.potId === potId)?.balance).toBe(20000);
      const free = buildMonthInput(
        {
          ...own,
          lines: lines.filter((l) => l.id !== netflix),
          transactions: without,
        },
        JAN,
      );
      expect(janvier?.margin).toBe(
        comingMonths(free, JAN, 1, today)[0]?.margin,
      );
      expect(
        milestones(input, JAN, 1, today).filter((m) => m.lineId === netflix),
      ).toEqual([]);
    });
  });
});

describe("potTargetPace, an account ahead of the budget", () => {
  const card = X.accounts.carteTitresRestaurant;
  const line = ownMonthWorld(2).lines.find((l) => l.id === X.lines.voyage);
  if (!line?.potId) throw new Error("no savings line");
  const potId = line.potId;
  const FEB = "2027-02" as MonthKey;
  const made = (date: string) =>
    ownMonthExpense({
      date: d(date),
      type: "transfer",
      lineId: line.id,
      amount: 20000,
      toPotId: potId,
    });
  const pace = (
    startDay: number | null,
    rows: ReturnType<typeof ownMonthExpense>[],
    patch: { targetMonth: MonthKey; targetAmount?: number } = {
      targetMonth: FEB,
    },
  ) => {
    const input = inputOf(DEC, startDay);
    const pot = input.pots.find((p) => p.id === potId);
    if (!pot) throw new Error("no pot");
    return potTargetPace(
      { ...pot, balance: 100000, owedBack: 0, targetAmount: 300000, ...patch },
      {
        ...input,
        lines: [{ ...line, amount: 20000, dueDay: 2, defaultAccountId: card }],
        transactions: rows,
      },
      d("2027-01-03"),
    );
  };
  const both = [made("2026-12-02"), made("2027-01-02")];

  it("décembre and janvier both made on 3 January: only février is left", () => {
    expect(pace(2, both)).toMatchObject({
      months: 1,
      projectedAtTarget: 120000,
      neededMonthly: 200000,
      reachedIn: null,
    });
    expect(
      pace(2, both, { targetMonth: FEB, targetAmount: 120000 }).reachedIn,
    ).toBe(FEB);
    // Nothing left before a target in janvier.
    expect(pace(2, both, { targetMonth: JAN })).toMatchObject({
      months: 0,
      projectedAtTarget: 100000,
      neededMonthly: null,
    });
  });

  it("janvier's not made yet: both months are left", () => {
    expect(pace(2, [made("2026-12-02")])).toMatchObject({
      months: 2,
      projectedAtTarget: 140000,
      neededMonthly: 100000,
    });
  });

  it("a provision's bill already paid for janvier: the target is the next one", () => {
    const input = inputOf(DEC);
    const pot = input.pots.find((p) => p.id === potId);
    const bill = input.lines.find((l) => l.id === X.lines.netflix);
    if (!pot || !bill) throw new Error("no pot or bill");
    const rows = [made("2026-12-02"), made("2027-01-02")].map((t) => ({
      ...t,
      type: "expense" as const,
      toPotId: null,
      lineId: bill.id,
    }));
    expect(
      potTargetPace(
        pot,
        {
          ...input,
          lines: [
            {
              ...bill,
              dueDay: 2,
              defaultAccountId: card,
              paidFromPotId: potId,
            },
          ],
          transactions: rows,
        },
        d("2027-01-03"),
      ),
    ).toMatchObject({ targetMonth: FEB, fromBill: bill.id });
  });
});

// The card on the 10th: on 7 January it is still in décembre, whose saving is
// due on 8 January.
describe("potTargetPace, an account later than the budget", () => {
  const card = X.accounts.carteTitresRestaurant;
  const { voyage, netflix } = X.lines;
  const JUNE = "2027-06" as MonthKey;
  const own = ownMonthWorld(10);
  const lines = own.lines.map((l) =>
    l.id === voyage
      ? { ...l, dueDay: 8, defaultAccountId: card, endMonth: null }
      : l,
  );
  const potId = lines.find((l) => l.id === voyage)?.potId as Id;
  const unpaid = own.transactions.filter(
    (t) =>
      !(
        (t.lineId === voyage && t.date >= "2026-12-10") ||
        (t.lineId === netflix && t.date >= "2026-12-05")
      ),
  );
  const saved = ownMonthExpense({
    id: "0193a5b2-7c00-7000-8000-f00000000a01" as Id,
    date: d("2027-01-08"),
    type: "transfer",
    lineId: voyage,
    amount: 20000,
    toPotId: potId,
  });
  const inputAt = (patch: Partial<typeof own> = {}) =>
    buildMonthInput({ ...own, lines, transactions: unpaid, ...patch }, JAN);
  const pace = (
    today: string,
    patch: Partial<typeof own> = {},
    target: { targetMonth: MonthKey; targetAmount: number } = {
      targetMonth: JUNE,
      targetAmount: 300000,
    },
  ) => {
    const input = inputAt(patch);
    const pot = input.pots.find((p) => p.id === potId);
    if (!pot) throw new Error("no pot");
    return potTargetPace({ ...pot, ...target }, input, d(today));
  };
  const paid = { transactions: [...unpaid, saved] };

  it("the same figures before and after décembre's saving, as Les mois à venir", () => {
    const before = pace("2027-01-07");
    expect(before).toMatchObject({
      months: 6,
      projectedAtTarget: 302000,
      neededMonthly: null,
      reachedIn: JUNE,
    });
    expect(pace("2027-01-08", paid)).toEqual(before);
    expect(
      comingMonths(inputAt(), JUNE, 1, d("2027-01-07"))[0]?.pots.find(
        (p) => p.potId === potId,
      )?.balance,
    ).toBe(302000);
  });

  it("what is still needed, and a target décembre's saving reaches, too", () => {
    const more = { targetMonth: JUNE, targetAmount: 400000 };
    const before = pace("2027-01-07", {}, more);
    // (4 000 − 1 620 − 200) ÷ 6 = 363,33.
    expect(before.neededMonthly).toBe(36400);
    expect(pace("2027-01-08", paid, more)).toEqual(before);
    const near = { targetMonth: JUNE, targetAmount: 182000 };
    expect(pace("2027-01-07", {}, near).reachedIn).toBe(JAN);
    expect(pace("2027-01-08", paid, near).reachedIn).toBe(JAN);
  });

  it("over for the card too, skipped, or décembre closed: nothing more to come", () => {
    expect(pace("2027-01-10").projectedAtTarget).toBe(282000);
    const skipped = {
      ...extra(DEC, "2027-01-06T10:00:00.000Z"),
      lineId: voyage,
      amount: 0,
    };
    expect(pace("2027-01-07", { overrides: [skipped] }).projectedAtTarget).toBe(
      282000,
    );
    const [close] = own.closes;
    if (!close) throw new Error("no close");
    expect(
      pace("2027-01-07", {
        closes: [...own.closes, { ...close, month: DEC, reopenedAt: null }],
      }).projectedAtTarget,
    ).toBe(282000);
  });

  it("a provision's décembre bill not paid yet is its target, then janvier's", () => {
    const withBill = lines.map((l) =>
      l.id === netflix
        ? {
            ...l,
            amount: 170000,
            dueDay: 9,
            defaultAccountId: card,
            paidFromPotId: potId,
          }
        : l,
    );
    // 1 620 today + 200 of décembre, against a bill of 1 700 on 9 January.
    expect(pace("2027-01-07", { lines: withBill })).toMatchObject({
      fromBill: netflix,
      targetMonth: DEC,
      targetAmount: 170000,
      months: 0,
      projectedAtTarget: 182000,
      neededMonthly: null,
      reachedIn: DEC,
    });
    const bill = ownMonthExpense({
      id: "0193a5b2-7c00-7000-8000-f00000000a03" as Id,
      date: d("2027-01-09"),
      lineId: netflix,
      amount: 170000,
      paidFromPotId: potId,
    });
    expect(
      pace("2027-01-09", {
        lines: withBill,
        transactions: [...unpaid, saved, bill],
      }),
    ).toMatchObject({ fromBill: netflix, targetMonth: JAN });
    // Never paid, and décembre over for the card: janvier's is the next one.
    expect(pace("2027-01-10", { lines: withBill }).targetMonth).toBe(JAN);
  });

  describe("the target month is the one the budget has just left", () => {
    const target = { targetMonth: DEC, targetAmount: 182000 };
    const tile = (today: string, patch: Partial<typeof own> = {}) => {
      const input = inputAt(patch);
      const pot = input.pots.find((p) => p.id === potId);
      if (!pot) throw new Error("no pot");
      const aimed = { ...pot, ...target };
      return potTileView(
        aimed,
        potTargetPace(aimed, input, d(today)),
        "Livret A",
        { current: JAN },
      );
    };

    it("its saving still to come reaches it: not missed", () => {
      expect(pace("2027-01-07", {}, target)).toMatchObject({
        months: 0,
        projectedAtTarget: 182000,
        neededMonthly: null,
        reachedIn: DEC,
      });
      expect(tile("2027-01-07").fact).toBeNull();
      expect(tile("2027-01-08", paid).projection?.text).toBe(
        "Objectif atteint",
      );
    });

    it("no saving to come, over for the card, skipped or closed: missed, as a fact", () => {
      const missed = { kind: "short", text: expect.stringMatching(/^Il manq/) };
      expect(tile("2027-01-10").fact).toEqual(missed);
      const skipped = {
        ...extra(DEC, "2027-01-06T10:00:00.000Z"),
        lineId: voyage,
        amount: 0,
      };
      expect(tile("2027-01-07", { overrides: [skipped] }).fact).toEqual(missed);
      const [close] = own.closes;
      if (!close) throw new Error("no close");
      expect(
        tile("2027-01-07", {
          closes: [...own.closes, { ...close, month: DEC, reopenedAt: null }],
        }).fact,
      ).toEqual(missed);
      // A target before the month still to come: its own savings are all in.
      expect(
        pace(
          "2027-01-07",
          {},
          { ...target, targetMonth: "2026-11" as MonthKey },
        ).projectedAtTarget,
      ).toBeNull();
    });
  });
});

describe("loanProgress, an account ahead of or behind the budget", () => {
  const { pretAuto } = X.lines;
  const loan = exampleWorld.accounts.find((a) => a.id === X.accounts.pretAuto);
  if (!loan) throw new Error("no loan");
  /** The car loan on the card, met before Pocket's first month; its rows are `payments`. */
  const at = (
    startDay: number,
    dueDay: number,
    month: MonthKey,
    today: string,
    payments: string[],
    patch: Partial<ReturnType<typeof ownMonthWorld>> = {},
  ) => {
    const own = ownMonthWorld(startDay);
    const input = buildMonthInput(
      {
        ...own,
        lines: own.lines.map((l) =>
          l.id === pretAuto
            ? {
                ...l,
                dueDay,
                defaultAccountId: X.accounts.carteTitresRestaurant,
                startMonth: "2026-06" as MonthKey,
              }
            : l,
        ),
        transactions: [
          ...own.transactions.filter((t) => t.lineId !== pretAuto),
          ...payments.map((date) =>
            ownMonthExpense({ date: d(date), lineId: pretAuto, amount: 21600 }),
          ),
        ],
        ...patch,
      },
      month,
    );
    const owed = input.accounts.find((a) => a.id === loan.id) ?? loan;
    const left = loanRemaining(owed, input.transactions, input.lines);
    return {
      ...loanProgress(owed, input, left, d(today)),
      chip: milestones(input, month, 24, d(today)).find(
        (m) => m.kind === "loanEnd" && m.lineId === pretAuto,
      )?.month,
    };
  };

  it("later: décembre's payment still to come isn't made, and is the next one", () => {
    expect(at(10, 8, JAN, "2027-01-07", [])).toMatchObject({
      made: 6,
      total: 22,
      remainingPayments: 16,
      projectedEnd: "2028-03",
      chip: "2028-03",
    });
    expect(at(10, 8, JAN, "2027-01-08", ["2027-01-08"])).toMatchObject({
      made: 7,
      total: 22,
      remainingPayments: 15,
      projectedEnd: "2028-03",
      chip: "2028-03",
    });
  });

  it("later, décembre over, skipped or closed: nothing more to come for it", () => {
    // No chip: the plan stops at the line's end month, in mars.
    const late = { made: 7, projectedEnd: "2028-04", chip: undefined };
    expect(at(10, 8, JAN, "2027-01-10", [])).toMatchObject(late);
    const skipped = {
      ...extra(DEC, "2027-01-06T10:00:00.000Z"),
      lineId: pretAuto,
      amount: 0,
    };
    expect(
      at(10, 8, JAN, "2027-01-07", [], { overrides: [skipped] }),
    ).toMatchObject(late);
    const { closes } = ownMonthWorld(10);
    const [close] = closes;
    if (!close) throw new Error("no close");
    expect(
      at(10, 8, JAN, "2027-01-07", [], {
        closes: [...closes, { ...close, month: DEC, reopenedAt: null }],
      }),
    ).toMatchObject(late);
  });

  it("later, décembre's is the last one: the loan ends with it", () => {
    const accounts = ownMonthWorld(10).accounts.map((a) =>
      a.id === loan.id ? { ...a, startingBalance: 21600 } : a,
    );
    expect(at(10, 8, JAN, "2027-01-07", [], { accounts })).toMatchObject({
      made: 6,
      remainingPayments: 1,
      projectedEnd: DEC,
    });
  });

  it("ahead: janvier's payment already made in décembre counts, once", () => {
    // Novembre ends on 1 December: 3 December is décembre's, the 6th payment.
    expect(at(2, 3, DEC, "2027-01-03", ["2026-12-03"])).toMatchObject({
      made: 6,
      total: 22,
      projectedEnd: "2028-03",
      chip: "2028-03",
    });
    expect(
      at(2, 3, DEC, "2027-01-03", ["2026-12-03", "2027-01-03"]),
    ).toMatchObject({
      made: 7,
      total: 22,
      projectedEnd: "2028-03",
      chip: "2028-03",
    });
  });
});
