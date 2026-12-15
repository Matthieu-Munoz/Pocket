// The editor and the row it was opened from (plan.md § Line editor, audit
// P10 and P4): the month's amount as Plan computes it, named in the
// sentence when a carry or an override changes it; whether the line is its
// group's only row, so the menu carries the group's actions.
import {
  editorSummary,
  type Group,
  type IsoDate,
  type Line,
  type MonthKey,
  planBundle,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { editorMonth, sameMonthAmount } from "./editor-month";
import { lineFormFromLine } from "./line-form";
import { buildPlanContext, planContextOf, planView } from "./plan-data";

const DEC = "2026-12" as MonthKey;
const ctx = buildPlanContext(
  {
    rules: W.rules,
    groups: W.groups,
    lines: W.lines.filter((l) => !W.baselineExcludes.includes(l.id)),
    overrides: W.overrides,
    setupDone: true,
    actuals: {
      transactions: [],
      carried: W.carried.filter((c) => c.lineId === X.lines.cadeaux),
      pendingTransfers: [],
      pots: [],
      accounts: [],
      closes: [],
    },
  },
  "2026-12-10" as IsoDate,
);
const view = planView(DEC, ctx);
const line = (id: string) => W.lines.find((l) => l.id === id) as Line;

describe("editorMonth", () => {
  it("gives Cadeaux's décembre with its carry, so the sentence names it (P10)", () => {
    const { monthAmount } = editorMonth(view, X.lines.cadeaux, ctx);
    expect(monthAmount).toEqual({
      month: DEC,
      planned: 12000,
      carried: 3000,
      override: null,
    });
    const cadeaux = line(X.lines.cadeaux);
    expect(
      editorSummary(
        cadeaux,
        { month: DEC, current: DEC, rules: W.rules, accounts: W.accounts },
        monthAmount ?? undefined,
      ),
    ).toBe(
      "120 € tous les mois ; 150 € en décembre, dont 30 € reportés de novembre",
    );
  });

  it("a line not due this month has no month amount", () => {
    expect(
      editorMonth(view, X.lines.assuranceAuto, ctx).monthAmount,
    ).toBeNull();
  });

  it("knows when the line is its group's only row (P4)", () => {
    expect(editorMonth(view, X.lines.coiffeur, ctx).onlyRow).toBe(true);
    expect(editorMonth(view, X.lines.loyer, ctx).onlyRow).toBe(false);
    // Transport lists Assurance auto (not due) and Carburant: two rows.
    expect(editorMonth(view, X.lines.carburant, ctx).onlyRow).toBe(false);
    expect(editorMonth(view, "nope", ctx).onlyRow).toBe(false);
  });

  it("knows whether its group can change places in its band (Déplacer)", () => {
    const bandOf = (id: string) =>
      view.bands.find((b) =>
        b.sections.some((s) => s.rows.some((r) => r.planned.line.id === id)),
      );
    // Several groups share Loyer's band; a band of one group has no order.
    expect(bandOf(X.lines.loyer)?.sections.length).toBeGreaterThan(1);
    expect(editorMonth(view, X.lines.loyer, ctx).groupMoves).toBe(true);
    expect(bandOf(X.lines.salaire)?.sections.length).toBe(1);
    expect(editorMonth(view, X.lines.salaire, ctx).groupMoves).toBe(false);
  });

  it("a group with nothing this month still counts in its band's order", () => {
    // A second income group, its one line every three months from janvier.
    const prime = {
      ...line(X.lines.salaire),
      id: "prime",
      groupId: "primes",
      frequency: "every3",
      anchorMonth: "2027-01",
    } as unknown as Line;
    const revenus = W.groups.find(
      (g) => g.id === line(X.lines.salaire).groupId,
    );
    const more = {
      ...ctx,
      groups: [...ctx.groups, { ...revenus, id: "primes" } as Group],
      lines: [...ctx.lines, prime],
    };
    const shown = planView(DEC, more);
    expect(shown.sections.some((s) => s.group.id === prime.groupId)).toBe(
      false,
    );
    expect(editorMonth(shown, X.lines.salaire, more).groupMoves).toBe(true);
  });
});

// A closed month (plan.md § Line editor; audit round, wave B review): Plan
// reads its snapshot, whose planned amount holds the carry in. The sentence
// says what the web's does for the same month (`monthAmountFor` on its
// closed plan view): the carry from the month's rollover entries, the rest
// as the plan; the snapshot can't tell an override, so none is named.
describe("editorMonth on a closed month", () => {
  const november = W.closes.find((c) => c.month === "2026-11");
  if (!november) throw new Error("no novembre close");
  const snapLine = (lineId: string, kind: string, planned: number) => ({
    lineId,
    kind,
    planned,
    actual: planned,
    rolloverCarry: 0,
  });
  const closedDec = {
    ...november,
    id: "00000000-0000-4000-8000-0000000000c1",
    month: DEC,
    reopenedAt: null,
    snapshot: {
      ...november.snapshot,
      month: DEC,
      lines: [
        snapLine(X.lines.cadeaux, "spending", 15000),
        snapLine(X.lines.electricite, "bill", 7500),
        snapLine(X.lines.loyer, "bill", 78000),
      ],
    },
  } as (typeof W.closes)[number];
  const elecOverride = {
    id: "00000000-0000-4000-8000-0000000000c2",
    createdAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-01T08:00:00.000Z",
    lineId: X.lines.electricite,
    month: DEC,
    amount: 7500,
  } as (typeof W.overrides)[number];
  const closedCtx = buildPlanContext(
    {
      rules: W.rules,
      groups: W.groups,
      lines: W.lines.filter((l) => !W.baselineExcludes.includes(l.id)),
      overrides: [...W.overrides, elecOverride],
      setupDone: true,
      actuals: {
        transactions: [],
        carried: W.carried,
        pendingTransfers: [],
        pots: [],
        accounts: [],
        closes: [closedDec],
      },
    },
    "2027-01-10" as IsoDate,
  );
  const closedView = planView(DEC, closedCtx);
  const say = (id: string) =>
    editorSummary(
      line(id),
      {
        month: DEC,
        current: "2027-01" as MonthKey,
        rules: W.rules,
        accounts: W.accounts,
      },
      editorMonth(closedView, id, closedCtx).monthAmount ?? undefined,
    );

  it("names Cadeaux's carry in, as the web does, not the snapshot's total alone", () => {
    expect(
      editorMonth(closedView, X.lines.cadeaux, closedCtx).monthAmount,
    ).toEqual({ month: DEC, planned: 12000, carried: 3000, override: null });
    expect(say(X.lines.cadeaux).replace(/[  ]/g, " ")).toBe(
      "120 € tous les mois ; 150 € en décembre 2026, dont 30 € reportés de novembre 2026",
    );
  });

  it("names no override: the snapshot can't tell one from the plan", () => {
    expect(
      editorMonth(closedView, X.lines.electricite, closedCtx).monthAmount
        ?.override,
    ).toBeNull();
    expect(say(X.lines.electricite)).not.toContain("montant différent");
  });
});

describe("editorMonth over planBundle (local-first, Task RMP1)", () => {
  const state = stateFromWorld(W);
  const today = "2026-12-10" as IsoDate;
  const fromStore = (month: MonthKey, lineId: string) => {
    const ctx = planContextOf(planBundle(state, { today, month }));
    return editorMonth(planView(month, ctx), lineId, ctx);
  };

  it("Cadeaux in décembre: 150 €, 30 € of it carried from novembre", () => {
    expect(fromStore(DEC, X.lines.cadeaux).monthAmount).toEqual({
      month: DEC,
      planned: 12000,
      carried: 3000,
      override: null,
    });
  });

  it("a closed month from the store: its snapshot's amount, no override named", () => {
    const NOV = "2026-11" as MonthKey;
    const b = planBundle(state, { today, month: NOV });
    const snap = b.close?.snapshot.lines.find(
      (l) => l.lineId === X.lines.courses,
    );
    const amount = fromStore(NOV, X.lines.courses).monthAmount;
    expect(amount?.override).toBe(null);
    expect((amount?.planned ?? 0) + (amount?.carried ?? 0)).toBe(snap?.planned);
  });
});

describe("sameMonthAmount", () => {
  const start = lineFormFromLine(line(X.lines.cadeaux));

  it("holds while nothing that sets the month's amount changes", () => {
    expect(sameMonthAmount(start, { ...start, name: "Fêtes" })).toBe(true);
  });

  it("drops once the amount or the schedule changes", () => {
    expect(sameMonthAmount(start, { ...start, amount: 13000 })).toBe(false);
    expect(sameMonthAmount(start, { ...start, frequency: "yearly" })).toBe(
      false,
    );
  });
});
