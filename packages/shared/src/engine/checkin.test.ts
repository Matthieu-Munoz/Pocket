// check-in lane (Phase 6). "Proven by", roadmap §4 Phase 6; the example week
// from docs/design/screens/weekly-check-in.md (Monday 7 → Sunday 13 December).
import { describe, expect, it } from "vitest";
import { weekReviewSchema } from "../api/checkin";
import type { LineOverride } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { changeStartDay, weekOf } from "./calendar";
import { assignDelta, weekReview } from "./checkin";
import { lineProgress } from "./month";
import type { MonthInput } from "./types";

const DEC = "2026-12" as MonthKey;
const JAN = "2027-01" as MonthKey;
const FEB = "2027-02" as MonthKey;
const today = "2026-12-13" as IsoDate;
const input = buildMonthInput(W, DEC);
const L = X.lines;
const A = X.accounts;
const T = X.transactions;

let seq = 0;
/** A live manual hors plan expense of 10 € on Compte courant, dated today, unless overridden. */
function tx(
  overrides: Partial<Omit<Transaction, "date">> & { date?: string },
): Transaction {
  seq += 1;
  return {
    id: `01939a00-0000-7000-8000-${seq.toString(16).padStart(12, "c")}` as Id,
    type: "expense",
    amount: 1000,
    date: today,
    countsFor: null,
    accountId: A.compteCourant,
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
    createdAt: `${overrides.date ?? today}T18:00:00.000Z`,
    updatedAt: `${overrides.date ?? today}T18:00:00.000Z`,
    ...overrides,
  } as Transaction;
}

function withRows(base: MonthInput, rows: Transaction[]): MonthInput {
  return { ...base, transactions: [...base.transactions, ...rows] };
}

// What weekly-check-in.md § The example adds to the fixture's week.
const coursesVendredi = tx({
  amount: 1250,
  date: "2026-12-11",
  lineId: L.courses,
  accountId: A.carteTitresRestaurant,
});
const boulangerie = tx({
  amount: 420,
  date: "2026-12-12",
  accountId: A.especes,
  description: "Boulangerie",
});
const electricite = tx({
  amount: 7120,
  date: "2026-12-10",
  lineId: L.electricite,
  source: "due",
});
const telephone = tx({
  amount: 1599,
  date: "2026-12-12",
  lineId: L.telephone,
  source: "automatic",
});
const example = withRows(input, [
  coursesVendredi,
  boulangerie,
  electricite,
  telephone,
]);
const week = weekOf(today);
const review = weekReview(example, week, today);

describe("check-in: the example week (dimanche 13 décembre, 19:05)", () => {
  it("is the week of 7 → 13 décembre and parses with weekReviewSchema", () => {
    expect(review.week).toEqual({ start: "2026-12-07", end: "2026-12-13" });
    expect(weekReviewSchema.parse(review)).toEqual(review);
  });

  it("example week, with Friday's Courses 12,50 € and Saturday's Boulangerie 4,20 € (Espèces) added: spent 189,00 € (18900)", () => {
    expect(review.spent).toBe(18900);
  });

  it("example week: Courses 34,50 € of 35 € (3450 of 3500)", () => {
    expect(review.weeklyLines).toEqual([
      { lineId: L.courses, planned: 3500, spent: 3450 },
    ]);
  });

  it("example week: hors plan Pharmacie 7,40 € (740, 9 Dec) and Boulangerie 4,20 € (420, 12 Dec)", () => {
    expect(
      review.unplanned.map((t) => [t.id, t.amount, t.date, t.accountId]),
    ).toEqual([
      [T.pharmacie, 740, "2026-12-09", A.compteCourant],
      [boulangerie.id, 420, "2026-12-12", A.especes],
    ]);
  });

  it("example week: due next week (14 → 20 Dec) Netflix 13,49 € (1349) and Prêt étudiant 95 € (9500), both on the 15th", () => {
    expect(
      review.dueNextWeek.map((d) => [
        d.lineId,
        d.dueDate,
        d.planned,
        d.status,
        d.automatic,
      ]),
    ).toEqual([
      [L.netflix, "2026-12-15", 1349, "upcoming", true],
      [L.pretEtudiant, "2026-12-15", 9500, "upcoming", true],
    ]);
  });

  it("example week, with Électricité validated at 71,20 € and Téléphone 15,99 € on the 12th: Compte courant 1 395,16 € (139516)", () => {
    expect(review.balanceCheck).toEqual({
      accountId: A.compteCourant,
      balance: 139516,
    });
  });

  it("example week: monthReminder décembre, 76575 − 26530 still planned = 50045 left, ÷ 23 = 2175 per day, monthEnd 2027-01-04", () => {
    expect(review.monthReminder).toEqual({
      month: DEC,
      leftToSpend: 76575,
      forecast: 50045,
      perDay: 2175,
      monthEnd: "2027-01-04",
    });
  });

  it("lateChanges lists the lateChange entries updated during the week; doneAt stays null (the caller fills it from check_ins)", () => {
    // novembre modifié après clôture, −12 € into décembre, written mardi 8.
    expect(review.lateChanges).toEqual([
      { fromMonth: "2026-11", intoMonth: DEC, amount: -1200 },
    ]);
    expect(review.doneAt).toBeNull();
    // The week before saw no late change.
    const before = weekReview(example, weekOf("2026-12-06" as IsoDate), today);
    expect(before.lateChanges).toEqual([]);
  });

  it("a week inside one budget month: no straddle, not the first week", () => {
    expect(review.straddle).toBeNull();
    expect(review.firstWeek).toBeNull();
  });
});

describe("check-in: what counts this week", () => {
  it("a refund in the week lowers spent", () => {
    const r = weekReview(
      withRows(example, [
        tx({ type: "refund", amount: 500, date: "2026-12-11" }),
      ]),
      week,
      today,
    );
    expect(r.spent).toBe(18400);
    // A refund isn't an expense to tidy.
    expect(r.unplanned).toHaveLength(2);
  });

  it("bills, income, savings, transfers and adjustments are left out", () => {
    const r = weekReview(
      withRows(example, [
        tx({ type: "income", amount: 5000, date: "2026-12-11" }),
        tx({ type: "adjustment", amount: -300, date: "2026-12-11" }),
        tx({
          type: "transfer",
          amount: 2000,
          date: "2026-12-11",
          toAccountId: A.livretA,
          toPotId: X.pots.voyage,
        }),
        tx({ amount: 9999, date: "2026-12-11", lineId: L.loyer }),
      ]),
      week,
      today,
    );
    expect(r.spent).toBe(18900);
  });

  it("what a pot pays is left out of spent, the expense stays hors plan to tidy", () => {
    const paid = tx({
      amount: 3000,
      date: "2026-12-11",
      paidFromPotId: X.pots.voyage,
      description: "Valise",
    });
    const repay: PendingTransfer = {
      id: "01939a00-0000-7000-8000-dddddddddd01" as Id,
      kind: "potRepay",
      fromAccountId: A.livretA,
      fromPotId: X.pots.voyage,
      toAccountId: A.compteCourant,
      toPotId: null,
      amount: 3000,
      sourceTransactionId: paid.id,
      sourceMonth: DEC,
      doneAt: null,
      transferTransactionId: null,
      deletedAt: null,
      createdAt: "2026-12-11T18:00:00.000Z",
      updatedAt: "2026-12-11T18:00:00.000Z",
    };
    const r = weekReview(
      {
        ...withRows(example, [paid]),
        pendingTransfers: [...example.pendingTransfers, repay],
      },
      week,
      today,
    );
    expect(r.spent).toBe(18900);
    expect(r.unplanned.map((t) => t.id)).toContain(paid.id);
  });

  it("deleted rows and before-Pocket entries don't count", () => {
    const r = weekReview(
      withRows(example, [
        tx({
          amount: 5000,
          date: "2026-12-11",
          deletedAt: "2026-12-11T19:00:00.000Z",
        }),
        tx({ amount: 5000, date: "2026-12-11", beforePocket: true }),
      ]),
      week,
      today,
    );
    expect(r.spent).toBe(18900);
    expect(r.unplanned).toHaveLength(2);
  });

  it("assigning a line to an unplanned expense works offline: the row leaves hors plan and counts on its line", () => {
    // What the phone's cache holds once the chip's transaction upsert is queued.
    const assigned = {
      ...example,
      transactions: example.transactions.map((t) =>
        t.id === T.pharmacie ? { ...t, lineId: L.courses } : t,
      ),
    };
    const r = weekReview(assigned, week, today);
    expect(r.unplanned.map((t) => t.id)).toEqual([boulangerie.id]);
    expect(r.spent).toBe(18900);
    expect(r.weeklyLines).toEqual([
      { lineId: L.courses, planned: 3500, spent: 3450 + 740 },
    ]);
  });
});

describe("check-in: weekly lines", () => {
  const extra = (updatedAt: string): LineOverride => ({
    id: "01939a00-0000-7000-8000-eeeeeeeeee01" as Id,
    lineId: L.courses,
    month: DEC,
    amount: 1000,
    createdAt: updatedAt,
    updatedAt,
  });

  it("a weekly line with a month extra moved this week: weekly amount + the extra", () => {
    const r = weekReview(
      { ...example, overrides: [extra("2026-12-09T10:00:00.000Z")] },
      week,
      today,
    );
    expect(r.weeklyLines).toEqual([
      { lineId: L.courses, planned: 4500, spent: 3450 },
    ]);
  });

  it("an extra moved in an earlier week shows on that week only", () => {
    const r = weekReview(
      { ...example, overrides: [extra("2026-12-02T10:00:00.000Z")] },
      week,
      today,
    );
    expect(r.weeklyLines).toEqual([
      { lineId: L.courses, planned: 3500, spent: 3450 },
    ]);
  });

  it("a weekly line over its week: spent above the weekly amount (the apps draw +8 €)", () => {
    const r = weekReview(
      withRows(example, [
        tx({ amount: 850, date: "2026-12-13", lineId: L.courses }),
      ]),
      week,
      today,
    );
    expect(r.weeklyLines).toEqual([
      { lineId: L.courses, planned: 3500, spent: 4300 },
    ]);
  });

  it("no weekly lines: none listed, the total stays", () => {
    const monthly = {
      ...example,
      lines: example.lines.map((l) =>
        l.id === L.courses
          ? { ...l, frequency: "monthly" as const, weekDay: null }
          : l,
      ),
    };
    const r = weekReview(monthly, week, today);
    expect(r.weeklyLines).toEqual([]);
    expect(r.spent).toBe(18900);
  });

  it("nothing spent: 0, nothing to tidy", () => {
    const nextMonday = "2026-12-14" as IsoDate;
    const r = weekReview(example, weekOf(nextMonday), nextMonday);
    expect(r.spent).toBe(0);
    expect(r.unplanned).toEqual([]);
    expect(r.weeklyLines).toEqual([
      { lineId: L.courses, planned: 3500, spent: 0 },
    ]);
  });
});

describe("check-in: a week straddling two budget months", () => {
  const dec = buildMonthInput(W, DEC);
  const jan = buildMonthInput(W, JAN);
  const monday = "2027-01-04" as IsoDate; // décembre's last day
  const rows = [
    tx({ amount: 1000, date: "2027-01-04", description: "Kiosque" }),
    tx({ amount: 2000, date: "2027-01-06", lineId: L.courses }),
  ];

  it("a week straddling décembre and janvier (with next): spending of both months, next week's due items of janvier, straddle set", () => {
    const r = weekReview(
      withRows(dec, rows),
      weekOf(monday),
      monday,
      withRows(jan, rows),
    );
    expect(r.week).toEqual({ start: "2027-01-04", end: "2027-01-10" });
    expect(r.spent).toBe(3000);
    expect(r.unplanned.map((t) => t.date)).toEqual(["2027-01-04"]);
    expect(r.weeklyLines).toEqual([
      { lineId: L.courses, planned: 3500, spent: 2000 },
    ]);
    expect(r.straddle).toEqual([
      { month: DEC, start: "2027-01-04", end: "2027-01-04" },
      { month: JAN, start: "2027-01-05", end: "2027-01-10" },
    ]);
    // 11 → 17 janvier: Téléphone le 12, Netflix and Prêt étudiant le 15.
    expect(r.dueNextWeek.map((d) => [d.lineId, d.month, d.dueDate])).toEqual([
      [L.telephone, JAN, "2027-01-12"],
      [L.netflix, JAN, "2027-01-15"],
      [L.pretEtudiant, JAN, "2027-01-15"],
    ]);
    // The month in one line is today's: décembre, its last day.
    expect(r.monthReminder.month).toBe(DEC);
    expect(r.monthReminder.monthEnd).toBe("2027-01-04");
    expect(weekReviewSchema.parse(r)).toEqual(r);
  });

  it("without next, janvier's due items are missing (the caller passes it)", () => {
    const r = weekReview(withRows(dec, rows), weekOf(monday), monday);
    expect(r.dueNextWeek).toEqual([]);
    expect(r.straddle).not.toBeNull();
  });

  it("the start day changed on 10 décembre from 5 to 1: janvier ends on the 31st, février's items come from next", () => {
    const rules = changeStartDay(W.rules, "2026-12-10" as IsoDate, 1);
    const world = { ...W, rules };
    const janInput = buildMonthInput(world, JAN);
    const febInput = buildMonthInput(world, FEB);
    expect(janInput.range).toMatchObject({
      start: "2027-01-05",
      end: "2027-01-31",
    });
    const sunday = "2027-01-31" as IsoDate;
    const r = weekReview(janInput, weekOf(sunday), sunday, febInput);
    expect(r.straddle).toBeNull();
    expect(r.monthReminder).toMatchObject({ month: JAN, monthEnd: sunday });
    // 1 → 7 février, all in février (it starts on the 1st).
    expect(new Set(r.dueNextWeek.map((d) => d.month))).toEqual(new Set([FEB]));
    expect(r.dueNextWeek.map((d) => d.lineId)).toContain(L.loyer);
    // The week of 4 → 10 janvier now ends décembre on the 4th, as before.
    const decInput = buildMonthInput(world, DEC);
    const s = weekReview(decInput, weekOf(monday), monday, janInput);
    expect(s.straddle).toEqual([
      { month: DEC, start: "2027-01-04", end: "2027-01-04" },
      { month: JAN, start: "2027-01-05", end: "2027-01-10" },
    ]);
  });
});

describe("check-in: the first week", () => {
  it("the first week: firstWeek is the setup date, before-Pocket entries not listed", () => {
    // Setup on mercredi 9 décembre: today's balances, and step 6's totals as
    // before-Pocket entries dated that day.
    const world = {
      ...input,
      accounts: input.accounts.map((a) => ({
        ...a,
        startingDate: "2026-12-09" as IsoDate,
      })),
    };
    const beforePocket = tx({
      amount: 25000,
      date: "2026-12-09",
      beforePocket: true,
    });
    const r = weekReview(withRows(world, [beforePocket]), week, today);
    expect(r.firstWeek).toBe("2026-12-09");
    expect(r.unplanned.map((t) => t.id)).not.toContain(beforePocket.id);
    // Only what was logged from the setup day: Ciné, Carburant, Pharmacie
    // (9), Croquettes (10); Resto and Courses (8) came before Pocket.
    expect(r.spent).toBe(3800 + 5000 + 740 + 1290);
    expect(r.weeklyLines).toEqual([
      { lineId: L.courses, planned: 3500, spent: 0 },
    ]);
    // The week after isn't the first one.
    const next = "2026-12-20" as IsoDate;
    expect(weekReview(world, weekOf(next), next).firstWeek).toBeNull();
  });
});

describe("assignDelta: what giving a purchase a line does to Reste à dépenser (D14)", () => {
  const remainingOf = (i: MonthInput, lineId: Id) =>
    lineProgress(i, today).find((p) => p.lineId === lineId);

  it("a line with room left: the forecast goes up by the purchase (Pharmacie 7,40 € into Courses)", () => {
    const courses = remainingOf(input, L.courses);
    if (!courses) throw new Error("no Courses");
    expect(courses.planned - courses.spent).toBeGreaterThanOrEqual(740);
    expect(assignDelta(input, today, T.pharmacie, L.courses)).toBe(740);
  });

  it("a line already over: nothing", () => {
    const over = {
      ...input,
      transactions: [
        ...input.transactions,
        tx({ amount: 500000, lineId: L.courses }),
      ],
    };
    expect(assignDelta(over, today, T.pharmacie, L.courses)).toBe(0);
  });

  it("with a surprises line holding the hors plan, moving it frees room there: nothing moves", () => {
    const courses = W.lines.find((l) => l.id === L.courses);
    if (!courses) throw new Error("no Courses");
    const flagged: MonthInput = {
      ...input,
      lines: [
        ...input.lines,
        {
          ...courses,
          id: "01939a00-0000-7000-8000-0000000005ff" as Id,
          name: "Achats ponctuels",
          amount: 50000,
          frequency: "monthly",
          weekDay: null,
          rollover: false,
          catchesUnplanned: true,
        },
      ],
    };
    expect(assignDelta(flagged, today, T.pharmacie, L.courses)).toBe(0);
  });

  it("an unknown purchase: 0", () => {
    expect(
      assignDelta(
        input,
        today,
        "01939a00-0000-7000-8000-00000000dead" as Id,
        L.courses,
      ),
    ).toBe(0);
  });
});
