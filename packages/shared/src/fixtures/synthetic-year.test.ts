import { describe, expect, it } from "vitest";
import { budgetMonthOf } from "../engine/calendar";
import {
  exampleNovembreTransactions,
  exampleWorld as W,
} from "./example-world";
import { stateFromWorld } from "./state-from-world";
import { SYNTHETIC_YEAR, syntheticYear } from "./synthetic-year";

const synthetic = (w: typeof W) =>
  w.transactions.filter((t) => t.id.startsWith("0195"));

describe("syntheticYear", () => {
  const year = syntheticYear(1);
  const rows = synthetic(year);

  it("is the seed plus 2 000 transactions", () => {
    expect(year.transactions).toHaveLength(
      W.transactions.length + exampleNovembreTransactions.length + 2000,
    );
    expect(rows).toHaveLength(SYNTHETIC_YEAR.transactions);
    const { transactions: _t, today: _d, ...rest } = year;
    const { transactions: _wt, today: _wd, ...world } = W;
    expect(rest).toEqual(world);
    expect(year.today).toBe("2027-07-04");
  });

  it("keeps its row counts stable", () => {
    const count = (pick: (t: (typeof rows)[number]) => string) => {
      const counts: Record<string, number> = {};
      for (const t of rows) counts[pick(t)] = (counts[pick(t)] ?? 0) + 1;
      return counts;
    };
    expect(count((t) => t.source)).toEqual({
      automatic: 54,
      due: 61,
      manual: 1885,
    });
    expect(count((t) => t.type)).toEqual({
      expense: 1898,
      income: 20,
      refund: 52,
      transfer: 30,
    });
    expect(count((t) => budgetMonthOf(t.date, year.rules))).toEqual({
      "2026-07": 182,
      "2026-08": 183,
      "2026-09": 183,
      "2026-10": 183,
      "2026-12": 176,
      "2027-01": 182,
      "2027-02": 182,
      "2027-03": 183,
      "2027-04": 182,
      "2027-05": 182,
      "2027-06": 182,
    });
  });

  it("is the same for the same seed, and another year for another", () => {
    expect(syntheticYear(1)).toEqual(year);
    const other = synthetic(syntheticYear(2));
    expect(other).toHaveLength(rows.length);
    expect(other.map((t) => t.id)).not.toEqual(rows.map((t) => t.id));
    expect(other.map((t) => t.amount)).not.toEqual(rows.map((t) => t.amount));
  });

  it("spreads over juillet → juin, novembre untouched, nothing after today", () => {
    const months = new Set(rows.map((t) => budgetMonthOf(t.date, year.rules)));
    expect([...months].sort()).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-12",
      "2027-01",
      "2027-02",
      "2027-03",
      "2027-04",
      "2027-05",
      "2027-06",
    ]);
    expect(rows.every((t) => t.date <= year.today)).toBe(true);
    expect(year.closes.map((c) => c.month)).toEqual([
      "2026-07",
      "2026-08",
      "2026-09",
      "2026-10",
      "2026-11",
    ]);
  });

  it("amounts are integer cents above 0, ids unique", () => {
    expect(rows.every((t) => Number.isInteger(t.amount) && t.amount > 0)).toBe(
      true,
    );
    expect(new Set(year.transactions.map((t) => t.id)).size).toBe(
      year.transactions.length,
    );
  });

  it("loads into a local state", () => {
    const state = stateFromWorld(year);
    expect(state.all("transaction").length).toBe(
      year.transactions.filter((t) => t.lineId !== year.baselineExcludes[0])
        .length,
    );
  });
});
