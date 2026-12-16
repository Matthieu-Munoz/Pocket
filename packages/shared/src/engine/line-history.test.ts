// The months of a spending line its open bar draws (pocket-objects.md §
// Spending bar): known ones only, the partial ones apart.
import { describe, expect, it } from "vitest";
import type { Line } from "../domain/lines";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { ownMonthExpense, ownMonthWorld } from "../fixtures/own-month";
import { syntheticYear } from "../fixtures/synthetic-year";
import { DEC, exampleInput, ID, row, startOn } from "./first-month.testkit";
import { lineHistory, usualSpending } from "./line-history";
import { yearGrid } from "./projection";
import type { MonthInput } from "./types";

const d = (s: string) => s as IsoDate;
const m = (s: string) => s as MonthKey;
const TODAY = d("2026-12-10");
const L = X.lines;
const input = buildMonthInput(W, DEC);
const withLine = (id: Id, change: Partial<Line>): MonthInput => ({
  ...input,
  lines: input.lines.map((l) => (l.id === id ? { ...l, ...change } : l)),
});
const short = (from: MonthInput, id: Id, today = TODAY) =>
  lineHistory(from, id, today).map((x) => [x.month, x.spent, x.partial]);

describe("lineHistory", () => {
  it("five past months and this one, oldest first", () => {
    expect(short(input, L.carburant)).toEqual([
      ["2026-07", 8000, false],
      ["2026-08", 8000, false],
      ["2026-09", 8000, false],
      ["2026-10", 8000, false],
      ["2026-11", 7200, false],
      ["2026-12", 5000, true],
    ]);
  });

  it("never more than six, none before the budget's first month", () => {
    expect(
      lineHistory({ ...input }, L.carburant, d("2027-01-10")).map(
        (x) => x.month,
      ),
    ).toEqual([
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
      "2027-01",
    ]);
    const later = {
      ...input,
      rules: [{ fromMonth: m("2026-11"), startDay: 5 }],
    };
    expect(short(later, L.carburant).map(([month]) => month)).toEqual([
      "2026-11",
      "2026-12",
    ]);
  });

  it("a month Pocket doesn't know is absent, never zero", () => {
    // Closed with its totals only.
    const totals = {
      ...input,
      closes: input.closes.map((c) =>
        c.month === "2026-08"
          ? { ...c, snapshot: { ...c.snapshot, lines: [] } }
          : c,
      ),
    };
    expect(short(totals, L.carburant).map(([month]) => month)).toEqual([
      "2026-07",
      "2026-09",
      "2026-10",
      "2026-11",
      "2026-12",
    ]);
  });

  it("a line made on 15 October: nothing before, octobre partial", () => {
    const made = withLine(L.coiffeur, {
      startMonth: m("2026-10"),
      createdAt: "2026-10-15T10:00:00.000Z",
    });
    const closes = made.closes.map((c) =>
      c.month < "2026-10"
        ? {
            ...c,
            snapshot: {
              ...c.snapshot,
              lines: c.snapshot.lines.filter((l) => l.lineId !== L.coiffeur),
            },
          }
        : c,
    );
    expect(short({ ...made, closes }, L.coiffeur)).toEqual([
      ["2026-10", 2500, true],
      ["2026-11", 0, false],
      ["2026-12", 0, true],
    ]);
  });

  it("the first month started on the 15th is partial", () => {
    const rows = [
      row({ date: d("2026-12-16"), lineId: ID.courses, amount: 2000 }),
      row({ date: d("2027-01-06"), lineId: ID.courses, amount: 3000 }),
    ];
    const first = exampleInput(m("2027-01"), startOn("2026-12-15"), {
      transactions: rows,
    });
    expect(short(first, ID.courses, d("2027-01-10"))).toEqual([
      ["2026-12", 2000, true],
      ["2027-01", 3000, true],
    ]);
  });

  it("counts refunds, what a pot doesn't pay, and a change after the close", () => {
    const tx = input.transactions.find(
      (t) => t.id === X.transactions.carburant,
    );
    if (!tx) throw new Error("world");
    const rows = [
      { ...tx, id: "a" as Id, type: "refund" as const, amount: 6000 },
      // Novembre was closed on 5 December.
      {
        ...tx,
        id: "b" as Id,
        amount: 300,
        date: d("2026-11-30"),
        createdAt: "2026-12-06T10:00:00.000Z",
      },
      { ...tx, id: "c" as Id, deletedAt: "2026-12-09T10:00:00.000Z" },
    ];
    const changed = {
      ...input,
      transactions: [...input.transactions, ...rows],
    };
    const [nov, dec] = short(changed, L.carburant).slice(-2);
    expect(nov).toEqual(["2026-11", 7500, false]);
    expect(dec).toEqual(["2026-12", -1000, true]);
  });

  it("a line on an account with its own month reads that month", () => {
    // The card's month starts on the 2nd: on 3 January it is janvier already.
    const world = ownMonthWorld(2);
    const own = buildMonthInput(
      {
        ...world,
        transactions: [
          ...world.transactions,
          ownMonthExpense({ date: d("2027-01-02"), amount: 1500 }),
        ],
      },
      DEC,
    );
    const months = short(own, L.courses, d("2027-01-03"));
    expect(months.at(-1)).toEqual(["2027-01", 1500, true]);
    expect(months.at(-2)).toEqual(["2026-12", 6430, false]);
  });

  it("says what the year grid says, on a year of operations", () => {
    const world = syntheticYear(7);
    const year = buildMonthInput(world, m("2027-06"));
    const today = d("2027-07-04");
    const cells = new Map(
      [2026, 2027]
        .flatMap((y) => yearGrid(year, y, today))
        .filter((r) => r.kind === "line")
        .flatMap((r) =>
          r.cells.map((c) => [`${r.lineId}:${c.month}`, c.actual] as const),
        ),
    );
    const lines = year.lines.filter((l) => l.kind === "spending");
    expect(lines.length).toBeGreaterThan(4);
    for (const line of lines) {
      const months = lineHistory(year, line.id, today);
      expect(months).toHaveLength(6);
      for (const { month, spent } of months) {
        expect(spent).toBe(cells.get(`${line.id}:${month}`));
      }
    }
  });

  it("no such line: nothing", () => {
    expect(lineHistory(input, "x" as Id, TODAY)).toEqual([]);
  });
});

describe("usualSpending", () => {
  const months = (...spent: [number, boolean][]) =>
    spent.map(([amount, partial], i) => ({
      month: m(`2026-0${i + 1}`),
      spent: amount,
      partial,
    }));

  it("the mean of the complete months, from three on", () => {
    const { h } = { h: [7500, 9200, 7000, 6800, 7200] };
    expect(
      usualSpending(
        months(...h.map((x): [number, boolean] => [x, false]), [5000, true]),
      ),
    ).toBe(7540);
    expect(
      usualSpending(months([100, false], [200, false], [300, false])),
    ).toBe(200);
  });

  it("none with two, the partial ones not counted", () => {
    expect(usualSpending(months([100, false], [200, false]))).toBeNull();
    expect(
      usualSpending(
        months([900, true], [100, false], [200, false], [50, true]),
      ),
    ).toBeNull();
    expect(
      usualSpending(
        months([900, true], [100, false], [200, false], [300, false]),
      ),
    ).toBe(200);
  });
});
