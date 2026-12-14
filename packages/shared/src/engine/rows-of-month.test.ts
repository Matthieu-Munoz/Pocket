// The engine's rows-by-month index (Phase 7, F1): the same rows as the scan
// it replaced, for any month, and a new history is read anew.
import { describe, expect, it } from "vitest";
import type { MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { exampleWorld as W } from "../fixtures/example-world";
import { buildMonthInput } from "../fixtures/month-input";
import { budgetMonthOf } from "./calendar";
import { rowsOfMonth } from "./month";

const DEC = "2026-12" as MonthKey;
const input = buildMonthInput(W, DEC);
const scan = (rows: Transaction[], month: MonthKey) =>
  rows.filter(
    (tx) => (tx.countsFor ?? budgetMonthOf(tx.date, input.rules)) === month,
  );

describe("rowsOfMonth", () => {
  it("gives each month the rows a full scan gives, deleted and countsFor ones included", () => {
    for (const month of ["2026-10", "2026-11", DEC, "2027-01"] as MonthKey[]) {
      expect(rowsOfMonth({ ...input, month })).toEqual(
        scan(input.transactions, month),
      );
    }
    expect(rowsOfMonth(input).length).toBeGreaterThan(0);
  });

  it("a new rows array (a write) is indexed again; a new rules array too", () => {
    const first = rowsOfMonth(input).length;
    const row = {
      ...input.transactions[0],
      id: "01939a00-0000-7000-8000-ffffffffff01",
      countsFor: DEC,
    } as Transaction;
    const more = { ...input, transactions: [...input.transactions, row] };
    expect(rowsOfMonth(more).length).toBe(first + 1);
    expect(rowsOfMonth(input).length).toBe(first);
    const firstDay = {
      ...input,
      rules: [{ fromMonth: "2026-07" as MonthKey, startDay: 1 }],
    };
    expect(rowsOfMonth(firstDay)).toEqual(
      input.transactions.filter(
        (tx) => (tx.countsFor ?? tx.date.slice(0, 7)) === DEC,
      ),
    );
  });
});
