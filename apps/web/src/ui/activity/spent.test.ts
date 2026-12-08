import type { Transaction } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { spentByGroup } from "./spent";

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
