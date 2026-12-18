// engine-close lane (Phase 5), reports.ts part. Figures from
// docs/design/screens/reports.md#the-example (Entrées, Dépenses, Épargné).
import { describe, expect, it } from "vitest";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import {
  DEC,
  inputOf,
  NOV,
  potRepay,
  tx,
  worldWithNovembre,
} from "./close.testkit";
import { monthlyTotals, plannedByGroup, spendingByGroup } from "./reports";
import type { MonthInput, PlanContext } from "./types";

const G = X.groups;
const L = X.lines;
const input = buildMonthInput(W, DEC);

describe("monthlyTotals", () => {
  const totals = monthlyTotals(input, "2026-07" as MonthKey, DEC);

  it("juillet → décembre 2026 equal reports.md's table to the cent", () => {
    expect(totals.map((t) => [t.month, t.income, t.spending, t.saved])).toEqual(
      [
        ["2026-07", 258000, 214000, 44000],
        ["2026-08", 258000, 206283, 32917],
        ["2026-09", 258000, 234383, 42417],
        ["2026-10", 258000, 201983, 56017],
        ["2026-11", 258000, 210643, 45557],
        ["2026-12", 258000, 129070, 30000],
      ],
    );
  });

  it("novembre's spending is its snapshot (2 094,43 €) plus the 12 € added after close: 2 106,43 € (210643)", () => {
    const nov = W.closes.find((c) => c.month === NOV)?.snapshot;
    expect(nov && nov.bills + nov.spending + nov.unplanned).toBe(209443);
    expect(totals[4]?.spending).toBe(210643);
  });

  it("décembre so far: income 258000, spending 1 290,70 € (Loyer, Prêt auto and the 294,70 € spent), saved 300 €", () => {
    expect(totals[5]).toEqual({
      month: DEC,
      income: 258000,
      spending: 129070,
      saved: 30000,
    });
  });

  it("the check of reports.md § Data holds for juillet and novembre", () => {
    const snap = (month: string) =>
      W.closes.find((c) => c.month === month)?.snapshot;
    const juillet = snap("2026-07");
    const t7 = totals[0];
    // 2 580 − 2 140,00 − 300 = 140
    expect(juillet && t7 && t7.income - t7.spending - juillet.savings).toBe(
      juillet?.leftover,
    );
    const novembre = snap(NOV);
    const t11 = totals[4];
    // 2 580 − 2 094,43 − 329,17 − 30 reportés sur Cadeaux = 126,40 (before the late change)
    expect(
      novembre &&
        t11 &&
        t11.income -
          (t11.spending - 1200) -
          novembre.savings -
          novembre.rolloverCarried,
    ).toBe(12640);
  });

  it("a reopened month is read from its data, not its old snapshot", () => {
    const world = worldWithNovembre({ reopened: true });
    const [nov] = monthlyTotals(inputOf(world, DEC), NOV, NOV);
    // Électricité still to validate counts 0; Voyage's earlier leftover isn't saved yet.
    expect(nov).toEqual({
      month: NOV,
      income: 258000,
      spending: 209443 - 7120,
      saved: 32917,
    });
  });

  it("a negative leftover covered from a pot lowers Épargné by what the pot gave", () => {
    const juillet = W.closes.find((c) => c.month === "2026-07");
    if (!juillet) throw new Error("no juillet");
    const ctx: MonthInput = {
      ...input,
      closes: [
        {
          ...juillet,
          leftoverChoice: { kind: "pot", potId: X.pots.voyage },
          snapshot: {
            ...juillet.snapshot,
            unplanned: juillet.snapshot.unplanned + 29000,
            leftToSpend: -15000,
            leftover: -15000,
          },
        },
      ],
      pendingTransfers: [
        {
          ...potRepay(tx({}), 10000, X.pots.voyage),
          kind: "coverFromPot",
          sourceTransactionId: null,
          sourceMonth: "2026-07" as MonthKey,
        },
      ],
    };
    const [t] = monthlyTotals(
      ctx,
      "2026-07" as MonthKey,
      "2026-07" as MonthKey,
    );
    expect(t?.saved).toBe(30000 - 10000);
  });

  it("a reclose that covers the difference from the pot again counts both covers", () => {
    // Juillet closed at −15000, 10000 covered (pot short); reopened, a late
    // expense brings it to −20000, the reclose covers the −10000 difference.
    const juillet = W.closes.find((c) => c.month === "2026-07");
    if (!juillet) throw new Error("no juillet");
    const cover = (amount: number, doneAt: string | null) => ({
      ...potRepay(tx({}), amount, X.pots.voyage),
      kind: "coverFromPot" as const,
      sourceTransactionId: null,
      sourceMonth: "2026-07" as MonthKey,
      doneAt,
    });
    const ctx: MonthInput = {
      ...input,
      closes: [
        {
          ...juillet,
          leftoverChoice: { kind: "pot", potId: X.pots.voyage },
          snapshot: {
            ...juillet.snapshot,
            unplanned: juillet.snapshot.unplanned + 34000,
            leftToSpend: -20000,
            leftover: -20000,
          },
        },
      ],
      pendingTransfers: [
        cover(10000, "2026-08-06T18:00:00.000Z"),
        cover(10000, null),
      ],
    };
    const [t] = monthlyTotals(
      ctx,
      "2026-07" as MonthKey,
      "2026-07" as MonthKey,
    );
    expect(t?.saved).toBe(30000 - 20000);
  });

  it("a reclose that keeps the difference with carry still counts what was sent before the reopen", () => {
    // Novembre's 126,40 € went to Voyage (done); reopened, the leftover
    // became 100 €, the −26,40 € difference kept with carry.
    const world = worldWithNovembre({ reopened: false });
    const ctx = inputOf(
      {
        ...world,
        closes: world.closes.map((c) =>
          c.month === NOV
            ? {
                ...c,
                leftoverChoice: { kind: "carry" as const },
                snapshot: { ...c.snapshot, leftover: 10000 as Cents },
              }
            : c,
        ),
      },
      DEC,
    );
    const [nov] = monthlyTotals(ctx, NOV, NOV);
    expect(nov?.saved).toBe(32917 + 12640);
  });

  it("a close with no leftover transfer reads its stored split: only the pot's share is saved (D14)", () => {
    const world = worldWithNovembre({ reopened: false });
    const ctx = inputOf(
      {
        ...world,
        pendingTransfers: world.pendingTransfers.filter(
          (p) => p.sourceMonth !== NOV,
        ),
        closes: world.closes.map((c) =>
          c.month === NOV
            ? { ...c, leftoverSplit: { pot: 8000, nextMonth: 4640 } }
            : c,
        ),
      },
      DEC,
    );
    const [nov] = monthlyTotals(ctx, NOV, NOV);
    expect(nov?.saved).toBe(32917 + 8000);
  });

  it("from after to: no months", () => {
    expect(monthlyTotals(input, DEC, NOV)).toEqual([]);
  });
});

describe("spendingByGroup and plannedByGroup", () => {
  const novembre = inputOf(worldWithNovembre({ reopened: false }), NOV);

  it("novembre: each group's real, bills and spending lines, in plan order (reports.md report 2)", () => {
    expect(spendingByGroup(novembre)).toEqual([
      { groupId: G.logement, amount: 85120 },
      { groupId: G.courses, amount: 14130 },
      { groupId: G.transport, amount: 7200 },
      { groupId: G.abonnements, amount: 2948 },
      { groupId: G.sorties, amount: 4850 },
      { groupId: G.sante, amount: 0 },
      { groupId: G.animaux, amount: 3890 },
      { groupId: G.cadeaux, amount: 9000 },
      { groupId: G.prets, amount: 31100 },
    ]);
  });

  it("novembre: groups plus hors plan (512,05 € + 12 €) give the 2 106,43 €", () => {
    const groups = spendingByGroup(novembre).reduce((a, g) => a + g.amount, 0);
    expect(groups + 51205 + 1200).toBe(210643);
  });

  it("novembre planned, from its snapshot: 1 663,48 € in all", () => {
    const planned = plannedByGroup(novembre);
    expect(planned.map((g) => g.groupId)).toEqual(
      spendingByGroup(novembre).map((g) => g.groupId),
    );
    expect(planned).toContainEqual({ groupId: G.logement, amount: 84800 });
    expect(planned).toContainEqual({ groupId: G.prets, amount: 31100 });
    expect(planned).toContainEqual({ groupId: G.abonnements, amount: 2948 });
    expect(planned).toContainEqual({ groupId: G.sante, amount: 2500 });
    expect(planned.reduce((a, g) => a + g.amount, 0)).toBe(166348);
  });

  it("a closed month's planned stays its snapshot's after the plan changes", () => {
    const changed: MonthInput = {
      ...novembre,
      lines: novembre.lines.map((l) =>
        l.id === L.loyer ? { ...l, amount: 90000 as Cents } : l,
      ),
    };
    expect(plannedByGroup(changed)).toContainEqual({
      groupId: G.logement,
      amount: 84800,
    });
  });

  it("décembre so far: real excludes pot-paid expenses, a pot-paid bill counts its uncovered part", () => {
    const sortiesFromPot = tx({
      lineId: L.sorties,
      amount: 5000 as Cents,
      date: "2026-12-09",
      paidFromPotId: X.pots.voyage,
    });
    const assurance = tx({
      lineId: L.assuranceAuto,
      amount: 35000 as Cents,
      date: "2026-12-09",
      paidFromPotId: X.pots.provision,
    });
    const dec: MonthInput = {
      ...input,
      transactions: [...input.transactions, sortiesFromPot, assurance],
      pendingTransfers: [
        ...input.pendingTransfers,
        potRepay(sortiesFromPot, 5000, X.pots.voyage),
        potRepay(assurance, 11668, X.pots.provision),
      ],
    };
    expect(spendingByGroup(dec)).toEqual([
      { groupId: G.logement, amount: 78000 },
      { groupId: G.courses, amount: 6430 },
      { groupId: G.transport, amount: 5000 + 35000 - 11668 },
      { groupId: G.abonnements, amount: 0 },
      { groupId: G.sorties, amount: 8000 },
      { groupId: G.sante, amount: 0 },
      { groupId: G.animaux, amount: 1290 },
      { groupId: G.cadeaux, amount: 4500 },
      { groupId: G.prets, amount: 21600 },
    ]);
  });

  it("décembre planned: the plan with Cadeaux's carry; juillet 2027 leaves the pot-paid Assurance auto out", () => {
    expect(plannedByGroup(input)).toEqual([
      { groupId: G.logement, amount: 84800 },
      { groupId: G.courses, amount: 15500 },
      { groupId: G.transport, amount: 8000 },
      { groupId: G.abonnements, amount: 2948 },
      { groupId: G.sorties, amount: 6000 },
      { groupId: G.sante, amount: 2500 },
      { groupId: G.animaux, amount: 4000 },
      { groupId: G.cadeaux, amount: 15000 },
      { groupId: G.prets, amount: 31100 },
    ]);
    const july = buildMonthInput(W, "2027-07" as MonthKey);
    expect(plannedByGroup(july)).toContainEqual({
      groupId: G.transport,
      amount: 8000,
    });
  });
});

describe("monthlyTotals on a closed month changed after its close (wave 5d)", () => {
  const LATE_AT = "2026-12-09T10:00:00.000Z";
  const template = W.transactions.find(
    (t) => t.id === X.transactions.horsPlanApresCloture,
  ) as Transaction;
  /** A row of novembre (dated 3 décembre) added on 9 December, after the close. */
  const late = (
    n: number,
    patch: Partial<Transaction> & Pick<Transaction, "type" | "amount">,
  ): Transaction =>
    ({
      ...template,
      id: `0000e2e0-0000-4000-8000-0000000000f${n}` as Id,
      date: "2026-12-03" as IsoDate,
      createdAt: LATE_AT,
      updatedAt: LATE_AT,
      ...patch,
    }) as Transaction;

  /** The world without the seed's late 12 €, with `rows` and their late change instead. */
  function ctxWith(rows: Transaction[], lateChange: Cents | null): PlanContext {
    return {
      ...input,
      transactions: [
        ...input.transactions.filter(
          (t) => t.id !== X.transactions.horsPlanApresCloture,
        ),
        ...rows,
      ],
      carried: [
        ...input.carried.filter((c) => c.reason !== "lateChange"),
        ...(lateChange === null
          ? []
          : [
              {
                id: "0000e2e0-0000-4000-8000-0000000000e1" as Id,
                intoMonth: DEC,
                amount: lateChange,
                reason: "lateChange" as const,
                fromMonth: NOV,
                lineId: null,
                createdAt: LATE_AT,
                updatedAt: LATE_AT,
              },
            ]),
      ],
    } as PlanContext;
  }
  const nov = (ctx: PlanContext) => monthlyTotals(ctx, NOV, NOV)[0];
  const quiet = nov(ctxWith([], null));

  it("without late rows: the snapshot's 2 094,43 €", () => {
    expect(quiet?.spending).toBe(209443);
  });

  it("a late income (+100 €) doesn't lower Dépenses; it counts in Entrées", () => {
    const t = nov(
      ctxWith([late(1, { type: "income", amount: 10000 })], 10000 as Cents),
    );
    expect(t?.spending).toBe(209443);
    expect(t?.income).toBe((quiet?.income ?? 0) + 10000);
  });

  it("a late refund (5 €) lowers Dépenses", () => {
    const t = nov(
      ctxWith([late(2, { type: "refund", amount: 500 })], 500 as Cents),
    );
    expect(t?.spending).toBe(209443 - 500);
    expect(t?.income).toBe(quiet?.income);
  });

  it("a late 12 € expense, with the income and the refund: only the spending moves Dépenses", () => {
    const t = nov(
      ctxWith(
        [
          late(1, { type: "income", amount: 10000 }),
          late(2, { type: "refund", amount: 500 }),
          late(3, { type: "expense", amount: 1200, lineId: L.courses as Id }),
        ],
        (10000 + 500 - 1200) as Cents,
      ),
    );
    expect(t?.spending).toBe(209443 - 500 + 1200);
    expect(t?.income).toBe((quiet?.income ?? 0) + 10000);
  });
});
