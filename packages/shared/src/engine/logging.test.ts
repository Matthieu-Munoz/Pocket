// engine-logging lane (Phase 2). The logging rules both apps share:
// docs/design/components/pocket-components.md#line-picker,
// docs/design/screens/activity.md#data, docs/design/patterns.md#likely-lines.
import { describe, expect, it } from "vitest";
import type { Line, LineOverride } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import {
  activitySummary,
  dayTotals,
  isSettled,
  type LikelyMode,
  likelyLines,
} from "./logging";
import type { PlanContext } from "./types";

const DEC = "2026-12" as MonthKey;
const TODAY = "2026-12-10" as IsoDate;
const ctx: PlanContext = buildMonthInput(W, DEC);
const txs = ctx.transactions;
const L = X.lines;

const lineById = (id: Id): Line => {
  const found = ctx.lines.find((l) => l.id === id);
  if (!found) throw new Error(`no line ${id}`);
  return found;
};
const txById = (id: Id): Transaction => {
  const found = txs.find((t) => t.id === id);
  if (!found) throw new Error(`no transaction ${id}`);
  return found;
};

let seq = 0;
/** A live manual expense of 10 € on Compte courant, dated today, unless overridden. */
function tx(overrides: Partial<Transaction>): Transaction {
  seq += 1;
  return {
    id: `01939a00-0000-7000-8000-${seq.toString(16).padStart(12, "d")}` as Id,
    type: "expense",
    amount: 1000,
    date: TODAY,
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

function override(lineId: Id, amount: number): LineOverride {
  seq += 1;
  return {
    id: `01939a00-0000-7000-8000-${seq.toString(16).padStart(12, "c")}` as Id,
    lineId,
    month: DEC,
    amount,
    createdAt: "2026-12-10T18:00:00.000Z",
    updatedAt: "2026-12-10T18:00:00.000Z",
  };
}

const likely = (
  mode: LikelyMode,
  over: Partial<PlanContext> = {},
  extra: { toPotId?: Id | null; today?: IsoDate } = {},
) =>
  likelyLines({
    mode,
    month: DEC,
    today: extra.today ?? TODAY,
    ctx: { ...ctx, ...over },
    ...(extra.toPotId === undefined ? {} : { toPotId: extra.toPotId }),
  });
const names = (xs: { line: Line }[]) => xs.map((x) => x.line.name);

describe("likelyLines: expense mode", () => {
  const result = likely("expense");

  it("doesn't depend on the transactions' order", () => {
    expect(
      names(likely("expense", { transactions: [...txs].reverse() })),
    ).toEqual(names(result));
    // Equal use on different days, listed in opposite orders: an exact tie,
    // broken by plan order.
    const daysAgo = (n: number) =>
      new Date(Date.UTC(2026, 11, 10 - n))
        .toISOString()
        .slice(0, 10) as IsoDate;
    const used = (lineId: Id, days: number[]) =>
      days.map((n) => tx({ lineId, date: daysAgo(n) }));
    const tie = [
      ...used(L.carburant, [1, 2, 3, 11, 19]),
      ...used(L.animaux, [19, 11, 3, 2, 1]),
    ];
    const planOrder = names(likely("expense", { transactions: [] })).filter(
      (n) => n === "Carburant" || n === "Animaux",
    );
    expect(
      names(likely("expense", { transactions: tie })).filter(
        (n) => n === "Carburant" || n === "Animaux",
      ),
    ).toEqual(planOrder);
  });

  it("puts the due Électricité first, with its planned amount", () => {
    expect(result[0]).toEqual({
      line: lineById(L.electricite),
      due: true,
      planned: 6800,
    });
  });

  it("then spending lines by recency-weighted use over the last 30 days", () => {
    // Sorties 9 Dec + 8 Dec (0,875 + 0,778), Courses 8 Dec + 6 Dec (0,778 +
    // 0,636), Animaux today (1), Carburant 9 Dec (0,875), Cadeaux 6 Dec
    // (0,636), Coiffeur unused.
    expect(names(result)).toEqual([
      "Électricité",
      "Sorties",
      "Courses",
      "Animaux",
      "Carburant",
      "Cadeaux",
      "Coiffeur",
    ]);
    expect(result.slice(1).every((x) => !x.due)).toBe(true);
    expect(result.find((x) => x.line.name === "Courses")?.planned).toBe(15500);
  });

  it("offers no income or savings lines, and no bill that isn't due", () => {
    for (const { line, due } of result) {
      expect(["spending", "bill"]).toContain(line.kind);
      if (line.kind === "bill") expect(due).toBe(true);
    }
    // Loyer and Prêt auto (automatic, logged) are not offered.
    expect(names(result)).not.toContain("Loyer");
    expect(names(result)).not.toContain("Prêt auto");
  });

  it("weighs each operation 1 ÷ (1 + days ago ÷ 7), within the last 30 days only", () => {
    const coiffeur = (date: string) => [
      tx({ lineId: L.coiffeur, date: date as IsoDate }),
    ];
    // 29 days ago still counts (≈ 0,19); 30 days ago doesn't.
    expect(
      names(likely("refund", { transactions: coiffeur("2026-11-11") }))[0],
    ).toBe("Coiffeur");
    expect(
      names(likely("refund", { transactions: coiffeur("2026-11-10") }))[0],
    ).toBe("Courses");
    // Two operations a week ago (2 × 0,5) beat one yesterday (0,875).
    const ranked = likely("refund", {
      transactions: [
        tx({ lineId: L.carburant, date: "2026-12-09" as IsoDate }),
        tx({ lineId: L.coiffeur, date: "2026-12-03" as IsoDate }),
        tx({ lineId: L.coiffeur, date: "2026-12-03" as IsoDate }),
      ],
    });
    expect(names(ranked).slice(0, 2)).toEqual(["Coiffeur", "Carburant"]);
  });

  it("ties in plan order", () => {
    const ranked = likely("refund", {
      transactions: [
        tx({ lineId: L.cadeaux, date: "2026-12-08" as IsoDate }),
        tx({ lineId: L.courses, date: "2026-12-08" as IsoDate }),
      ],
    });
    expect(names(ranked).slice(0, 2)).toEqual(["Courses", "Cadeaux"]);
  });

  it("exactly equal weights tie in plan order, whatever floating point says", () => {
    // Courses: 5 and 29 days ago, 7/12 + 7/36 = 7/9. Carburant: 2 days ago, 7/9.
    const ranked = likely(
      "refund",
      {
        transactions: [
          tx({ lineId: L.carburant, date: "2026-12-29" as IsoDate }),
          tx({ lineId: L.courses, date: "2026-12-26" as IsoDate }),
          tx({ lineId: L.courses, date: "2026-12-02" as IsoDate }),
        ],
      },
      { today: "2026-12-31" as IsoDate },
    );
    expect(names(ranked).slice(0, 2)).toEqual(["Courses", "Carburant"]);
  });

  it("deleted and before-Pocket operations don't count as use", () => {
    const ranked = likely("refund", {
      transactions: [
        tx({ lineId: L.cadeaux, deletedAt: "2026-12-10T19:00:00.000Z" }),
        tx({ lineId: L.cadeaux, beforePocket: true }),
      ],
    });
    expect(names(ranked)[0]).toBe("Courses");
  });

  it("with no history at all: the due line, then spending lines in plan order", () => {
    expect(names(likely("expense", { transactions: [] }))).toEqual([
      "Électricité",
      "Courses",
      "Carburant",
      "Sorties",
      "Coiffeur",
      "Animaux",
      "Cadeaux",
    ]);
  });

  it("never offers archived lines or lines inactive in the month", () => {
    const lines = ctx.lines.map((l) => {
      if (l.id === L.sorties)
        return { ...l, archivedAt: "2026-12-09T10:00:00.000Z" };
      if (l.id === L.coiffeur)
        return { ...l, startMonth: "2027-01" as MonthKey };
      if (l.id === L.cadeaux) return { ...l, endMonth: "2026-11" as MonthKey };
      return l;
    });
    const offered = names(likely("expense", { lines }));
    expect(offered).not.toContain("Sorties");
    expect(offered).not.toContain("Coiffeur");
    expect(offered).not.toContain("Cadeaux");
    expect(offered).toContain("Courses");
  });

  it("keeps a line moved to zero this month, but a bill at zero isn't due", () => {
    const result = likely("expense", {
      overrides: [override(L.coiffeur, 0), override(L.electricite, 0)],
    });
    expect(result.find((x) => x.line.name === "Coiffeur")).toMatchObject({
      due: false,
      planned: 0,
    });
    expect(names(result)).not.toContain("Électricité");
  });

  it("a bill is due only once its due date has come, while unsettled and not automatic", () => {
    // The day before Électricité's due date.
    expect(
      names(likely("expense", {}, { today: "2026-12-09" as IsoDate })),
    ).not.toContain("Électricité");
    // Validated: settled.
    const validated = [
      ...txs,
      tx({ lineId: L.electricite, amount: 7120, source: "due" }),
    ];
    expect(names(likely("expense", { transactions: validated }))).not.toContain(
      "Électricité",
    );
    // Automatic bills are never due in Add: they log themselves.
    const lines = ctx.lines.map((l) =>
      l.id === L.electricite ? { ...l, automatic: true } : l,
    );
    expect(names(likely("expense", { lines }))).not.toContain("Électricité");
  });

  it("several due lines come by due date", () => {
    // Téléphone (due the 12th) and Électricité (the 10th), both manual, on the 12th.
    const lines = ctx.lines.map((l) =>
      l.id === L.telephone ? { ...l, automatic: false } : l,
    );
    const result = likely(
      "expense",
      { lines },
      { today: "2026-12-12" as IsoDate },
    );
    expect(names(result).slice(0, 2)).toEqual(["Électricité", "Téléphone"]);
    expect(result[1]).toMatchObject({ due: true, planned: 1599 });
  });
});

describe("likelyLines: refund, income and transfer modes", () => {
  it("refund mode offers spending lines only, ranked like expenses", () => {
    const result = likely("refund");
    expect(names(result)).toEqual([
      "Sorties",
      "Courses",
      "Animaux",
      "Carburant",
      "Cadeaux",
      "Coiffeur",
    ]);
    expect(result.every((x) => x.line.kind === "spending" && !x.due)).toBe(
      true,
    );
  });

  it("income mode offers income lines, due ones first", () => {
    // In the world both were received on the 5th: plan order.
    expect(likely("income")).toEqual([
      { line: lineById(L.salaire), due: false, planned: 240000 },
      { line: lineById(L.titresRestaurant), due: false, planned: 18000 },
    ]);
    // Without the meal vouchers' entry, Titres-restaurant is due and comes first.
    const transactions = txs.filter(
      (t) => t.id !== X.transactions.titresRestaurant,
    );
    expect(likely("income", { transactions })).toEqual([
      { line: lineById(L.titresRestaurant), due: true, planned: 18000 },
      { line: lineById(L.salaire), due: false, planned: 240000 },
    ]);
  });

  it("transfer mode to Provision assurance auto offers its savings line (due the 28th: not due yet)", () => {
    expect(likely("transfer", {}, { toPotId: X.pots.provision })).toEqual([
      { line: lineById(L.provision), due: false, planned: 2917 },
    ]);
    // On the 28th it is due.
    expect(
      likely(
        "transfer",
        {},
        { toPotId: X.pots.provision, today: "2026-12-28" as IsoDate },
      ),
    ).toEqual([{ line: lineById(L.provision), due: true, planned: 2917 }]);
  });

  it("transfer mode leaves out savings lines already settled, and other pots' lines", () => {
    // Voyage was settled on the 5th.
    expect(likely("transfer", {}, { toPotId: X.pots.voyage })).toEqual([]);
    // To an account (no pot): no savings line can settle.
    expect(likely("transfer", {}, { toPotId: null })).toEqual([]);
    // No destination yet: every unsettled savings line.
    expect(names(likely("transfer"))).toEqual(["Provision assurance auto"]);
  });
});

describe("isSettled", () => {
  it("a line with a live transaction counting for the month is settled", () => {
    expect(isSettled(lineById(L.salaire), DEC, ctx)).toBe(true);
    expect(isSettled(lineById(L.voyage), DEC, ctx)).toBe(true);
    expect(isSettled(lineById(L.electricite), DEC, ctx)).toBe(false);
    expect(isSettled(lineById(L.provision), DEC, ctx)).toBe(false);
    expect(isSettled(lineById(L.salaire), "2027-01" as MonthKey, ctx)).toBe(
      false,
    );
  });

  it("a soft-deleted transaction settles nothing", () => {
    const transactions = [
      tx({ lineId: L.electricite, deletedAt: "2026-12-10T19:00:00.000Z" }),
    ];
    expect(
      isSettled(lineById(L.electricite), DEC, { ...ctx, transactions }),
    ).toBe(false);
  });

  it("goes by the month a transaction counts for, not its date", () => {
    // Dated 3 December (novembre) but counting for décembre.
    const early = [
      tx({
        lineId: L.electricite,
        date: "2026-12-03" as IsoDate,
        countsFor: DEC,
      }),
    ];
    expect(
      isSettled(lineById(L.electricite), DEC, { ...ctx, transactions: early }),
    ).toBe(true);
    expect(
      isSettled(lineById(L.electricite), "2026-11" as MonthKey, {
        ...ctx,
        transactions: early,
      }),
    ).toBe(false);
    // countsFor null: the budget month of its date (stored rows are resolved).
    const plain = [
      tx({ lineId: L.electricite, date: "2026-12-03" as IsoDate }),
    ];
    expect(
      isSettled(lineById(L.electricite), "2026-11" as MonthKey, {
        ...ctx,
        transactions: plain,
      }),
    ).toBe(true);
  });

  it("a before-Pocket entry settles its line (setup step 6)", () => {
    const transactions = [tx({ lineId: L.electricite, beforePocket: true })];
    expect(
      isSettled(lineById(L.electricite), DEC, { ...ctx, transactions }),
    ).toBe(true);
  });
});

describe("dayTotals", () => {
  const onDay = (date: string) => txs.filter((t) => t.date === date);

  it("Saturday 5 December: 780 € left (Loyer), 2 580 € came in", () => {
    expect(dayTotals(onDay("2026-12-05"))).toEqual({
      spent: 78000,
      income: 258000,
    });
  });

  it("the design's other days", () => {
    expect(dayTotals(onDay("2026-12-10"))).toEqual({ spent: 22890, income: 0 });
    expect(dayTotals(onDay("2026-12-09"))).toEqual({ spent: 9540, income: 0 });
    expect(dayTotals(onDay("2026-12-08"))).toEqual({ spent: 6400, income: 0 });
    expect(dayTotals(onDay("2026-12-06"))).toEqual({ spent: 12240, income: 0 });
  });

  it("leaves out pot-paid expenses, transfers and adjustments", () => {
    // 1 December: Billets de train, paid with the poche Voyage.
    expect(dayTotals(onDay("2026-12-01"))).toEqual({ spent: 0, income: 0 });
    // 7 December: novembre's leftover moved to Voyage.
    expect(dayTotals(onDay("2026-12-07"))).toEqual({ spent: 0, income: 0 });
    expect(
      dayTotals([
        tx({ type: "adjustment", amount: -5000 }),
        tx({ type: "adjustment", amount: 3000 }),
      ]),
    ).toEqual({ spent: 0, income: 0 });
  });

  it("refunds lower the day's spending; deleted rows count for nothing", () => {
    expect(
      dayTotals([
        tx({ amount: 5000, lineId: L.courses }),
        tx({ type: "refund", amount: 1200, lineId: L.courses }),
        tx({ amount: 9999, deletedAt: "2026-12-10T19:00:00.000Z" }),
        tx({
          type: "income",
          amount: 9999,
          deletedAt: "2026-12-10T19:00:00.000Z",
        }),
      ]),
    ).toEqual({ spent: 3800, income: 0 });
  });
});

describe("activitySummary", () => {
  const decTxs = txs.filter((t) => t.date >= "2026-12-05");

  it("only expenses and refunds: their total (_12 opérations, 486,30 € au total_)", () => {
    const tagged = txs.filter((t) => t.tags.includes("Anniversaire Léa"));
    expect(activitySummary(tagged)).toEqual({
      count: 1,
      amount: 4200,
      form: "total",
    });
    const sorties = [
      ...txs.filter((t) => t.lineId === L.sorties),
      tx({ type: "refund", amount: 500, lineId: L.sorties }),
    ];
    expect(activitySummary(sorties)).toEqual({
      count: 3,
      amount: 4200 + 3800 - 500,
      form: "total",
    });
  });

  it("a pot-paid expense is counted but not added, like a day total", () => {
    expect(
      activitySummary([
        txById(X.transactions.billetsDeTrain),
        txById(X.transactions.cordonnerie),
      ]),
    ).toEqual({ count: 2, amount: 1400, form: "total" });
  });

  it("only income: December's income (_2 opérations, +2 580,00 € au total_)", () => {
    expect(activitySummary(decTxs.filter((t) => t.type === "income"))).toEqual({
      count: 2,
      amount: 258000,
      form: "income",
    });
  });

  it("only transfers: their sum", () => {
    expect(
      activitySummary(decTxs.filter((t) => t.type === "transfer")),
    ).toEqual({ count: 3, amount: 20000 + 10000 + 12640, form: "transfers" });
  });

  it("income or transfers mixed in: the spending only (_de dépenses_)", () => {
    expect(activitySummary(txs.filter((t) => t.date === "2026-12-05"))).toEqual(
      { count: 5, amount: 78000, form: "spending" },
    );
    expect(
      activitySummary([
        tx({ amount: 2000 }),
        tx({ type: "adjustment", amount: -700 }),
      ]),
    ).toEqual({ count: 2, amount: 2000, form: "spending" });
    expect(
      activitySummary([
        txById(X.transactions.salaire),
        txById(X.transactions.virementVoyage),
      ]),
    ).toEqual({ count: 2, amount: 0, form: "spending" });
  });

  it("no operations: 0 in total; deleted rows are not operations", () => {
    expect(activitySummary([])).toEqual({ count: 0, amount: 0, form: "total" });
    expect(
      activitySummary([
        tx({ amount: 2000 }),
        tx({ type: "income", deletedAt: "2026-12-10T19:00:00.000Z" }),
      ]),
    ).toEqual({ count: 1, amount: 2000, form: "total" });
  });
});
