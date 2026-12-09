import type { Transaction } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { countedRows, spentByGroup } from "./spent";

const G = exampleIds.groups;
const december = exampleWorld.transactions.filter(
  (tx) =>
    tx.date >= "2026-12-05" &&
    !(tx.lineId && exampleWorld.baselineExcludes.includes(tx.lineId)),
);

describe("spentByGroup (patterns § List-detail: the month's summary)", () => {
  const result = spentByGroup(december, exampleWorld);

  it("totals what left, as day totals do, by group in plan order, hors plan last", () => {
    expect(result.total).toBe(129070);
    expect(result.groups.map((g) => [g.group?.id ?? null, g.amount])).toEqual([
      [G.logement, 78000],
      [G.courses, 6430],
      [G.transport, 5000],
      [G.sorties, 8000],
      [G.animaux, 1290],
      [G.cadeaux, 4500],
      [G.prets, 21600],
      [null, 4250],
    ]);
  });

  it("leaves out income, transfers, pot-paid and deleted rows", () => {
    const train = exampleWorld.transactions.find(
      (t) => t.id === exampleIds.transactions.billetsDeTrain,
    ) as Transaction;
    const deleted = { ...december[0], deletedAt: "2026-12-10T00:00:00.000Z" };
    expect(spentByGroup([train, deleted as Transaction], exampleWorld)).toEqual(
      {
        total: 0,
        groups: [],
      },
    );
  });
});

describe("countedRows (Phase 4: a pot-paid expense counts amount − covered)", () => {
  const train = exampleWorld.transactions.find(
    (t) => t.id === exampleIds.transactions.billetsDeTrain,
  ) as Transaction;
  const pending = exampleWorld.pendingTransfers;

  it("a fully covered expense stays out", () => {
    expect(
      spentByGroup(countedRows([train], pending), exampleWorld).total,
    ).toBe(0);
  });

  it("an expense its repay covers in part counts the rest, hors plan", () => {
    const edited = { ...train, amount: 25000 };
    const counted = countedRows([edited], pending);
    expect(counted[0]).toMatchObject({ amount: 7000, paidFromPotId: null });
    expect(spentByGroup(counted, exampleWorld)).toEqual({
      total: 7000,
      groups: [{ group: null, amount: 7000 }],
    });
  });

  it("no live repay: the whole expense counts", () => {
    const deleted = pending.map((p) => ({
      ...p,
      deletedAt: "2026-12-10T10:00:00.000Z",
    }));
    expect(
      spentByGroup(countedRows([train], deleted), exampleWorld).total,
    ).toBe(18000);
  });
});
