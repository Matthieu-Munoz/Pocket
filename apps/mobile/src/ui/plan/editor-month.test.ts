// The editor and the row it was opened from (plan.md § Line editor, audit
// P10 and P4): the month's amount as Plan computes it, named in the
// sentence when a carry or an override changes it; whether the line is its
// group's only row, so the menu carries the group's actions.
import {
  editorSummary,
  type IsoDate,
  type Line,
  type MonthKey,
} from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { editorMonth, sameMonthAmount } from "./editor-month";
import { lineFormFromLine } from "./line-form";
import { buildPlanContext, planView } from "./plan-data";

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
    const { monthAmount } = editorMonth(view, X.lines.cadeaux);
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
        { month: DEC, current: DEC, rules: W.rules },
        monthAmount ?? undefined,
      ),
    ).toBe(
      "120 € tous les mois ; 150 € en décembre, dont 30 € reportés de novembre",
    );
  });

  it("a line not due this month has no month amount", () => {
    expect(editorMonth(view, X.lines.assuranceAuto).monthAmount).toBeNull();
  });

  it("knows when the line is its group's only row (P4)", () => {
    expect(editorMonth(view, X.lines.coiffeur).onlyRow).toBe(true);
    expect(editorMonth(view, X.lines.loyer).onlyRow).toBe(false);
    // Transport lists Assurance auto (not due) and Carburant: two rows.
    expect(editorMonth(view, X.lines.carburant).onlyRow).toBe(false);
    expect(editorMonth(view, "nope").onlyRow).toBe(false);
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
