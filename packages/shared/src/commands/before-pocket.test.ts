// Setup step 6, before-Pocket entries (Task L2): the service's tests
// (`before-pocket.test.ts`) against the state in memory. The concurrency
// case is gone (one command at a time); running the step twice is its
// counterpart.
import { beforeEach, describe, expect, it } from "vitest";
import { CONFLICT_MESSAGES } from "../api/errors";
import type { Id, IsoDate } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import { recordsFromWorld } from "../fixtures/state-from-world";
import { DEC, Ledger, NOT_FOUND } from "./ledger.testkit";

const A = X.accounts;
const L = X.lines;
const today = "2026-12-10" as IsoDate;

let ledger: Ledger;
beforeEach(() => {
  // A fresh setup: the plan and accounts, nothing logged yet.
  ledger = new Ledger(
    recordsFromWorld(W).filter(
      (r) =>
        r.kind !== "transaction" &&
        r.kind !== "pendingTransfer" &&
        r.kind !== "tag",
    ),
  );
});

/** The example's step 6 (setup.md § Step 6). */
const step6 = {
  lines: [
    { lineId: L.salaire, amount: 240_000 },
    { lineId: L.titresRestaurant, amount: 18_000 },
    { lineId: L.loyer, amount: 78_000 },
    { lineId: L.voyage, amount: 20_000 },
    { lineId: L.epargneGenerale, amount: 10_000 },
    { lineId: L.electricite, amount: 6_800 },
  ],
  spent: [{ lineId: null, amount: 27_670 }],
};
const set = (body: {
  lines: { lineId: Id; amount: number }[];
  spent: { lineId: Id | null; amount: number }[];
}) => ledger.ok({ type: "beforePocket.set", body });
const beforePocketRows = () =>
  ledger.transactions().filter((t) => t.beforePocket);
/** Loyer's automatic entries the engine reads, as [amount, deletedAt]. */
const automaticLoyer = () =>
  ledger
    .transactions()
    .filter((t) => t.lineId === L.loyer && t.source === "automatic")
    .map((t) => [t.amount, t.deletedAt]);

describe("beforePocket.set", () => {
  it("creates the example's entries: before-Pocket, today, this month, on the default account", () => {
    const { transactions } = set(step6);
    expect(transactions.map((tx) => [tx.type, tx.lineId, tx.amount])).toEqual([
      ["income", L.salaire, 240_000],
      ["income", L.titresRestaurant, 18_000],
      ["expense", L.loyer, 78_000],
      ["expense", L.voyage, 20_000],
      ["expense", L.epargneGenerale, 10_000],
      ["expense", L.electricite, 6_800],
      ["expense", null, 27_670],
    ]);
    for (const tx of transactions) {
      expect(tx).toMatchObject({
        beforePocket: true,
        source: "manual",
        date: today,
        countsFor: DEC,
        accountId: A.compteCourant,
        occurrenceMonth: null,
        deletedAt: null,
        tags: [],
      });
    }
    expect(beforePocketRows()).toHaveLength(7);
  });

  it("spent per line becomes expenses on those lines", () => {
    const { transactions } = set({
      lines: [],
      spent: [
        { lineId: L.courses, amount: 15_000 },
        { lineId: L.sorties, amount: 12_670 },
      ],
    });
    expect(transactions.map((tx) => [tx.type, tx.lineId])).toEqual([
      ["expense", L.courses],
      ["expense", L.sorties],
    ]);
  });

  it("a second run replaces the month's entries and nothing else; the replaced ones are gone", () => {
    const logged = ledger.newId();
    ledger.ok({
      type: "transaction.upsert",
      id: logged,
      body: {
        type: "expense",
        amount: 1290,
        date: today,
        accountId: A.compteCourant,
      },
    });
    const first = set(step6);
    const second = set({
      lines: [{ lineId: L.salaire, amount: 239_000 }],
      spent: [],
    });
    expect(second.transactions).toHaveLength(1);
    expect(beforePocketRows().map((r) => [r.countsFor, r.amount])).toEqual([
      [DEC, 239_000],
    ]);
    expect(ledger.tx(logged)).not.toBeNull();
    // Gone, as the legacy hard delete: purged (a tombstone with no row), so
    // the engine no longer reads them, not even as deleted rows.
    const read = new Set(ledger.transactions().map((t) => t.id));
    for (const tx of first.transactions) {
      expect(read.has(tx.id)).toBe(false);
      const record = ledger.state.record("transaction", tx.id);
      expect(record?.deletedAt).not.toBeNull();
      expect(record?.data).toBeNull();
    }
  });

  it("a line unchecked on the second run is no longer handled: its automatic entry is logged", () => {
    // Loyer (automatic, due the 5th) checked, then unchecked.
    set(step6);
    set({ ...step6, lines: step6.lines.filter((l) => l.lineId !== L.loyer) });
    // The replaced row is purged: no row left on Loyer.
    const loyerRows = ledger.state
      .records("transaction")
      .filter((r) => r.data?.lineId === L.loyer);
    expect(loyerRows).toHaveLength(0);
    ledger.ok({ type: "automatic.materialize" });
    expect(automaticLoyer()).toEqual([[78_000, null]]);
  });

  it("a before-Pocket entry deleted by hand stays a soft delete: its line stays handled, no automatic entry (legacy)", () => {
    set({ lines: [{ lineId: L.loyer, amount: 78_000 }], spent: [] });
    const loyer = beforePocketRows()[0];
    if (!loyer) throw new Error("no loyer");
    ledger.ok({ type: "transaction.delete", id: loyer.id });
    expect(
      ledger.transactions().find((t) => t.id === loyer.id)?.deletedAt,
    ).not.toBeNull();
    ledger.ok({ type: "automatic.materialize" });
    expect(automaticLoyer()).toEqual([]);
  });

  it("a before-Pocket entry deleted, then the step run again without it: replaced too, its line not handled", () => {
    const { transactions } = set(step6);
    const loyer = transactions.find((t) => t.lineId === L.loyer);
    if (!loyer) throw new Error("no loyer");
    ledger.ok({ type: "transaction.delete", id: loyer.id });
    set({ ...step6, lines: step6.lines.filter((l) => l.lineId !== L.loyer) });
    expect(ledger.transactions().some((t) => t.id === loyer.id)).toBe(false);
    ledger.ok({ type: "automatic.materialize" });
    expect(automaticLoyer()).toEqual([[78_000, null]]);
  });

  it("a deleted before-Pocket entry can still be restored (Annuler)", () => {
    const { transactions } = set(step6);
    const loyer = transactions.find((t) => t.lineId === L.loyer);
    if (!loyer) throw new Error("no loyer");
    ledger.ok({ type: "transaction.delete", id: loyer.id });
    ledger.ok({ type: "transaction.restore", id: loyer.id });
    expect(ledger.tx(loyer.id)?.deletedAt).toBeNull();
    ledger.ok({ type: "automatic.materialize" });
    expect(automaticLoyer()).toEqual([]);
  });

  it("an entry in another month stays", () => {
    ledger.today = "2026-11-20" as IsoDate;
    set({ lines: [], spent: [{ lineId: null, amount: 5000 }] });
    ledger.today = today;
    set(step6);
    expect(
      beforePocketRows()
        .map((r) => [r.countsFor, r.amount])
        .filter(([m]) => m === "2026-11"),
    ).toEqual([["2026-11", 5000]]);
  });

  it("run twice with the same body: one set of entries", () => {
    set(step6);
    set(step6);
    expect(beforePocketRows()).toHaveLength(7);
  });

  it("nothing checked clears the month's entries", () => {
    set(step6);
    expect(set({ lines: [], spent: [] }).transactions).toEqual([]);
    expect(beforePocketRows()).toEqual([]);
  });

  it("not_found for an unknown line or without a default account, nothing written", () => {
    expect(
      ledger.refused({
        type: "beforePocket.set",
        body: { lines: [{ lineId: ledger.newId(), amount: 100 }], spent: [] },
      }),
    ).toEqual({ error: "not_found", message: NOT_FOUND });
    ledger.edit("settings", X.settings, { defaultAccountId: null });
    expect(
      ledger.refused({ type: "beforePocket.set", body: step6 }).error,
    ).toBe("not_found");
    expect(beforePocketRows()).toEqual([]);
  });

  it("before setup's start day: setupNotStarted", () => {
    for (const rule of ledger.state.all("monthStartRule")) {
      ledger.drop("monthStartRule", rule.id);
    }
    expect(ledger.refused({ type: "beforePocket.set", body: step6 })).toEqual({
      error: "conflict",
      message: CONFLICT_MESSAGES.setupNotStarted,
    });
  });
});
