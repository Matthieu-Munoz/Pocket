// Les mois à venir on the phone (ahead.md § Android layout, § States, § Data,
// § Accessibility; pocket-components § Coming month row), from the cache on
// the seed (today 10 December 2026, Phase 5 plan, Seed figures).
import {
  type AheadResponse,
  aheadOf,
  type Cents,
  type Id,
  type IsoDate,
  type LocalState,
  type MonthKey,
  monthInputFor,
} from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import { bootstrapFixture } from "@/data/test-fixtures";
import type { LocalData } from "@/data/view";
import { localDataOf } from "../home/local-data";
import {
  aheadView,
  aheadViewOf,
  barGeometry,
  buildAhead,
  comingMonthRows,
} from "./ahead-model";

const TODAY = "2026-12-10" as IsoDate;
/** French typography's spaces as plain ones. */
const plain = (s: string | null | undefined) =>
  s?.replace(/[\u00a0\u202f]/g, " ") ?? null;
const seed = () => bootstrapFixture() as LocalData;

function rowsOf(data: LocalData) {
  const view = aheadView(data, TODAY);
  if (view.kind !== "rows") throw new Error(`no rows: ${view.kind}`);
  return view.rows;
}

describe("aheadView on the seed", () => {
  it("lists janvier to décembre 2027, the current month left out", () => {
    const rows = rowsOf(seed());
    expect(rows).toHaveLength(12);
    expect(rows[0]?.title).toBe("Janvier 2027");
    expect(rows[11]?.title).toBe("Décembre 2027");
    expect(rows.map((r) => r.month)).not.toContain("2026-12");
  });

  it("gives each month its margin, income and planned outgoings, zero cents dropped", () => {
    const [jan, feb, mar] = rowsOf(seed());
    expect(jan?.margin).toBe(58235);
    expect(jan?.marginText).toBe("582,35 €");
    expect(mar?.margin).toBe(55236);
    // The row draws each label and its pencil figure itself: no joined
    // texts in the view (wave 5d: they were unused).
    expect(jan?.income).toBe(258000);
    expect(jan?.expenses).toBe(199765);
    expect(feb?.expenses).toBe(198265);
    expect(mar?.expenses).toBe(202764);
    expect(jan && "incomeText" in jan).toBe(false);
    expect(jan && "expensesText" in jan).toBe(false);
    expect(
      rowsOf(seed())
        .map((r) => r.margin)
        .slice(0, 7),
    ).toEqual([58235, 59735, 55236, 58735, 58235, 58735, 78235]);
  });

  it("the margin carries its difference from the month above, Revenus only when it changes (H2)", () => {
    const rows = rowsOf(seed());
    // The first row has no month above it: the income once, no difference.
    expect(
      rows.slice(0, 7).map((r) => [r.showIncome, plain(r.changeText)]),
    ).toEqual([
      [true, null],
      [false, "+15 €"],
      [false, "−44,99 €"],
      [false, "+34,99 €"],
      [false, "−5 €"],
      [false, "+5 €"],
      [false, "+195 €"],
    ]);
    const jul = rows[6];
    expect(jul?.spoken).toContain(
      "marge prévue 782 euros 35, 195 euros de plus qu’en juin, revenus",
    );
    expect(rows[2]?.spoken).toContain("44 euros 99 de moins qu’en février");
  });

  it("chips juillet's pot-paid bill and décembre's last loan payment, with their own icons", () => {
    const rows = rowsOf(seed());
    const jul = rows.find((r) => r.month === "2027-07");
    expect(jul?.chips).toEqual([
      { text: "Assurance auto payée par la provision", icon: "directions_car" },
    ]);
    const dec = rows.find((r) => r.month === "2027-12");
    expect(dec?.chips).toEqual([
      { text: "Prêt étudiant terminé", icon: "request_quote" },
    ]);
    // Voyage stops at 2 820 € in juin, short of 3 000 €: no target chip.
    expect(rows.flatMap((r) => r.chips.map((c) => c.text))).not.toContain(
      "Voyage atteint 3 000 €",
    );
    expect(rows.filter((r) => r.chips.length > 0)).toHaveLength(2);
  });

  it("says each row in one sentence, planned amounts announced", () => {
    const rows = rowsOf(seed());
    expect(rows[0]?.spoken).toBe(
      "Janvier 2027, marge prévue 582 euros 35, revenus 2580 euros prévus, dépenses prévues 1997 euros 65.",
    );
    expect(rows.find((r) => r.month === "2027-07")?.spoken).toBe(
      "Juillet 2027, marge prévue 782 euros 35, 195 euros de plus qu’en juin, revenus 2580 euros prévus, dépenses prévues 1797 euros 65, assurance auto payée par la provision.",
    );
  });

  it("shares one bar scale: the largest margin fills the row, no zero line", () => {
    const rows = rowsOf(seed());
    const top = Math.max(...rows.map((r) => r.margin));
    const widest = rows.find((r) => r.margin === top);
    expect(widest?.bar).toEqual({ start: 0, width: 1, zero: null });
    expect(rows[0]?.bar.width).toBeCloseTo(58235 / top, 6);
    expect(rows[0]?.bar.start).toBe(0);
  });
});

describe("Ahead from the local store (local-first, Task RMT1)", () => {
  it("gives the same rows as from the old cache: janvier's margin 582,35 €", () => {
    const state = stateFromWorld(W);
    const data = localDataOf(state, TODAY, "2026-12-10T08:00:00.000Z");
    const view = aheadViewOf(buildAhead(state, TODAY), data);
    if (view.kind !== "rows") throw new Error(view.kind);
    expect(view.rows).toHaveLength(12);
    expect(view.rows[0]?.margin).toBe(58235);
    expect(view.rows.map((r) => r.margin)).toEqual(
      rowsOf(seed()).map((r) => r.margin),
    );
  });

  it("empty before setup's start day", () => {
    expect(aheadViewOf(null, seed())).toEqual({ kind: "empty" });
  });

  it("derives today's month input once, not once more for the coming months (F2-8)", () => {
    const state = stateFromWorld(W);
    const reads = (run: (s: LocalState) => unknown) => {
      let n = 0;
      const counted = new Proxy(state, {
        get(target, key, receiver) {
          const value = Reflect.get(target, key, receiver);
          if (key !== "all" || typeof value !== "function") return value;
          return (...args: unknown[]) => {
            n++;
            return value.apply(target, args);
          };
        },
      });
      run(counted);
      return n;
    };
    const oneInput = reads((s) => monthInputFor(s, "2026-12" as MonthKey));
    const ahead = buildAhead(state, TODAY);
    expect(ahead?.ahead).toEqual(aheadOf(state, {}, TODAY));
    expect(reads((s) => buildAhead(s, TODAY))).toBeLessThan(oneInput * 1.5);
  });
});

describe("aheadView states", () => {
  it("before setup: no plan", () => {
    expect(aheadView({ ...seed(), rules: [] }, TODAY)).toEqual({
      kind: "empty",
    });
  });

  it("with no active line: Rien de prévu pour l’instant", () => {
    const data = seed();
    expect(
      aheadView(
        {
          ...data,
          lines: data.lines.map((l) => ({
            ...l,
            archivedAt: "2026-12-01T00:00:00.000Z" as never,
          })),
        },
        TODAY,
      ),
    ).toEqual({ kind: "empty" });
  });
});

const M = (s: string) => s as MonthKey;
const month = (m: string, margin: Cents) => ({
  month: M(m),
  range: { start: `${m}-05`, end: `${m}-28` } as never,
  income: 258000,
  bills: 100000,
  savings: 0,
  spending: 258000 - 100000 - margin,
  margin,
  pots: [],
  loans: [],
});

describe("comingMonthRows: the states of ahead.md", () => {
  it("shows Revenus again where the income changes, and where it comes back (H2)", () => {
    const month = (key: string, income: number) => ({
      month: key as MonthKey,
      income,
      bills: 0,
      savings: 0,
      spending: 0,
      margin: income,
    });
    const rows = comingMonthRows(
      {
        months: [
          month("2027-01", 258000),
          month("2027-02", 258000),
          month("2027-03", 300000),
          month("2027-04", 258000),
          month("2027-05", 258000),
        ],
        milestones: [],
      } as unknown as AheadResponse,
      names,
    );
    expect(rows.map((r) => r.showIncome)).toEqual([
      true,
      false,
      true,
      true,
      false,
    ]);
    // Nothing to carry when the margin is the same.
    expect(rows.map((r) => plain(r.changeText))).toEqual([
      null,
      null,
      "+420 €",
      "−420 €",
      null,
    ]);
  });

  const names = {
    pots: [{ id: "p1" as Id, name: "Voyage", icon: "flight" }],
    accounts: [{ id: "a1" as Id, name: "Prêt auto" }],
    lines: [
      {
        id: "l1" as Id,
        name: "Assurance auto",
        planned: 35000,
        icon: "directions_car",
      },
    ],
  };

  it("a negative margin: real minus sign, the bar left of a zero line, the sentence", () => {
    const ahead: AheadResponse = {
      months: [month("2027-01", 36000), month("2027-02", -12000)],
      milestones: [
        {
          month: M("2027-02"),
          kind: "overPlanned",
          potId: null,
          accountId: null,
          lineId: null,
          amount: 12000,
        },
      ],
    };
    const [jan, feb] = comingMonthRows(ahead, names);
    expect(feb?.marginText).toBe("−120 €");
    expect(feb?.notes).toEqual(["Le plan dépasse les revenus de 120 €."]);
    expect(feb?.chips).toEqual([]);
    // span 480 €: zero at 120/480, février from 0 to the zero line.
    expect(feb?.bar).toEqual({ start: 0, width: 0.25, zero: 0.25 });
    expect(jan?.bar).toEqual({ start: 0.25, width: 0.75, zero: 0.25 });
    expect(feb?.spoken).toBe(
      "Février 2027, marge prévue moins 120 euros, 480 euros de moins qu’en janvier, revenus 2580 euros prévus, dépenses prévues 2700 euros. Le plan dépasse les revenus de 120\u00a0€.",
    );
  });

  it("a pot short of its bill: the row says so, no chip", () => {
    const [jul] = comingMonthRows(
      {
        months: [month("2027-07", 75322)],
        milestones: [
          {
            month: M("2027-07"),
            kind: "potShort",
            potId: "p1" as Id,
            accountId: null,
            lineId: "l1" as Id,
            amount: 2913,
          },
        ],
      },
      names,
    );
    expect(jul?.chips).toEqual([]);
    expect(jul?.notes).toEqual([
      "La provision ne couvre que 320,87 € d’Assurance auto. Les 29,13 € restants comptent dans juillet.",
    ]);
  });

  it("a pot short of its bill reads the bill's amount in that month", () => {
    const [jul] = comingMonthRows(
      {
        months: [month("2027-07", 75322)],
        milestones: [
          {
            month: M("2027-07"),
            kind: "potShort",
            potId: "p1" as Id,
            accountId: null,
            lineId: "l1" as Id,
            amount: 2913,
          },
        ],
      },
      { ...names, lines: [{ id: "l1" as Id, name: "Assurance auto" }] },
      (lineId, m) => (lineId === "l1" && m === "2027-07" ? 35000 : undefined),
    );
    expect(jul?.notes[0]).toMatch(/^La provision ne couvre que 320,87/);
  });

  it("a pot reaching its target: a chip with the pot's icon", () => {
    const [jun] = comingMonthRows(
      {
        months: [month("2027-06", 58735)],
        milestones: [
          {
            month: M("2027-06"),
            kind: "potTarget",
            potId: "p1" as Id,
            accountId: null,
            lineId: null,
            amount: 300000,
          },
        ],
      },
      names,
    );
    expect(jun?.chips).toEqual([
      { text: "Voyage atteint 3 000 €", icon: "flight" },
    ]);
  });

  it("at most three chips: two then +n", () => {
    const chip = (i: number) => ({
      month: M("2027-06"),
      kind: "loanEnd" as const,
      potId: null,
      accountId: "a1" as Id,
      lineId: null,
      amount: null,
      i,
    });
    const three = comingMonthRows(
      {
        months: [month("2027-06", 1000)],
        milestones: [chip(1), chip(2), chip(3)],
      },
      names,
    )[0];
    expect(three?.chips).toHaveLength(3);
    expect(three?.more).toBe(0);
    const four = comingMonthRows(
      {
        months: [month("2027-06", 1000)],
        milestones: [chip(1), chip(2), chip(3), chip(4)],
      },
      names,
    )[0];
    expect(four?.chips).toHaveLength(2);
    expect(four?.more).toBe(2);
    expect(four?.chips[0]).toEqual({
      text: "Prêt auto terminé",
      icon: "request_quote",
    });
  });
});

describe("barGeometry", () => {
  it("all zero: no bar", () => {
    expect(barGeometry(0, 0, 0)).toEqual({ start: 0, width: 0, zero: null });
  });
});
