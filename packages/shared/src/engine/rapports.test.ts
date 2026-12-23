// Rapports as locked (D14): the months by bar and line, the purchases outside
// the plan, and the habits the prototype finds in them (rapports/app.js).
import { describe, expect, it } from "vitest";
import type { IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { closePreview, closeSnapshot } from "./close";
import {
  DEC,
  inputOf,
  NOV,
  potRepay,
  tx,
  worldWithNovembre,
} from "./close.testkit";
import {
  purchaseLabel,
  type ReportPurchase,
  reportMonths,
  unplannedHabits,
} from "./rapports";
import { monthlyTotals } from "./reports";

const JUL = "2026-07" as MonthKey;
const today = W.today as IsoDate;

describe("reportMonths", () => {
  const ctx = inputOf(worldWithNovembre({ reopened: false }), DEC);
  const months = reportMonths(ctx, JUL, DEC, today);

  it("agrees with monthlyTotals: income, spent, saved", () => {
    const totals = monthlyTotals(ctx, JUL, DEC);
    expect(months.map((m) => [m.month, m.income, m.spent, m.saved])).toEqual(
      totals.map((t) => [t.month, t.income, t.spending, t.saved]),
    );
  });

  it("novembre is closed: four bars add up, the yellow part is the 126,40 € sent to Voyage", () => {
    const nov = months.find((m) => m.month === NOV);
    if (!nov) throw new Error("no novembre");
    expect(nov.status).toBe("closed");
    expect(nov.sentToPot).toBe(12640);
    expect(nov.saved).toBe(nov.savings + 12640);
    expect(nov.fixed + nov.everyday + nov.unplanned).toBe(nov.spent);
    expect(nov.kept).toBe(nov.income - nov.spent - nov.saved);
    expect(nov.lateUnplanned).toBe(1200);
    expect(nov.planned.margin).toBe(
      nov.planned.income -
        nov.planned.fixed -
        nov.planned.everyday -
        nov.planned.savings,
    );
    expect(nov.lines.every((l) => l.kind !== ("income" as string))).toBe(true);
  });

  it("décembre is today's month, real so far; its purchases outside the plan are listed, largest first", () => {
    const dec = months.find((m) => m.month === DEC);
    if (!dec) throw new Error("no décembre");
    expect(dec.status).toBe("current");
    expect(dec.sentToPot).toBe(0);
    const amounts = dec.purchases.map((p) => p.amount);
    expect(amounts).toEqual([...amounts].sort((a, b) => b - a));
  });

  it("a month ended and not closed is toClose", () => {
    const later = reportMonths(
      buildMonthInput(W, DEC),
      DEC,
      DEC,
      "2027-01-10" as IsoDate,
    );
    expect(later[0]?.status).toBe("toClose");
  });
});

describe("a purchase with a description and no name", () => {
  it("is shown by its description, and stays unnamed for what comes back", () => {
    const month = "2026-12" as MonthKey;
    const base = W.transactions.find(
      (t) => t.type === "expense" && t.lineId === null && !t.beforePocket,
    );
    if (!base) throw new Error("no purchase outside the plan");
    const described = {
      ...base,
      id: "described" as never,
      name: null,
      description: " Clé de la cave ",
      date: "2026-12-08" as IsoDate,
      countsFor: null,
      paidFromPotId: null,
    };
    const blank = { ...described, id: "blank" as never, description: "  " };
    const input = inputOf(
      { ...W, transactions: [...W.transactions, described, blank] },
      month,
    );
    const [dec] = reportMonths(input, month, month, "2026-12-10" as IsoDate);
    const of = (id: string) =>
      dec?.purchases.find((p) => p.transactionId === id);
    expect(of("described")).toMatchObject({
      name: null,
      description: "Clé de la cave",
    });
    expect(of("blank")).toMatchObject({ name: null, description: null });
    expect(purchaseLabel({ name: "Lampe", description: "Bureau" })).toBe(
      "Lampe",
    );
    expect(purchaseLabel({ name: null, description: "Bureau" })).toBe("Bureau");
    expect(purchaseLabel({ name: null })).toBeNull();
  });
});

describe("unplannedHabits (the prototype's July → November)", () => {
  const OFF: [string, number][][] = [
    [
      ["Réparation de la voiture", 19972],
      ["Concert", 13800],
      ["Valise", 8990],
      ["Pharmacie", 1840],
      ["Pressing", 1650],
      ["Parking", 900],
    ],
    [
      ["Tente", 15900],
      ["Chaussures", 13575],
      ["Location de vélos", 6200],
      ["Pharmacie", 2310],
      ["Parking", 1450],
    ],
    [
      ["Lave-linge", 42900],
      ["Manteau", 13990],
      ["Fournitures", 5175],
      ["pharmacie ", 3120],
      ["Pressing", 1850],
      ["Parking", 1000],
    ],
    [
      ["Entretien de la chaudière", 13400],
      ["Dentiste", 12000],
      ["Livres", 5195],
      ["Pharmacie", 1990],
      ["Pressing", 1700],
      ["Parking", 850],
    ],
    [
      ["Lunettes", 26400],
      ["Plombier", 12765],
      ["Réparation du vélo", 8990],
      ["Pressing", 1850],
      ["Parking", 1200],
      ["Pharmacie", 1200],
    ],
  ];
  const closed = OFF.map((rows, i) => ({
    month: `2026-0${7 + i}`
      .replace("2026-010", "2026-10")
      .replace("2026-011", "2026-11") as MonthKey,
    purchases: rows.map(
      ([name, amount], j): ReportPurchase => ({
        transactionId: `t${i}-${j}` as never,
        name: name.trim() === "" ? null : name.trim(),
        date: "2026-07-10" as IsoDate,
        amount,
      }),
    ),
  }));

  it("Achats ponctuels at about 440 € a month, then Pharmacie, Pressing and Parking", () => {
    const habits = unplannedHabits(closed);
    expect(
      habits.map((h) => [
        h.kind,
        h.name,
        h.months,
        h.count,
        h.perMonth,
        h.suggested,
        h.step,
      ]),
    ).toEqual([
      ["oneOff", null, 5, 15, 43850, 44000, 1000],
      ["recurring", "Pharmacie", 5, 5, 2092, 2500, 500],
      ["recurring", "Pressing", 4, 4, 1410, 1500, 500],
      ["recurring", "Parking", 5, 5, 1080, 1500, 500],
    ]);
  });

  it("a name in 2 of 5 months is a one-off; fewer than 3 one-offs: no Achats ponctuels", () => {
    const two = closed.slice(0, 2).map((m) => ({
      ...m,
      purchases: m.purchases.filter((p) => p.name === "Pharmacie"),
    }));
    expect(unplannedHabits(two)).toEqual([]);
    expect(unplannedHabits([])).toEqual([]);
  });
});

it("classifies corrections made offline before another device closes, even at zero net", () => {
  const ctx = inputOf(worldWithNovembre(), NOV);
  const old = reportMonths(ctx, NOV, NOV, today)[0];
  const income = ctx.transactions.find(
    (t) => t.amount === 240000 && t.date.startsWith("2026-11"),
  );
  const spending = ctx.transactions.find(
    (t) =>
      t.type === "expense" &&
      t.lineId &&
      ctx.lines.find((l) => l.id === t.lineId)?.kind === "spending" &&
      t.date.startsWith("2026-11"),
  );
  if (!old || !income || !spending)
    throw new Error("Missing November fixtures");
  const transactions = ctx.transactions.map((t) =>
    t === income
      ? { ...t, amount: t.amount + 1000 }
      : t === spending
        ? { ...t, amount: t.amount + 500 }
        : t,
  );
  const updated = {
    ...ctx,
    transactions: [...transactions, tx({ amount: 500 })],
  };
  const [report] = reportMonths(updated, NOV, NOV, today);
  expect(report).toMatchObject({
    income: old.income + 1000,
    everyday: old.everyday + 500,
    unplanned: old.unplanned + 500,
    planned: old.planned,
  });
  const [total] = monthlyTotals(updated, NOV, NOV);
  expect(total).toMatchObject({
    income: old.income + 1000,
    spending: old.spent + 1000,
  });
});

describe("closed reports reconcile bars, details and recovery", () => {
  const base = inputOf(worldWithNovembre(), NOV);
  function history(rows: typeof base.transactions) {
    const original = base.closes.find((c) => c.month === NOV);
    if (!original) throw new Error("Missing November close");
    const ctx = {
      ...base,
      carried: [],
      pendingTransfers: [],
      transactions: rows,
      closes: [],
    };
    const snapshot = closeSnapshot(closePreview(ctx, []));
    return {
      ...ctx,
      closes: [
        {
          ...original,
          snapshot,
          leftoverSplit: { pot: 0, nextMonth: snapshot.leftover },
          leftoverChoice: { kind: "carry" as const },
        },
      ],
    };
  }
  it("preserves a partial legacy snapshot with an offsetting pair absent", () => {
    const other = tx({ type: "income", amount: 1500 });
    const ledger = history([tx({ type: "income" }), tx({}), other]);
    const [r] = reportMonths(
      { ...ledger, transactions: [other] },
      NOV,
      NOV,
      today,
    );
    expect(r).toMatchObject({
      income: 2500,
      unplanned: 1000,
      lateUnplanned: 0,
    });
  });
  it.each([null, X.lines.courses])(
    "editing a retained income does not erase absent purchases on %s",
    (lineId) => {
      const other = tx({ type: "income", amount: 1500 });
      const ledger = history([tx({ type: "income" }), tx({ lineId }), other]);
      const deletedAt = "2026-12-10T18:00:00.000Z";
      const removed = { ...other, deletedAt, updatedAt: deletedAt };
      const closedMonthEdits = [
        {
          id: other.id,
          transactionId: other.id,
          kind: "deleted" as const,
          month: NOV,
          createdAt: deletedAt,
          updatedAt: deletedAt,
        },
      ];
      for (const deleted of [false, true]) {
        const ctx = {
          ...ledger,
          transactions: [deleted ? removed : other],
          closedMonthEdits,
          carried: deleted ? change(-1500) : [],
        };
        const [r] = reportMonths(ctx, NOV, NOV, today);
        expect(r).toMatchObject({
          income: deleted ? 1000 : 2500,
          spent: 1000,
          unplanned: lineId === null ? 1000 : 0,
          lateUnplanned: 0,
        });
      }
    },
  );
  it("honours known deletions even when purged at zero net", () => {
    const ledger = history([tx({ type: "income" }), tx({})]);
    const [r] = reportMonths(
      {
        ...ledger,
        transactions: [],
        closedMonthEdits: ledger.transactions.map((t) => ({
          id: t.id,
          transactionId: null,
          kind: "deleted" as const,
          month: NOV,
          createdAt: today,
          updatedAt: today,
        })),
      },
      NOV,
      NOV,
      today,
    );
    expect(r).toMatchObject({ income: 0, unplanned: 0 });
  });
  it("preserves equal income and spending if the legacy rows are absent", () => {
    const ledger = history([tx({ type: "income" }), tx({})]);
    const [r] = reportMonths({ ...ledger, transactions: [] }, NOV, NOV, today);
    expect(r).toMatchObject({
      income: 1000,
      unplanned: 1000,
      lateUnplanned: 0,
    });
  });
  const change = (amount: number) => [
    {
      id: X.lines.loyer,
      intoMonth: DEC,
      amount,
      reason: "lateChange" as const,
      fromMonth: NOV,
      lineId: null,
      createdAt: today,
      updatedAt: today,
    },
  ];
  it("moving a bill to the pot changes fixed costs only", () => {
    const bill = tx({ lineId: X.lines.loyer });
    const covered = { ...bill, paidFromPotId: X.pots.voyage };
    const ctx = {
      ...history([bill]),
      transactions: [covered],
      pendingTransfers: [potRepay(covered, 1000, X.pots.voyage)],
      carried: change(1000),
    };
    for (const closes of [ctx.closes, []]) {
      const [r] = reportMonths({ ...ctx, closes }, NOV, NOV, today);
      expect(r).toMatchObject({ fixed: 0, unplanned: 0, lateUnplanned: 0 });
      expect(r?.lines.find((l) => l.lineId === X.lines.loyer)?.real).toBe(0);
    }
  });
  it("a corrected savings line agrees with its aggregate", () => {
    const saving = tx({
      type: "transfer",
      lineId: X.lines.voyage,
      toPotId: X.pots.voyage,
      toAccountId: X.accounts.livretA,
    });
    const [r] = reportMonths(
      {
        ...history([saving]),
        transactions: [{ ...saving, amount: 1300 }],
        carried: change(-300),
      },
      NOV,
      NOV,
      today,
    );
    expect(r?.savings).toBe(1300);
    expect(r?.lines.find((l) => l.lineId === X.lines.voyage)?.real).toBe(1300);
  });
});
