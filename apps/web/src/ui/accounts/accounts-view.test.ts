import type { Cents, Id } from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { describe, expect, it } from "vitest";
import { type AccountsData, pendingNames, unassignedOf } from "./accounts-view";
import { seedAccountsData } from "./seed-data.testing";

const data = seedAccountsData();
describe("pendingNames", () => {
  it("names the pot, the other side and the expense", () => {
    const [p] = data.pending;
    if (!p) throw new Error("no pending transfer");
    expect(pendingNames(p, data)).toEqual({
      pot: "Voyage",
      account: "Compte courant",
      expense: "Billets de train",
      forExpense: "Billets de train",
    });
  });

  it("the why's name (round 2, item 9): the name, else the description, else the line, else none", () => {
    const [p] = data.pending;
    if (!p?.sourceTransactionId) throw new Error("no pending transfer");
    const id = p.sourceTransactionId;
    const source = data.expenses[id];
    if (!source) throw new Error("Missing transfer expense");
    const named = (
      expense: Pick<
        AccountsData["expenses"][Id],
        "description" | "lineId" | "name"
      >,
    ) =>
      pendingNames(p, {
        ...data,
        expenses: { [id]: { ...source, ...expense } },
      }).forExpense;
    const L = X.lines;
    expect(
      named({ description: "Resto", lineId: L.sorties, name: "Pharmacie" }),
    ).toBe("Pharmacie");
    expect(named({ description: "Resto", lineId: L.sorties, name: null })).toBe(
      "Resto",
    );
    expect(named({ description: null, lineId: L.sorties, name: null })).toBe(
      "Sorties",
    );
    expect(named({ description: null, lineId: null, name: null })).toBeNull();
    expect(pendingNames(p, { ...data, expenses: {} }).forExpense).toBeNull();
  });

  it("an expense with no description: its line, else its own name, else Hors plan", () => {
    const [p] = data.pending;
    if (!p?.sourceTransactionId) throw new Error("no pending transfer");
    const id = p.sourceTransactionId;
    const source = data.expenses[id];
    if (!source) throw new Error("Missing transfer expense");
    const named = (
      expense: Pick<
        AccountsData["expenses"][Id],
        "description" | "lineId" | "name"
      >,
    ) =>
      pendingNames(p, {
        ...data,
        expenses: { [id]: { ...source, ...expense } },
      }).expense;
    const L = X.lines;
    expect(
      named({ description: null, lineId: L.sorties, name: "Pharmacie" }),
    ).toBe("Sorties");
    expect(named({ description: null, lineId: null, name: "Pharmacie" })).toBe(
      "Pharmacie",
    );
    expect(named({ description: null, lineId: null, name: null })).toBe(
      "Hors plan",
    );
  });
});

describe("unassignedOf: pots holding more than the account", () => {
  it("is the sentence, no amount", () => {
    const u = unassignedOf({ balance: 100000 as Cents }, [
      { balance: 60000 as Cents },
      { balance: 42000 as Cents },
    ]);
    expect(u?.excess?.replace(/[  ]/g, " ")).toBe(
      "Les poches dépassent le solde de 20 €.",
    );
    expect(u?.spoken).toBe("Les poches dépassent le solde de 20 euros.");
  });

  it("money outside the pots stays Sans poche with its figure", () => {
    const u = unassignedOf({ balance: 100000 as Cents }, [
      { balance: 60000 as Cents },
    ]);
    expect(u?.excess).toBeNull();
    expect(u?.amount).toBe(40000);
  });
});
