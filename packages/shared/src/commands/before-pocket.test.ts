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
    // Gone, not deleted: the engine no longer reads them.
    for (const tx of first.transactions) {
      expect(ledger.tx(tx.id)).toBeNull();
      expect(
        ledger.state.record("transaction", tx.id)?.deletedAt,
      ).not.toBeNull();
    }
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
