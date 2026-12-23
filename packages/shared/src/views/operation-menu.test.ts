import { describe, expect, it } from "vitest";
import { DEC, Ledger } from "../commands/ledger.testkit";
import type { Id } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { exampleIds as X } from "../fixtures/example-world";
import { fixtureRecord } from "../fixtures/state-from-world";
import {
  type OperationMenuItem,
  operationLineEdit,
  operationLines,
  operationMenu,
  operationTitle,
} from "./operation-menu";

const ARCHIVED = "2026-12-09T10:00:00.000Z";
const { accounts, lines, pots, transactions } = X;

const menuOf = (ledger: Ledger, id: Id, hide?: Id) =>
  operationMenu(ledger.state, id, { hide });
const labels = (ledger: Ledger, id: Id, hide?: Id) =>
  menuOf(ledger, id, hide)?.items.map((i) => i.label);
const kinds = (ledger: Ledger, id: Id) =>
  menuOf(ledger, id)?.items.map((i) => i.kind);
const read = (ledger: Ledger, id: Id): Transaction => {
  const tx = ledger.tx(id);
  if (!tx) throw new Error("missing operation");
  return tx;
};
const save = (
  ledger: Ledger,
  body: Partial<Transaction> & Pick<Transaction, "type" | "accountId">,
) =>
  ledger.ok({
    type: "transaction.upsert",
    id: ledger.newId(),
    body: { amount: 1000, date: ledger.today, ...body } as never,
  }).transaction;

describe("an operation's menu, one list for both apps", () => {
  it("offers a purchase's actions in one order, what it opens, then Supprimer", () => {
    const ledger = new Ledger();
    expect(labels(ledger, transactions.sortiesResto)).toEqual([
      "Refaire aujourd’hui",
      "Rembourser",
      "Changer de ligne",
      "Séparer une partie",
      "Voir Sorties",
      "Voir Compte courant",
      "Supprimer",
    ]);
  });

  it("leaves out the place already on the screen", () => {
    const ledger = new Ledger();
    const all = labels(ledger, transactions.sortiesResto, lines.sorties);
    expect(all).not.toContain("Voir Sorties");
    expect(all).toContain("Voir Compte courant");
  });

  it("says the month of the line it opens: the one the operation counts for", () => {
    const ledger = new Ledger();
    const see = menuOf(ledger, transactions.sortiesResto)?.items.find(
      (i): i is Extract<OperationMenuItem, { target: unknown }> =>
        i.kind === "see",
    );
    expect(see?.target).toEqual({
      kind: "line",
      id: lines.sorties,
      month: DEC,
    });
  });

  it("has no line to see for a purchase outside the plan, which can still be split and filed", () => {
    const ledger = new Ledger();
    expect(kinds(ledger, transactions.pharmacie)).toEqual([
      "repeat",
      "refund",
      "changeLine",
      "split",
      "see",
      "delete",
    ]);
  });

  it("neither repeats nor splits a bill, as the command refuses it", () => {
    const ledger = new Ledger();
    const bill = save(ledger, {
      type: "expense",
      accountId: accounts.compteCourant,
      lineId: lines.loyer,
    });
    expect(kinds(ledger, bill.id)).toEqual([
      "refund",
      "changeLine",
      "see",
      "see",
      "delete",
    ]);
  });

  it("opens both ends of a transfer, a pot in place of its account", () => {
    const ledger = new Ledger();
    const into = save(ledger, {
      type: "transfer",
      accountId: accounts.compteCourant,
      toAccountId: accounts.livretA,
      toPotId: pots.voyage,
    });
    const items = menuOf(ledger, into.id)?.items;
    expect(items?.map((i) => i.kind)).toEqual(["see", "see", "delete"]);
    expect(items?.flatMap((i) => (i.kind === "see" ? [i.target] : []))).toEqual(
      [
        { kind: "account", id: accounts.compteCourant },
        { kind: "pot", id: pots.voyage },
      ],
    );
  });

  it("doesn't repeat, or lead to, what is archived", () => {
    const ledger = new Ledger();
    const account = ledger.state.get("account", accounts.compteCourant);
    if (!account) throw new Error("missing account");
    ledger.put(fixtureRecord("account", { ...account, archivedAt: ARCHIVED }));
    const kept = kinds(ledger, transactions.sortiesResto);
    expect(kept).not.toContain("repeat");
    expect(labels(ledger, transactions.sortiesResto)).not.toContain(
      "Voir Compte courant",
    );
    const line = ledger.state.get("line", lines.sorties);
    if (!line) throw new Error("missing line");
    expect(labels(ledger, transactions.sortiesResto)).toContain("Voir Sorties");
    ledger.put(fixtureRecord("line", { ...line, archivedAt: ARCHIVED }));
    expect(labels(ledger, transactions.sortiesResto)).not.toContain(
      "Voir Sorties",
    );
  });

  it("leads from an adjustment to the correction: an account's, a loan's reste, none once archived", () => {
    const ledger = new Ledger();
    const adjust = (accountId: Id) => {
      const row = read(ledger, transactions.pharmacie);
      const id = ledger.newId();
      const data = ledger.state.record("transaction", row.id)?.data;
      if (!data) throw new Error("missing record");
      ledger.put(
        fixtureRecord("transaction", {
          ...data,
          id,
          type: "adjustment",
          accountId,
          lineId: null,
          name: null,
          emoji: null,
        }),
      );
      return id;
    };
    const current = adjust(accounts.compteCourant);
    expect(menuOf(ledger, current)?.items).toEqual([
      {
        kind: "correct",
        label: "Corriger le solde",
        target: { kind: "account", id: accounts.compteCourant },
      },
      { kind: "delete", label: "Supprimer" },
    ]);
    const loan = ledger.state.all("account").find((a) => a.kind === "loan");
    if (!loan) throw new Error("missing loan");
    expect(menuOf(ledger, adjust(loan.id))?.items[0]).toEqual({
      kind: "correct",
      label: "Corriger le reste",
      target: { kind: "loan", id: loan.id },
    });
    ledger.put(fixtureRecord("account", { ...loan, archivedAt: ARCHIVED }));
    expect(labels(ledger, adjust(loan.id))).toEqual(["Supprimer"]);
  });

  it("is null for an operation deleted or gone", () => {
    const ledger = new Ledger();
    ledger.ok({ type: "transaction.delete", id: transactions.pharmacie });
    expect(menuOf(ledger, transactions.pharmacie)).toBeNull();
    expect(menuOf(ledger, ledger.newId())).toBeNull();
  });

  it("offers only what the command accepts", () => {
    const ledger = new Ledger();
    for (const tx of ledger.state.all("transaction")) {
      const menu = menuOf(ledger, tx.id as Id);
      if (!menu) continue;
      for (const { kind } of menu.items) {
        const fresh = new Ledger();
        const transaction = read(fresh, tx.id as Id);
        if (kind === "repeat")
          fresh.ok({
            type: "transaction.activity",
            transaction,
            action: { kind: "repeat" },
          });
        if (kind === "split")
          fresh.ok({
            type: "transaction.activity",
            transaction,
            action: {
              kind: "split",
              amount: 1,
              lineId: transaction.lineId ? null : lines.courses,
            },
          });
        if (kind === "changeLine" && transaction.lineId)
          fresh.ok({
            type: "transaction.activity",
            transaction,
            action: operationLineEdit(fresh.state, transaction, null),
          });
      }
    }
  });
});

it("offers an operation the live lines of its kind, never its own", () => {
  const ledger = new Ledger();
  const resto = read(ledger, transactions.sortiesResto);
  const names = (tx: Transaction) =>
    operationLines(ledger.state, tx).map((l) => l.kind);
  expect(operationLines(ledger.state, resto).map((l) => l.id)).not.toContain(
    lines.sorties,
  );
  expect(new Set(names(resto))).toEqual(new Set(["spending", "bill"]));
  expect(new Set(names({ ...resto, type: "refund" }))).toEqual(
    new Set(["spending"]),
  );
  expect(new Set(names({ ...resto, type: "income" }))).toEqual(
    new Set(["income"]),
  );
  expect(names({ ...resto, type: "transfer" })).toEqual([]);
});

describe("changing an operation's line from its row", () => {
  it("moves it and keeps the rest, and undoes", () => {
    const ledger = new Ledger();
    const tx = read(ledger, transactions.pharmacie);
    const { transaction, undo } = ledger.ok({
      type: "transaction.activity",
      transaction: tx,
      action: operationLineEdit(ledger.state, tx, lines.courses),
    });
    expect(transaction).toMatchObject({
      lineId: lines.courses,
      amount: tx.amount,
      name: tx.name,
      description: tx.description,
      accountId: tx.accountId,
    });
    ledger.ok({ type: "transaction.activity", transaction, action: undo });
    expect(read(ledger, tx.id).lineId).toBe(tx.lineId);
  });
});

it("titles an operation as its row does", () => {
  const tx = {
    type: "expense",
    name: null,
    emoji: null,
    description: null,
  } as Transaction;
  expect(operationTitle({ ...tx, name: "Ciné" }, "Sorties")).toBe("Ciné");
  expect(operationTitle({ ...tx, description: "Pain" }, "Courses")).toBe(
    "Pain",
  );
  expect(operationTitle(tx, "Courses")).toBe("Courses");
  expect(operationTitle(tx, null)).toBe("Dépense hors plan");
});
