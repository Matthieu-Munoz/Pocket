// engine-month lane (Phase 3) and the pot parts of engine-pots (Phase 4).
// "Proven by", roadmap §4 Phases 3 and 4, and the golden test of roadmap §2.3.
import { describe, expect, expectTypeOf, it } from "vitest";
import type { Line, LineOverride } from "../domain/lines";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import {
  automaticToLog,
  dueItems,
  leftToSpend,
  lineProgress,
  monthParts,
  moveMoney,
  moveSources,
  subscriptionTotals,
} from "./month";
import type {
  AutomaticEntry,
  DueItem,
  LineOverrideChange,
  MonthInput,
  MoveSources,
} from "./types";

const DEC = "2026-12" as MonthKey;
const today = W.today as IsoDate;
const input = buildMonthInput(W, DEC);
const L = X.lines;

let seq = 0;
/** A live manual expense of 10 € on Compte courant, dated today, unless overridden. */
function tx(
  overrides: Partial<Omit<Transaction, "date">> & { date?: string },
): Transaction {
  seq += 1;
  return {
    id: `01939a00-0000-7000-8000-${seq.toString(16).padStart(12, "e")}` as Id,
    type: "expense",
    amount: 1000,
    date: today,
    countsFor: null,
    accountId: X.accounts.compteCourant,
    potId: null,
    toAccountId: null,
    toPotId: null,
    lineId: null,
    description: null,
    name: null,
    emoji: null,
    paidFromPotId: null,
    tags: [],
    beforePocket: false,
    source: "manual",
    occurrenceMonth: null,
    deletedAt: null,
    clientOpId: null,
    createdAt: "2026-12-10T18:00:00.000Z",
    updatedAt: "2026-12-10T18:00:00.000Z",
    ...overrides,
  } as Transaction;
}

/** A month override (December unless given). */
function override(
  lineId: Id,
  amount: number,
  month: MonthKey = DEC,
): LineOverride {
  seq += 1;
  return {
    id: `01939a00-0000-7000-8000-${seq.toString(16).padStart(12, "f")}` as Id,
    lineId,
    month,
    amount,
    createdAt: "2026-12-10T18:00:00.000Z",
    updatedAt: "2026-12-10T18:00:00.000Z",
  };
}

/** A live, undone potRepay from `potId` (Voyage unless given) for the expense `source`. */
function repay(
  source: Transaction,
  amount: number,
  potId: Id = X.pots.voyage,
  extra: Partial<PendingTransfer> = {},
): PendingTransfer {
  seq += 1;
  return {
    id: `01939a00-0000-7000-8000-${seq.toString(16).padStart(12, "d")}` as Id,
    kind: "potRepay",
    fromAccountId: X.accounts.livretA,
    fromPotId: potId,
    toAccountId: source.accountId,
    toPotId: null,
    amount,
    sourceTransactionId: source.id,
    sourceMonth: DEC,
    doneAt: null,
    transferTransactionId: null,
    deletedAt: null,
    createdAt: "2026-12-10T18:00:00.000Z",
    updatedAt: "2026-12-10T18:00:00.000Z",
    ...extra,
  };
}

/** The December input with extra transactions and overrides. */
const withData = (
  extra: { transactions?: Transaction[]; overrides?: LineOverride[] },
  base = input,
) => ({
  ...base,
  transactions: [...base.transactions, ...(extra.transactions ?? [])],
  overrides: [...base.overrides, ...(extra.overrides ?? [])],
});

describe("a one-time spending budget", () => {
  const outings = input.lines.find((l) => l.id === L.sorties);
  if (!outings) throw new Error("Missing Sorties");
  const train = {
    ...outings,
    name: "Train",
    frequency: "once" as const,
    anchorMonth: DEC,
    startMonth: DEC,
    amount: 6000,
  };
  const base = {
    ...input,
    lines: input.lines.filter((l) => l.id !== train.id),
    transactions: input.transactions.filter((t) => t.lineId !== train.id),
    overrides: [],
    carried: [],
  };
  const before = leftToSpend(base, today);
  const journey = { ...base, lines: [...base.lines, train] };
  it.each(
    [[], [4000], [4000, 2000], [6000], [4000, 2000, -2000], [6500]].map(
      (amounts) => ({ amounts }),
    ),
  )(
    "reserves only the unpaid amount across payments and refunds %#",
    ({ amounts }) => {
      const transactions = amounts.map((n) =>
        tx({
          lineId: train.id,
          amount: Math.abs(n),
          type: n < 0 ? "refund" : "expense",
        }),
      );
      const data = withData({ transactions }, journey);
      const spent = amounts.reduce((sum, n) => sum + n, 0);
      const figures = leftToSpend(data, today);
      const pool = before.forecast - Math.max(6000, spent);
      expect(figures.forecast).toBe(pool);
      expect(figures.leftToSpend).toBe(before.leftToSpend - spent);
      expect(figures.perDay).toBe(Math.floor(pool / figures.daysLeft));
      expect(figures.leftThisWeek).toBe(
        Math.floor((pool * figures.daysLeftInWeek) / figures.daysLeft),
      );
      expect(
        lineProgress(data, today).find((p) => p.lineId === train.id),
      ).toMatchObject({ planned: 6000, spent, week: null });
    },
  );
  it("uses the month override", () => {
    const data = withData({ overrides: [override(train.id, 8000)] }, journey);
    const figures = leftToSpend(data, today);
    expect(figures.forecast).toBe(before.forecast - 8000);
    expect(figures.perDay).toBe(
      Math.floor((before.forecast - 8000) / before.daysLeft),
    );
  });
});

const GOLDEN = {
  expectedIncome: 258000,
  carriedIn: 1800,
  committed: 151765,
  spent: 29470,
  beforePocketSpent: 0,
  leftToSpend: 78565,
  forecast: 50785, // 78565 − 27780 still planned
  perDay: 1953,
  leftThisWeek: 7813,
  daysLeft: 26,
  daysLeftInWeek: 4,
};

describe("month: the golden test (roadmap §2.3, example world, today 2026-12-10)", () => {
  it("has the golden month and week (fixture adapter, live now)", () => {
    expect(input.range).toEqual({
      start: "2026-12-05",
      end: "2027-01-04",
      days: 31,
    });
  });

  it("785,65 € available, 277,80 € still planned: 507,85 € left to spend, 19,53 € a day, 78,13 € this week", () => {
    expect(leftToSpend(input, today)).toEqual({
      expectedIncome: 258000, // Salaire 2 400 + Titres-restaurant 180
      carriedIn: 1800, // Cadeaux rollover +30, late change −12
      committed: 151765, // bills 1 188,48 (Électricité at its planned 68 €) + savings 329,17
      spent: 29470,
      beforePocketSpent: 0,
      leftToSpend: 78565,
      // − Courses 90,70, Carburant 30, Coiffeur 25, Cadeaux 105, Animaux 27,10
      forecast: 50785,
      perDay: 1953, // floor(50785 ÷ 26)
      leftThisWeek: 7813, // floor(50785 × 4 ÷ 26)
      daysLeft: 26,
      daysLeftInWeek: 4,
    });
  });

  it("Courses plans 155,00 € this month, 22,00 € spent this week", () => {
    const courses = lineProgress(input, today).find(
      (p) => p.lineId === X.lines.courses,
    );
    expect(courses).toEqual({
      lineId: X.lines.courses,
      month: DEC,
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

  it("Ordinateur is left out of every golden figure", () => {
    expect(input.lines.some((l) => l.id === L.ordinateur)).toBe(false);
    expect(input.transactions.some((t) => t.lineId === L.ordinateur)).toBe(
      false,
    );
    // With it, its December payment (300 €, settled) would be committed too.
    const withOrdinateur = {
      ...input,
      lines: W.lines,
      transactions: W.transactions,
    };
    expect(leftToSpend(withOrdinateur, today)).toMatchObject({
      committed: 151765 + 30000,
      leftToSpend: 78565 - 30000,
    });
  });
});

describe("month: leftToSpend (phase 3 plan Task E1)", () => {
  it("is 0 a day and 0 this week when nothing is left", () => {
    // 785,65 € of hors plan spending today brings the hero to exactly 0.
    const zero = withData({ transactions: [tx({ amount: 78565 })] });
    expect(leftToSpend(zero, today)).toMatchObject({
      spent: 29470 + 78565,
      leftToSpend: 0,
      perDay: 0,
      leftThisWeek: 0,
    });
  });

  it("is 0 a day and 0 this week when the hero is negative (−48 €)", () => {
    const negative = withData({ transactions: [tx({ amount: 78565 + 4800 })] });
    expect(leftToSpend(negative, today)).toMatchObject({
      leftToSpend: -4800,
      perDay: 0,
      leftThisWeek: 0,
    });
  });

  it("puts everything left on the last day of the month (4 janvier)", () => {
    const last = leftToSpend(input, "2027-01-04" as IsoDate);
    expect(last).toMatchObject({
      leftToSpend: 78565,
      daysLeft: 1,
      daysLeftInWeek: 1,
      perDay: 50785,
      leftThisWeek: 50785,
    });
  });

  it("counts a settled bill at its actual: Électricité validated at 71,20 €", () => {
    const validated = withData({
      transactions: [
        tx({ lineId: L.electricite, amount: 7120, source: "due" }),
      ],
    });
    expect(leftToSpend(validated, today)).toMatchObject({
      committed: 152085,
      spent: 29470,
      leftToSpend: 78565 - 320,
    });
  });

  it("adds income with no line to expected income", () => {
    const bonus = withData({
      transactions: [tx({ type: "income", amount: 5000 })],
    });
    expect(leftToSpend(bonus, today)).toMatchObject({
      expectedIncome: 263000,
      leftToSpend: 78565 + 5000,
    });
  });

  it("counts a settled income line at its actual", () => {
    // Salaire came in 20 € short: 2 380 € instead of 2 400 €.
    const short = {
      ...input,
      transactions: input.transactions.map((t) =>
        t.id === X.transactions.salaire ? { ...t, amount: 238000 } : t,
      ),
    };
    expect(leftToSpend(short, today)).toMatchObject({
      expectedIncome: 256000,
      leftToSpend: 78565 - 2000,
    });
  });

  it("lowers spent by a refund, on a line or hors plan", () => {
    const refunds = withData({
      transactions: [
        tx({ type: "refund", amount: 1500, lineId: L.sorties }),
        tx({ type: "refund", amount: 500 }),
      ],
    });
    expect(leftToSpend(refunds, today)).toMatchObject({
      spent: 29470 - 2000,
      leftToSpend: 78565 + 2000,
    });
  });

  it("leaves out an expense its pot covers in full", () => {
    const paid = tx({ amount: 9000, paidFromPotId: X.pots.voyage });
    const fromPot = {
      ...withData({ transactions: [paid] }),
      pendingTransfers: [...input.pendingTransfers, repay(paid, 9000)],
    };
    expect(leftToSpend(fromPot, today)).toEqual(GOLDEN);
  });

  it("changes nothing for transfers and adjustments", () => {
    const moves = withData({
      transactions: [
        tx({
          type: "transfer",
          amount: 5000,
          toAccountId: X.accounts.livretA,
          toPotId: X.pots.voyage,
        }),
        tx({ type: "adjustment", amount: -2500 }),
        tx({ type: "adjustment", amount: 1200, lineId: L.courses }),
      ],
    });
    expect(leftToSpend(moves, today)).toEqual(GOLDEN);
  });

  it("counts a transfer settling a savings line in committed, not in spent", () => {
    // Provision assurance auto paid 35 € instead of its planned 29,17 €.
    const provision = withData({
      transactions: [
        tx({
          type: "transfer",
          amount: 3500,
          lineId: L.provision,
          toAccountId: X.accounts.livretA,
          toPotId: X.pots.provision,
          source: "due",
        }),
      ],
    });
    expect(leftToSpend(provision, today)).toMatchObject({
      committed: 151765 + 583,
      spent: 29470,
      leftToSpend: 78565 - 583,
    });
  });

  it("counts a bill planned at 0 (skipped) for nothing", () => {
    const skipped = withData({ overrides: [override(L.electricite, 0)] });
    expect(leftToSpend(skipped, today)).toMatchObject({
      committed: 151765 - 6800,
      leftToSpend: 78565 + 6800,
    });
  });

  it("counts before-Pocket entries, and their spending in beforePocketSpent", () => {
    const firstMonth = withData({
      transactions: [
        // Day-to-day spending entered at setup step 6: one total, hors plan…
        tx({ amount: 27670, beforePocket: true, date: "2026-12-06" }),
        // …and on a line.
        tx({
          amount: 1000,
          beforePocket: true,
          lineId: L.courses,
          date: "2026-12-06",
        }),
        // Électricité checked at step 6 at 70 €: a bill, not in beforePocketSpent.
        tx({
          amount: 7000,
          beforePocket: true,
          lineId: L.electricite,
          date: "2026-12-06",
        }),
      ],
    });
    expect(leftToSpend(firstMonth, today)).toMatchObject({
      committed: 151765 + 200,
      spent: 29470 + 27670 + 1000,
      beforePocketSpent: 28670,
      leftToSpend: 78565 - 200 - 28670,
    });
  });

  it("gives beforePocketSpent 27670 for a before-Pocket hors plan expense; income and bills from step 6 don't count in it", () => {
    const step6 = {
      ...input,
      transactions: [
        ...input.transactions.map((t) =>
          t.lineId === L.salaire || t.lineId === L.loyer
            ? { ...t, beforePocket: true }
            : t,
        ),
        tx({ amount: 27670, beforePocket: true, date: "2026-12-06" }),
      ],
    };
    expect(leftToSpend(step6, today)).toMatchObject({
      expectedIncome: 258000,
      committed: 151765,
      spent: 29470 + 27670,
      beforePocketSpent: 27670,
    });
  });

  it("ignores a row counting for another month, and counts one moved into this month", () => {
    const elsewhere = withData({
      transactions: [
        // Dated in December but counting for janvier.
        tx({ amount: 4000, countsFor: "2027-01" as MonthKey }),
        // Dated in novembre's range.
        tx({ amount: 3000, date: "2026-12-04" }),
        // Dated in novembre's range but counting for December.
        tx({
          amount: 600,
          date: "2026-12-02",
          countsFor: DEC,
          lineId: L.sorties,
        }),
      ],
    });
    expect(leftToSpend(elsewhere, today)).toMatchObject({
      spent: 29470 + 600,
      leftToSpend: 78565 - 600,
    });
  });

  it("skips deleted rows", () => {
    const deleted = withData({
      transactions: [
        tx({ amount: 4000, deletedAt: "2026-12-10T19:00:00.000Z" }),
        tx({
          type: "income",
          amount: 4000,
          deletedAt: "2026-12-10T19:00:00.000Z",
        }),
      ],
    });
    expect(leftToSpend(deleted, today)).toEqual(GOLDEN);
  });

  it("counts this week's days only inside the budget month", () => {
    // Monday 4 janvier, décembre's last day: the week runs to Sunday 10 janvier.
    expect(leftToSpend(input, "2027-01-04" as IsoDate).daysLeftInWeek).toBe(1);
    // Saturday 5 décembre, the month's first day: Saturday and Sunday.
    expect(leftToSpend(input, "2026-12-05" as IsoDate)).toMatchObject({
      daysLeft: 31,
      daysLeftInWeek: 2,
    });
  });

  it("has no days left once the month is over", () => {
    expect(leftToSpend(input, "2027-01-05" as IsoDate)).toMatchObject({
      leftToSpend: 78565,
      daysLeft: 0,
      daysLeftInWeek: 0,
      perDay: 0,
      leftThisWeek: 0,
    });
  });
});

describe("month: lineProgress (phase 3 plan Task E2)", () => {
  const JAN = "2027-01" as MonthKey;
  const progress = (data = input, at = today) => lineProgress(data, at);
  const of = (lineId: Id, data = input, at = today) =>
    progress(data, at).find((p) => p.lineId === lineId);

  it("lists spending lines only, in plan order", () => {
    expect(progress().map((p) => p.lineId)).toEqual([
      L.courses,
      L.carburant,
      L.sorties,
      L.coiffeur,
      L.animaux,
      L.cadeaux,
    ]);
  });

  it("Sorties shows 20 € over: planned 6000, spent 8000, over 2000", () => {
    expect(of(L.sorties)).toEqual({
      lineId: L.sorties,
      month: DEC,
      planned: 6000,
      carried: 0,
      spent: 8000,
      over: 2000,
      week: null,
    });
  });

  it("Cadeaux plans 150 €, 30 € of it carried from novembre", () => {
    expect(of(L.cadeaux)).toEqual({
      lineId: L.cadeaux,
      month: DEC,
      planned: 15000,
      carried: 3000,
      spent: 4500,
      over: 0,
      week: null,
    });
  });

  it("Coiffeur has spent nothing", () => {
    expect(of(L.coiffeur)).toMatchObject({ planned: 2500, spent: 0, over: 0 });
  });

  it("an extra moved into Courses raises the month and this week by the extra", () => {
    const extra = withData({ overrides: [override(L.courses, 2000)] });
    expect(of(L.courses, extra)).toMatchObject({
      planned: 17500,
      spent: 6430,
      week: { planned: 5500, spent: 2200, over: 0 },
    });
  });

  describe("the extra shows on the week it was moved in only", () => {
    // patterns § The move-money flow: "later weeks keep their usual figure".
    // The week of the move is the Europe/Paris week of the override's
    // updatedAt, held inside the month's range.
    const movedAt = (at: string, month: MonthKey = DEC) => ({
      ...override(L.courses, 2000, month),
      createdAt: at,
      updatedAt: at,
    });

    it("a later week of the month keeps the weekly 35 €", () => {
      const extra = withData({
        overrides: [movedAt("2026-12-10T18:00:00.000Z")],
      });
      expect(of(L.courses, extra, "2026-12-17" as IsoDate)).toMatchObject({
        planned: 17500,
        week: { start: "2026-12-14", end: "2026-12-20", planned: 3500 },
      });
    });

    it("an earlier week doesn't show an extra moved later", () => {
      const extra = withData({
        overrides: [movedAt("2026-12-17T18:00:00.000Z")],
      });
      expect(of(L.courses, extra)?.week?.planned).toBe(3500);
      expect(of(L.courses, extra, "2026-12-17" as IsoDate)?.week?.planned).toBe(
        5500,
      );
    });

    it("reads the week of the move in Europe/Paris", () => {
      // Sunday 13 décembre 23:30 UTC is Monday the 14th, 00:30 in Paris.
      const extra = withData({
        overrides: [movedAt("2026-12-13T23:30:00.000Z")],
      });
      expect(of(L.courses, extra)?.week?.planned).toBe(3500);
      expect(of(L.courses, extra, "2026-12-14" as IsoDate)?.week?.planned).toBe(
        5500,
      );
    });

    it("an extra moved before the month shows on its first week", () => {
      const january = withData(
        { overrides: [movedAt("2026-12-10T18:00:00.000Z", JAN)] },
        buildMonthInput(W, JAN),
      );
      expect(of(L.courses, january)?.week).toMatchObject({
        start: "2027-01-04",
        planned: 5500,
      });
      expect(
        of(L.courses, january, "2027-01-12" as IsoDate)?.week?.planned,
      ).toBe(3500);
    });

    it("an extra moved after the month shows on its last week", () => {
      const late = withData({
        overrides: [movedAt("2027-01-20T18:00:00.000Z")],
      });
      expect(of(L.courses, late, "2027-01-20" as IsoDate)?.week).toMatchObject({
        start: "2027-01-04",
        planned: 5500,
      });
      expect(of(L.courses, late)?.week?.planned).toBe(3500);
    });
  });

  it("a weekly line over its week shows the week's overspend", () => {
    const busy = withData({
      transactions: [tx({ lineId: L.courses, amount: 2100 })],
    });
    expect(of(L.courses, busy)?.week).toMatchObject({
      planned: 3500,
      spent: 4300,
      over: 800,
    });
  });

  it("lowers spent by a refund, leaves out pot-paid and deleted rows", () => {
    const paid = tx({
      lineId: L.sorties,
      amount: 9000,
      paidFromPotId: X.pots.voyage,
    });
    const rows = {
      ...withData({
        transactions: [
          tx({ lineId: L.sorties, type: "refund", amount: 1500 }),
          paid,
          tx({
            lineId: L.sorties,
            amount: 700,
            deletedAt: "2026-12-10T19:00:00.000Z",
          }),
        ],
      }),
      pendingTransfers: [...input.pendingTransfers, repay(paid, 9000)],
    };
    expect(of(L.sorties, rows)).toMatchObject({ spent: 6500, over: 500 });
  });

  it("counts a before-Pocket entry on the line", () => {
    const firstMonth = withData({
      transactions: [
        tx({
          lineId: L.coiffeur,
          amount: 1800,
          beforePocket: true,
          date: "2026-12-06",
        }),
      ],
    });
    expect(of(L.coiffeur, firstMonth)).toMatchObject({ spent: 1800 });
  });

  it("the line totals and hors plan add up to leftToSpend's spent", () => {
    const lines = progress().reduce((sum, p) => sum + p.spent, 0);
    const horsPlan = 1400 + 2110 + 740;
    expect(lines + horsPlan).toBe(leftToSpend(input, today).spent);
  });

  describe("Review Focus 1: a week straddling two budget months (start day 5)", () => {
    // Monday 4 janvier is décembre's last day; Tuesday 5 janvier janvier's first.
    const monday = tx({
      lineId: L.courses,
      amount: 1000,
      date: "2027-01-04",
      createdAt: "2027-01-04T18:00:00.000Z",
      updatedAt: "2027-01-04T18:00:00.000Z",
    });
    const tuesday = "2027-01-05" as IsoDate;
    const december = withData({ transactions: [monday] });
    const january = withData(
      { transactions: [monday] },
      buildMonthInput(W, JAN),
    );

    it("on Monday the 4th, décembre's week has 1 day left", () => {
      expect(leftToSpend(input, "2027-01-04" as IsoDate).daysLeftInWeek).toBe(
        1,
      );
    });

    it("on Tuesday the 5th, janvier's Courses week holds Monday's 10 €, its month doesn't", () => {
      expect(of(L.courses, january, tuesday)).toEqual({
        lineId: L.courses,
        month: january.month,
        planned: 15500, // 35 × 31 ÷ 7: janvier runs 5 Jan → 4 Feb
        carried: 0,
        spent: 0,
        over: 0,
        week: {
          start: "2027-01-04",
          end: "2027-01-10",
          planned: 3500,
          spent: 1000,
          over: 0,
        },
      });
      expect(leftToSpend(january, tuesday).spent).toBe(0);
    });

    it("décembre's month counts Monday's 10 €", () => {
      expect(of(L.courses, december, tuesday)?.spent).toBe(6430 + 1000);
      expect(leftToSpend(december, tuesday).spent).toBe(29470 + 1000);
    });
  });

  it("a month that isn't today's shows the week of its nearest day", () => {
    // Janvier seen on 10 décembre: its first week, 4 → 10 janvier.
    expect(of(L.courses, buildMonthInput(W, JAN))?.week).toEqual({
      start: "2027-01-04",
      end: "2027-01-10",
      planned: 3500,
      spent: 0,
      over: 0,
    });
    // Décembre seen on 20 janvier: its last week, 4 → 10 janvier.
    expect(of(L.courses, input, "2027-01-20" as IsoDate)?.week).toMatchObject({
      start: "2027-01-04",
      end: "2027-01-10",
    });
  });
});

describe("month: dueItems (phase 3 plan Task E3)", () => {
  const T = X.transactions;
  const item = (
    lineId: Id,
    kind: DueItem["kind"],
    dueDate: string,
    planned: number,
    rest: Pick<DueItem, "status" | "automatic"> &
      Partial<Pick<DueItem, "actual" | "transactionId">>,
  ): DueItem => ({
    lineId,
    kind,
    month: DEC,
    dueDate: dueDate as IsoDate,
    planned,
    actual: null,
    transactionId: null,
    ...rest,
  });
  const settled = (actual: number, transactionId: Id, automatic = false) => ({
    status: "settled" as const,
    automatic,
    actual,
    transactionId,
  });
  const find = (items: DueItem[], lineId: Id) =>
    items.find((i) => i.lineId === lineId);

  it("lists December's dated lines by due date, then plan order, on 10 décembre", () => {
    expect(dueItems(input, today)).toEqual([
      item(L.loyer, "bill", "2026-12-05", 78000, settled(78000, T.loyer, true)),
      item(
        L.voyage,
        "savings",
        "2026-12-05",
        20000,
        settled(20000, T.virementVoyage),
      ),
      item(
        L.epargneGenerale,
        "savings",
        "2026-12-05",
        10000,
        settled(10000, T.virementEpargneGenerale),
      ),
      item(
        L.salaire,
        "income",
        "2026-12-05",
        240000,
        settled(240000, T.salaire),
      ),
      item(
        L.titresRestaurant,
        "income",
        "2026-12-05",
        18000,
        settled(18000, T.titresRestaurant),
      ),
      item(L.electricite, "bill", "2026-12-10", 6800, {
        status: "due",
        automatic: false,
      }),
      item(
        L.pretAuto,
        "bill",
        "2026-12-10",
        21600,
        settled(21600, T.pretAuto, true),
      ),
      item(L.telephone, "bill", "2026-12-12", 1599, {
        status: "upcoming",
        automatic: true,
      }),
      item(L.netflix, "bill", "2026-12-15", 1349, {
        status: "upcoming",
        automatic: true,
      }),
      item(L.pretEtudiant, "bill", "2026-12-15", 9500, {
        status: "upcoming",
        automatic: true,
      }),
      item(L.provision, "savings", "2026-12-28", 2917, {
        status: "upcoming",
        automatic: false,
      }),
    ]);
  });

  it("gives a line planned at 0 (Pas ce mois-ci) as skipped", () => {
    const skipped = withData({ overrides: [override(L.electricite, 0)] });
    expect(find(dueItems(skipped, today), L.electricite)).toMatchObject({
      planned: 0,
      status: "skipped",
      actual: null,
    });
  });

  it("settled wins over skipped", () => {
    const paid = tx({ lineId: L.electricite, amount: 7120, source: "due" });
    const both = withData({
      overrides: [override(L.electricite, 0)],
      transactions: [paid],
    });
    expect(find(dueItems(both, today), L.electricite)).toMatchObject({
      status: "settled",
      actual: 7120,
      transactionId: paid.id,
    });
  });

  it("validating early settles: Provision assurance auto paid on the 10th, due the 28th", () => {
    const early = tx({
      type: "transfer",
      amount: 2917,
      lineId: L.provision,
      toAccountId: X.accounts.livretA,
      toPotId: X.pots.provision,
      source: "due",
    });
    expect(
      find(dueItems(withData({ transactions: [early] }), today), L.provision),
    ).toMatchObject({
      status: "settled",
      actual: 2917,
      transactionId: early.id,
    });
  });

  it("an automatic line due today and not logged yet is due, still automatic", () => {
    expect(
      find(dueItems(input, "2026-12-12" as IsoDate), L.telephone),
    ).toMatchObject({ status: "due", automatic: true });
  });

  it("a deleted entry makes the occurrence due and à valider", () => {
    const deleted = tx({
      lineId: L.telephone,
      amount: 1599,
      date: "2026-12-12",
      source: "automatic",
      occurrenceMonth: DEC,
      deletedAt: "2026-12-12T09:00:00.000Z",
    });
    const items = dueItems(
      withData({ transactions: [deleted] }),
      "2026-12-12" as IsoDate,
    );
    expect(find(items, L.telephone)).toMatchObject({
      status: "due",
      automatic: false,
      actual: null,
      transactionId: null,
    });
  });

  it("a line archived this month still shows, à valider (it is never logged)", () => {
    const archived = {
      ...input,
      lines: input.lines.map((l) =>
        l.id === L.telephone
          ? { ...l, archivedAt: "2026-12-08T10:00:00.000Z" }
          : l,
      ),
    };
    expect(
      find(dueItems(archived, "2026-12-12" as IsoDate), L.telephone),
    ).toMatchObject({ status: "due", automatic: false });
  });

  it("leaves out lines that don't occur this month and spending lines", () => {
    const ids = dueItems(input, today).map((i) => i.lineId);
    expect(ids).not.toContain(L.stockageEnLigne); // yearly, in March
    expect(ids).not.toContain(L.assuranceAuto); // yearly, in July
    expect(ids).not.toContain(L.courses);
  });

  it("counts a row by the month it counts for", () => {
    // Novembre's Électricité paid late, on the 6th, counting for novembre.
    const late = tx({
      lineId: L.electricite,
      amount: 7000,
      date: "2026-12-06",
      countsFor: "2026-11" as MonthKey,
    });
    expect(
      find(dueItems(withData({ transactions: [late] }), today), L.electricite),
    ).toMatchObject({ status: "due" });
  });
});

describe("month: automaticToLog (phase 3 plan Task E3)", () => {
  const dec12 = "2026-12-12" as IsoDate;
  const telephone: AutomaticEntry = {
    lineId: L.telephone,
    occurrenceMonth: DEC,
    date: "2026-12-12" as IsoDate,
    type: "expense",
    amount: 1599,
    accountId: X.accounts.compteCourant,
    toAccountId: null,
    toPotId: null,
    paidFromPotId: null,
  };

  it("logs Téléphone on 12 décembre, not Loyer nor Prêt auto (already logged)", () => {
    expect(automaticToLog(input, dec12)).toEqual([telephone]);
  });

  it("logs nothing before a due date, and on 15 décembre by due date then plan order", () => {
    expect(automaticToLog(input, today)).toEqual([]);
    expect(
      automaticToLog(input, "2026-12-15" as IsoDate).map((e) => e.lineId),
    ).toEqual([L.telephone, L.netflix, L.pretEtudiant]);
  });

  it("logs the month's planned amount, override included", () => {
    const raised = withData({ overrides: [override(L.telephone, 1999)] });
    expect(automaticToLog(raised, dec12)).toEqual([
      { ...telephone, amount: 1999 },
    ]);
  });

  it("never re-logs a deleted entry", () => {
    const deleted = tx({
      lineId: L.telephone,
      amount: 1599,
      date: "2026-12-12",
      source: "automatic",
      occurrenceMonth: DEC,
      deletedAt: "2026-12-12T09:00:00.000Z",
    });
    expect(
      automaticToLog(withData({ transactions: [deleted] }), dec12),
    ).toEqual([]);
  });

  it("logs nothing for a line logged by hand this month", () => {
    const manual = tx({
      lineId: L.telephone,
      amount: 1599,
      date: "2026-12-11",
    });
    expect(automaticToLog(withData({ transactions: [manual] }), dec12)).toEqual(
      [],
    );
  });

  it("logs nothing for an archived line or one planned at 0", () => {
    const archived = {
      ...input,
      lines: input.lines.map((l) =>
        l.id === L.telephone
          ? { ...l, archivedAt: "2026-12-08T10:00:00.000Z" }
          : l,
      ),
    };
    expect(automaticToLog(archived, dec12)).toEqual([]);
    const skipped = withData({ overrides: [override(L.telephone, 0)] });
    expect(automaticToLog(skipped, dec12)).toEqual([]);
  });

  it("logs nothing for a line without an occurrence this month", () => {
    // Stockage en ligne is yearly in March: nothing in décembre, even late.
    expect(
      automaticToLog(input, "2027-01-04" as IsoDate).map((e) => e.lineId),
    ).not.toContain(L.stockageEnLigne);
  });

  it("an automatic savings line logs a transfer into its pot", () => {
    const automatic = {
      ...input,
      lines: input.lines.map((l) =>
        l.id === L.provision ? { ...l, automatic: true } : l,
      ),
    };
    expect(
      automaticToLog(automatic, "2026-12-28" as IsoDate).find(
        (e) => e.lineId === L.provision,
      ),
    ).toEqual({
      lineId: L.provision,
      occurrenceMonth: DEC,
      date: "2026-12-28",
      type: "transfer",
      amount: 2917,
      accountId: X.accounts.compteCourant,
      toAccountId: X.accounts.livretA,
      toPotId: X.pots.provision,
      paidFromPotId: null,
    });
  });

  it("an automatic income line logs income", () => {
    const automatic = {
      ...input,
      lines: input.lines.map((l) =>
        l.id === L.salaire ? { ...l, automatic: true } : l,
      ),
      transactions: input.transactions.filter((t) => t.lineId !== L.salaire),
    };
    expect(
      automaticToLog(automatic, today).find((e) => e.lineId === L.salaire),
    ).toMatchObject({
      type: "income",
      amount: 240000,
      date: "2026-12-05",
      toAccountId: null,
      toPotId: null,
    });
  });

  it("a set-aside bill logs as paid from its pot (Assurance auto, 30 juillet)", () => {
    const july = buildMonthInput(W, "2027-07" as MonthKey);
    expect(
      automaticToLog(july, "2027-07-30" as IsoDate).find(
        (e) => e.lineId === L.assuranceAuto,
      ),
    ).toMatchObject({
      occurrenceMonth: "2027-07",
      type: "expense",
      amount: 35000,
      paidFromPotId: X.pots.provision,
    });
  });
});

describe("month: automatic entries and moved money (types)", () => {
  // A line's default account is optional (lineCreateSchema defaults it to
  // null) and the account-wide default lives in settings, outside MonthInput.
  it("an automatic entry's account may be null: the caller then uses settings.defaultAccountId", () => {
    expectTypeOf<AutomaticEntry["accountId"]>().toEqualTypeOf<Id | null>();
  });

  it("an automatic bill with no default account is logged with accountId null", () => {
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

describe("month: subscriptionTotals (phase 3 plan Task E4)", () => {
  const totals = (lines = input.lines, data = input) =>
    subscriptionTotals(lines, DEC, data);
  const edit = (lineId: Id, patch: Partial<Line>) =>
    input.lines.map((l) => (l.id === lineId ? { ...l, ...patch } : l));

  it("is 31,98 € a month and 383,75 € a year on the example", () => {
    expect(totals()).toEqual({ monthly: 3198, yearly: 38375 });
  });

  it("ignores overrides (they describe one month, not the usual cost)", () => {
    const raised = withData({ overrides: [override(L.netflix, 1599)] });
    expect(totals(raised.lines, raised)).toEqual({
      monthly: 3198,
      yearly: 38375,
    });
  });

  it("counts only the remaining occurrences of a line ending within 12 months", () => {
    // Netflix ends in mai: décembre to mai is 6 payments.
    const yearly = 19188 + 1349 * 6 + 2999;
    expect(
      totals(edit(L.netflix, { endMonth: "2027-05" as MonthKey })),
    ).toEqual({ monthly: Math.round(yearly / 12), yearly });
  });

  it("counts a line starting later from its start", () => {
    // Netflix from mars: mars to novembre is 9 payments.
    const yearly = 19188 + 1349 * 9 + 2999;
    expect(
      totals(
        edit(L.netflix, {
          startMonth: "2027-03" as MonthKey,
          anchorMonth: "2027-03" as MonthKey,
        }),
      ),
    ).toEqual({ monthly: Math.round(yearly / 12), yearly });
  });

  it("leaves out archived and ended lines, and bills that aren't subscriptions", () => {
    const archived = edit(L.telephone, {
      archivedAt: "2026-12-08T10:00:00.000Z",
    });
    expect(totals(archived)).toEqual({ monthly: 1599, yearly: 16188 + 2999 });
    const ended = edit(L.netflix, { endMonth: "2026-11" as MonthKey });
    expect(totals(ended).yearly).toBe(19188 + 2999);
    expect(totals(edit(L.loyer, { subscription: false }))).toEqual(totals());
  });
});

describe("month: moving money (Phase 3, phase 3 plan Task E4)", () => {
  /** The input with the changes written as the route would (upsert by line and month). */
  const apply = (data: MonthInput, changes: LineOverrideChange[]) => ({
    ...data,
    overrides: [
      ...data.overrides.filter(
        (o) =>
          !changes.some((c) => c.lineId === o.lineId && c.month === o.month),
      ),
      ...changes.map((c) => override(c.lineId, c.amount, c.month)),
    ],
  });
  const progressOf = (data: MonthInput, lineId: Id) =>
    lineProgress(data, today).find((p) => p.lineId === lineId);

  it("moveMoney(Coiffeur → Sorties, 2000) = overrides Coiffeur 500 and Sorties 8000 for 2026-12", () => {
    expect(moveMoney(input, L.coiffeur, L.sorties, 2000)).toEqual([
      { lineId: L.coiffeur, month: DEC, amount: 500 },
      { lineId: L.sorties, month: DEC, amount: 8000 },
    ]);
  });

  it("from a line with room to one that is over: what is available stays, the forecast gains what the move covers", () => {
    const moved = apply(input, moveMoney(input, L.coiffeur, L.sorties, 2000));
    expect(leftToSpend(moved, today)).toEqual({
      ...GOLDEN,
      forecast: 50785 + 2000,
      perDay: 2030, // 52785 ÷ 26
      leftThisWeek: 8120, // × 4
    });
    expect(progressOf(moved, L.sorties)).toMatchObject({
      planned: 8000,
      over: 0,
    });
  });

  it("moveMoney into Courses (weekly) writes an extra override of +2000, the weekly amount 3500 unchanged", () => {
    const changes = moveMoney(input, L.coiffeur, L.courses, 2000);
    expect(changes).toEqual([
      { lineId: L.coiffeur, month: DEC, amount: 500 },
      { lineId: L.courses, month: DEC, amount: 2000 },
    ]);
    const moved = apply(input, changes);
    expect(moved.lines.find((l) => l.id === L.courses)?.amount).toBe(3500);
    expect(progressOf(moved, L.courses)).toMatchObject({
      planned: 17500,
      week: { planned: 5500 },
    });
  });

  it("moveMoney out of Courses (weekly) writes a negative extra", () => {
    expect(moveMoney(input, L.courses, L.sorties, 2000)).toEqual([
      { lineId: L.courses, month: DEC, amount: -2000 },
      { lineId: L.sorties, month: DEC, amount: 8000 },
    ]);
  });

  it("moveMoney adjusts a line's existing override instead of adding a second one", () => {
    const before = withData({
      overrides: [
        override(L.coiffeur, 3000),
        override(L.sorties, 7000),
        override(L.courses, 1000),
      ],
    });
    expect(moveMoney(before, L.coiffeur, L.sorties, 2000)).toEqual([
      { lineId: L.coiffeur, month: DEC, amount: 1000 },
      { lineId: L.sorties, month: DEC, amount: 9000 },
    ]);
    expect(moveMoney(before, L.sorties, L.courses, 2000)).toEqual([
      { lineId: L.sorties, month: DEC, amount: 5000 },
      { lineId: L.courses, month: DEC, amount: 3000 },
    ]);
    // Moving twice in a row, through the stored result.
    const once = apply(input, moveMoney(input, L.coiffeur, L.sorties, 1000));
    expect(moveMoney(once, L.coiffeur, L.sorties, 1000)).toEqual([
      { lineId: L.coiffeur, month: DEC, amount: 500 },
      { lineId: L.sorties, month: DEC, amount: 8000 },
    ]);
  });

  it("moveMoney with to = null writes only the source's override (savings line lowered by the amount)", () => {
    const changes = moveMoney(input, L.provision, null, 2000);
    expect(changes).toEqual([{ lineId: L.provision, month: DEC, amount: 917 }]);
    expect(leftToSpend(apply(input, changes), today).leftToSpend).toBe(
      78565 + 2000,
    );
  });

  it("from an unsettled savings line to a spending line, left to spend rises by the amount", () => {
    const moved = apply(input, moveMoney(input, L.provision, L.sorties, 2000));
    expect(leftToSpend(moved, today).leftToSpend).toBe(78565 + 2000);
  });

  it("works on a month that isn't today's (a future month is a plan edit)", () => {
    const january = buildMonthInput(W, "2027-01" as MonthKey);
    expect(moveMoney(january, L.coiffeur, L.sorties, 2000)).toEqual([
      { lineId: L.coiffeur, month: "2027-01", amount: 500 },
      { lineId: L.sorties, month: "2027-01", amount: 8000 },
    ]);
  });

  it("refuses a move that would plan the source below 0, to itself, of 0, or from an unknown line", () => {
    expect(() => moveMoney(input, L.coiffeur, L.sorties, 2600)).toThrow(
      RangeError,
    );
    expect(() => moveMoney(input, L.courses, L.sorties, 15600)).toThrow(
      RangeError,
    );
    expect(() => moveMoney(input, L.sorties, L.sorties, 100)).toThrow(
      RangeError,
    );
    expect(() => moveMoney(input, L.coiffeur, L.sorties, 0)).toThrow(
      RangeError,
    );
    expect(() => moveMoney(input, L.coiffeur, L.sorties, 10.5)).toThrow(
      RangeError,
    );
    expect(() => moveMoney(input, L.ordinateur, L.sorties, 100)).toThrow();
    expect(() => moveMoney(input, L.coiffeur, L.ordinateur, 100)).toThrow();
  });

  it("moveSources for Sorties 2000 at 2026-12-10: spending Cadeaux 10500 (preselected), Courses 9070, Carburant 3000, Animaux 2710, Coiffeur 2500; savings Provision assurance auto 2917", () => {
    expect(
      moveSources(input, today, { lineId: L.sorties, amount: 2000 }),
    ).toEqual({
      spending: [
        { lineId: L.cadeaux, room: 10500 },
        { lineId: L.courses, room: 9070 },
        { lineId: L.carburant, room: 3000 },
        { lineId: L.animaux, room: 2710 },
        { lineId: L.coiffeur, room: 2500 },
      ],
      savings: [{ lineId: L.provision, room: 2917 }],
      preselected: L.cadeaux,
    });
  });

  describe("Courses on Wednesdays (owner round, Task S1): the month base is 14000, not 15500", () => {
    const mercredis: MonthInput = {
      ...input,
      lines: input.lines.map((l) =>
        l.id === L.courses ? { ...l, weekDay: 3 } : l,
      ),
    };

    it("moveMoney of 2000 into Courses writes an extra of +2000, planned 16000", () => {
      const changes = moveMoney(mercredis, L.coiffeur, L.courses, 2000);
      expect(changes).toEqual([
        { lineId: L.coiffeur, month: DEC, amount: 500 },
        { lineId: L.courses, month: DEC, amount: 2000 },
      ]);
      expect(progressOf(apply(mercredis, changes), L.courses)).toMatchObject({
        planned: 16000,
      });
    });

    it("moveSources gives Courses a room of 14000 − 6430 = 7570", () => {
      const sources = moveSources(mercredis, today, {
        lineId: L.sorties,
        amount: 2000,
      });
      expect(sources.spending).toContainEqual({
        lineId: L.courses,
        room: 7570,
      });
    });

    it("moving out of Courses can't plan it below its own month base", () => {
      // 15500 − 14500 would still be 1000 with days ÷ 7; with real weeks it is −500.
      expect(() => moveMoney(mercredis, L.courses, L.sorties, 14500)).toThrow(
        RangeError,
      );
      expect(moveMoney(mercredis, L.courses, L.sorties, 14000)).toEqual([
        { lineId: L.courses, month: DEC, amount: -14000 },
        { lineId: L.sorties, month: DEC, amount: 20000 },
      ]);
    });
  });

  it("moveSources never offers bill lines, nor the target itself, nor a line without room", () => {
    const sources = moveSources(input, today, {
      lineId: L.courses,
      amount: 1000,
    });
    const offered = [...sources.spending, ...sources.savings].map(
      (s) => s.lineId,
    );
    expect(offered).not.toContain(L.courses); // the target
    expect(offered).not.toContain(L.sorties); // 20 € over: no room
    for (const bill of [L.loyer, L.electricite, L.telephone, L.netflix]) {
      expect(offered).not.toContain(bill);
    }
    expect(offered).toEqual([
      L.cadeaux,
      L.carburant,
      L.animaux,
      L.coiffeur,
      L.provision,
    ]);
  });

  it("moveSources with no target (a short month) offers the spending lines with room, largest first, then the unsettled savings", () => {
    expect(moveSources(input, today, { lineId: null, amount: 5215 })).toEqual({
      // Sorties is over: no room. Bills never.
      spending: [
        { lineId: L.cadeaux, room: 10500 },
        { lineId: L.courses, room: 9070 },
        { lineId: L.carburant, room: 3000 },
        { lineId: L.animaux, room: 2710 },
        { lineId: L.coiffeur, room: 2500 },
      ],
      savings: [{ lineId: L.provision, room: 2917 }],
      preselected: L.cadeaux,
    });
  });

  it("moveSources has no savings for a short month once every one is settled or skipped", () => {
    const skipped = withData({ overrides: [override(L.provision, 0)] });
    const sources = moveSources(skipped, today, { lineId: null, amount: 5215 });
    expect(sources.savings).toEqual([]);
    expect(sources.spending).toHaveLength(5);
  });

  it("every source raises a short month's forecast by what is taken, up to its room", () => {
    const sources = moveSources(input, today, { lineId: null, amount: 5215 });
    for (const { lineId, room } of [...sources.spending, ...sources.savings]) {
      const moved = apply(input, moveMoney(input, lineId, null, room));
      expect(leftToSpend(moved, today).forecast, lineId).toBe(50785 + room);
    }
  });

  it("between two lines with room the forecast doesn't move", () => {
    const moved = apply(input, moveMoney(input, L.cadeaux, L.carburant, 10500));
    expect(leftToSpend(moved, today)).toEqual(leftToSpend(input, today));
  });

  it("moveSources preselects the source with the most room, savings included", () => {
    const bigSaving = withData({ overrides: [override(L.provision, 20000)] });
    expect(
      moveSources(bigSaving, today, { lineId: L.sorties, amount: 2000 })
        .preselected,
    ).toBe(L.provision);
  });

  it("moveSources never offers more than the line's own plan (a rollover carry stays in the pool)", () => {
    // Cadeaux with nothing spent: 150 € planned (120 + 30 carried), but its
    // override can only go down to 0.
    const unspent = {
      ...input,
      transactions: input.transactions.filter((t) => t.lineId !== L.cadeaux),
    };
    const cadeaux = moveSources(unspent, today, {
      lineId: L.sorties,
      amount: 2000,
    }).spending.find((s) => s.lineId === L.cadeaux);
    expect(cadeaux).toEqual({ lineId: L.cadeaux, room: 12000 });
    expect(() => moveMoney(unspent, L.cadeaux, L.sorties, 12000)).not.toThrow();
  });

  it("moveSources leaves out archived lines", () => {
    const archived = {
      ...input,
      lines: input.lines.map((l) =>
        l.id === L.coiffeur
          ? { ...l, archivedAt: "2026-12-08T10:00:00.000Z" }
          : l,
      ),
    };
    expect(
      moveSources(archived, today, {
        lineId: L.sorties,
        amount: 2000,
      }).spending.map((s) => s.lineId),
    ).not.toContain(L.coiffeur);
  });

  it("every source's room can be moved in full", () => {
    const sources = moveSources(input, today, {
      lineId: L.sorties,
      amount: 2000,
    });
    for (const { lineId, room } of [...sources.spending, ...sources.savings]) {
      const moved = apply(input, moveMoney(input, lineId, L.sorties, room));
      const after = moveSources(moved, today, {
        lineId: L.sorties,
        amount: 1,
      });
      expect(
        [...after.spending, ...after.savings].map((s) => s.lineId),
      ).not.toContain(lineId);
    }
  });
});

// Phase 4 plan, Task E2 (Decisions, What counts in the month).
describe("month: pots and loans (Phase 4, engine-pots)", () => {
  const P = X.pots;
  /** The December input with extra rows and pending transfers. */
  const withPots = (
    extra: {
      transactions?: Transaction[];
      pendingTransfers?: PendingTransfer[];
    },
    base: MonthInput = input,
  ): MonthInput => ({
    ...base,
    transactions: [...base.transactions, ...(extra.transactions ?? [])],
    pendingTransfers: [
      ...base.pendingTransfers,
      ...(extra.pendingTransfers ?? []),
    ],
  });

  /** December with Assurance auto (350 €, paid from Provision) due on the 30th. */
  const insuranceInDecember: MonthInput = {
    ...input,
    lines: input.lines.map((l) =>
      l.id === L.assuranceAuto ? { ...l, anchorMonth: DEC } : l,
    ),
  };
  /** That input with Provision holding `balance` and owing back `owedBack` (its balance over every row, as the loaders give it). */
  const provisionAt = (balance: number, owedBack = 0): MonthInput => ({
    ...insuranceInDecember,
    pots: insuranceInDecember.pots.map((p) =>
      p.id === P.provision ? { ...p, balance, owedBack } : p,
    ),
  });
  const insurancePaid = (amount = 35000) =>
    tx({
      amount,
      lineId: L.assuranceAuto,
      paidFromPotId: P.provision,
      source: "automatic",
    });

  it("an expense of 250 € (25000) whose potRepay is 180 € (18000): 70 € (7000) counts in spent", () => {
    const expense = tx({ amount: 25000, paidFromPotId: P.voyage });
    const data = withPots({
      transactions: [expense],
      pendingTransfers: [repay(expense, 18000)],
    });
    expect(leftToSpend(data, today)).toMatchObject({
      spent: GOLDEN.spent + 7000,
      leftToSpend: GOLDEN.leftToSpend - 7000,
    });
  });

  it("a done potRepay still covers its expense", () => {
    const expense = tx({ amount: 25000, paidFromPotId: P.voyage });
    const data = withPots({
      transactions: [expense],
      pendingTransfers: [
        repay(expense, 18000, P.voyage, {
          doneAt: "2026-12-10T19:00:00.000Z",
        }),
      ],
    });
    expect(leftToSpend(data, today).spent).toBe(GOLDEN.spent + 7000);
  });

  it("deleting its pending transfer makes the whole expense count", () => {
    const expense = tx({ amount: 25000, paidFromPotId: P.voyage });
    const data = withPots({
      transactions: [expense],
      pendingTransfers: [
        repay(expense, 18000, P.voyage, {
          deletedAt: "2026-12-10T19:00:00.000Z",
        }),
      ],
    });
    expect(leftToSpend(data, today).spent).toBe(GOLDEN.spent + 25000);
  });

  it("the golden figures are unchanged (leftToSpend 78565)", () => {
    expect(leftToSpend(input, today)).toEqual(GOLDEN);
  });

  it("a pot-paid bill settled by 35000 with a potRepay of 35000 adds 0 to committed", () => {
    const paid = insurancePaid();
    const data = withPots(
      {
        transactions: [paid],
        pendingTransfers: [repay(paid, 35000, P.provision)],
      },
      insuranceInDecember,
    );
    expect(leftToSpend(data, today)).toMatchObject({
      committed: GOLDEN.committed,
      leftToSpend: GOLDEN.leftToSpend,
    });
  });

  it("the same with a potRepay of 30000 adds 5000 to committed", () => {
    const paid = insurancePaid();
    const data = withPots(
      {
        transactions: [paid],
        pendingTransfers: [repay(paid, 30000, P.provision)],
      },
      insuranceInDecember,
    );
    expect(leftToSpend(data, today).committed).toBe(GOLDEN.committed + 5000);
  });

  it("a settled pot-paid bill whose repay was deleted counts its whole actual", () => {
    const paid = insurancePaid();
    const data = withPots(
      {
        transactions: [paid],
        pendingTransfers: [
          repay(paid, 35000, P.provision, {
            deletedAt: "2026-12-10T19:00:00.000Z",
          }),
        ],
      },
      insuranceInDecember,
    );
    expect(leftToSpend(data, today).committed).toBe(GOLDEN.committed + 35000);
  });

  it("a pot-paid bill not settled, planned 35000, pot available 35004 adds 0 to committed", () => {
    expect(leftToSpend(provisionAt(35004), today).committed).toBe(
      GOLDEN.committed,
    );
  });

  it("the same with the pot available at 30000 adds 5000 to committed", () => {
    expect(leftToSpend(provisionAt(30000), today).committed).toBe(
      GOLDEN.committed + 5000,
    );
  });

  it("an unsettled pot-paid bill counts what the seed's Provision (116,68 €) can't cover", () => {
    expect(leftToSpend(insuranceInDecember, today).committed).toBe(
      GOLDEN.committed + 35000 - 11668,
    );
  });

  it("what the pot owes back isn't available to an unsettled bill", () => {
    // Available 35004 − 10000 = 25004: 9996 of the bill counts.
    expect(leftToSpend(provisionAt(35004, 10000), today).committed).toBe(
      GOLDEN.committed + 9996,
    );
  });

  it("an unsettled pot-paid bill reads the pot's balance from input.pots, not from the month's rows", () => {
    // Provision filled by 29,17 € on 29 décembre and 28 janvier (58,34 €);
    // Assurance auto due in février, not paid yet. The rows aren't in
    // février's input: only the pot's balance says they happened.
    const FEB = "2027-02" as MonthKey;
    const feb = buildMonthInput(W, FEB);
    const provisionHolding = (balance: number): MonthInput => ({
      ...feb,
      pots: feb.pots.map((p) =>
        p.id === P.provision ? { ...p, balance, owedBack: 0 } : p,
      ),
      lines: feb.lines.map((l) =>
        l.id === L.assuranceAuto ? { ...l, anchorMonth: FEB } : l,
      ),
    });
    const at = "2027-02-10" as IsoDate;
    const funded = leftToSpend(provisionHolding(5834), at).committed;
    expect(funded).toBe(leftToSpend(provisionHolding(0), at).committed - 5834);
    expect(funded).toBe(180931);
  });

  it("two unsettled bills on one pot share what it has, in plan order", () => {
    const second: Line = {
      ...(insuranceInDecember.lines.find(
        (l) => l.id === L.assuranceAuto,
      ) as Line),
      id: "01939a00-0000-7000-8000-0000000000c1" as Id,
      name: "Contrôle technique",
      amount: 20000,
      sortOrder: 9,
    };
    const data: MonthInput = {
      ...provisionAt(40000),
      lines: [...provisionAt(40000).lines, second],
    };
    // 35000 + 20000 planned, 40000 available: 15000 counts.
    expect(leftToSpend(data, today).committed).toBe(GOLDEN.committed + 15000);
  });

  it("lineProgress counts only the uncovered part of a pot-paid expense", () => {
    const sorties = tx({
      amount: 5000,
      lineId: L.sorties,
      paidFromPotId: P.voyage,
    });
    const courses = tx({
      amount: 4000,
      lineId: L.courses,
      paidFromPotId: P.voyage,
    });
    const data = withPots({
      transactions: [sorties, courses],
      pendingTransfers: [repay(sorties, 3000), repay(courses, 4000)],
    });
    const of = (lineId: Id) =>
      lineProgress(data, today).find((p) => p.lineId === lineId);
    expect(of(L.sorties)).toMatchObject({ spent: 8000 + 2000, over: 4000 });
    expect(of(L.courses)).toMatchObject({
      spent: 6430,
      week: { spent: 2200 },
    });
  });

  it("a pot-paid expense counts in full on a line until it has a repay", () => {
    const sorties = tx({
      amount: 5000,
      lineId: L.sorties,
      paidFromPotId: P.voyage,
    });
    const data = withPots({ transactions: [sorties] });
    expect(
      lineProgress(data, today).find((p) => p.lineId === L.sorties)?.spent,
    ).toBe(8000 + 5000);
  });
});

describe("month: the surprises line (D14, catchesUnplanned)", () => {
  const courses = W.lines.find((l) => l.id === L.courses) as Line;
  /** A monthly surprises line of `amount` in December. */
  const surprises = (amount: number, base: MonthInput = input): MonthInput => ({
    ...base,
    lines: [
      ...base.lines,
      {
        ...courses,
        id: "01939a00-0000-7000-8000-0000000005ff" as Id,
        name: "Achats ponctuels",
        amount,
        frequency: "monthly",
        weekDay: null,
        rollover: false,
        startMonth: DEC,
        endMonth: null,
        catchesUnplanned: true,
      },
    ],
  });
  const base = leftToSpend(input, today);
  /** What December's hors plan holds: expenses − refunds with no line. */
  const horsPlan = (i: MonthInput) =>
    i.transactions
      .filter(
        (t) =>
          t.deletedAt === null &&
          t.lineId === null &&
          !t.beforePocket &&
          t.date >= i.range.start &&
          t.date <= i.range.end &&
          (t.type === "expense" || t.type === "refund"),
      )
      .reduce((s, t) => s + (t.type === "expense" ? t.amount : -t.amount), 0);
  const unplanned = horsPlan(input);

  it("starts Reste à dépenser lower by what the line still plans beyond the hors plan already spent", () => {
    expect(unplanned).toBeGreaterThan(0);
    const f = leftToSpend(surprises(20000), today);
    expect(f.leftToSpend).toBe(base.leftToSpend);
    expect(f.spent).toBe(base.spent);
    expect(f.forecast).toBe(base.forecast - (20000 - unplanned));
  });

  it("hors plan up to the plan doesn't move the forecast; beyond it lowers it", () => {
    const before = leftToSpend(surprises(20000), today);
    const within = leftToSpend(
      withData({ transactions: [tx({ amount: 5000 })] }, surprises(20000)),
      today,
    );
    expect(within.leftToSpend).toBe(before.leftToSpend - 5000);
    expect(within.forecast).toBe(before.forecast);
    const beyond = leftToSpend(
      withData({ transactions: [tx({ amount: 30000 })] }, surprises(20000)),
      today,
    );
    expect(beyond.forecast).toBe(base.forecast - 30000);
  });

  it("a refund with no line gives room back to the line", () => {
    const refund = leftToSpend(
      withData(
        { transactions: [tx({ type: "refund", amount: 300 })] },
        surprises(20000),
      ),
      today,
    );
    expect(refund.forecast).toBe(base.forecast - (20000 - unplanned));
    expect(refund.leftToSpend).toBe(base.leftToSpend + 300);
  });

  it("refunds beyond the hors plan expenses don't add to the line's remaining", () => {
    const refund = tx({ type: "refund", amount: unplanned + 5000 });
    const flagged = withData({ transactions: [refund] }, surprises(10000));
    const plain = surprises(10000);
    const unflagged = withData(
      { transactions: [refund] },
      {
        ...plain,
        lines: plain.lines.map((l) =>
          l.catchesUnplanned ? { ...l, catchesUnplanned: false } : l,
        ),
      },
    );
    // Net hors plan is −50 €: nothing spent, so the line keeps its plan and
    // the refund still raises the forecast, as without the flag.
    expect(leftToSpend(flagged, today).forecast).toBe(
      leftToSpend(unflagged, today).forecast,
    );
    const part = monthParts(flagged).lines.find((p) => p.line.catchesUnplanned);
    expect(part?.remaining).toBe(10000);
    expect(
      (part?.planned ?? 0) - (part?.counted ?? 0) - (part?.remaining ?? 0),
    ).toBe(0);
  });

  it("the line's own rows count with the hors plan", () => {
    const own = leftToSpend(
      withData(
        {
          transactions: [
            tx({
              amount: 4000,
              lineId: "01939a00-0000-7000-8000-0000000005ff" as Id,
            }),
          ],
        },
        surprises(20000),
      ),
      today,
    );
    expect(own.forecast).toBe(base.forecast - (20000 - unplanned));
  });

  it("an ordinary spending line keeps its whole remaining", () => {
    const plain = surprises(20000);
    const unflagged = {
      ...plain,
      lines: plain.lines.map((l) =>
        l.catchesUnplanned ? { ...l, catchesUnplanned: false } : l,
      ),
    };
    expect(leftToSpend(unflagged, today).forecast).toBe(base.forecast - 20000);
  });
});
