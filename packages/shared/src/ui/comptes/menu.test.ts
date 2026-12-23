import { describe, expect, it } from "vitest";
import { ACCOUNT_IN_USE } from "../../commands/removals";
import {
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import { comptesPage } from "../../views/comptes";
import { TestStore } from "../../views/testing";
import { balanceText, type ComptesSubject, comptesMenu } from "./menu";

const {
  compteCourant: main,
  livretA: bank,
  especes: cash,
  carteTitresRestaurant: card,
  pretAuto: car,
} = X.accounts;
const { voyage } = X.pots;

function open(store: TestStore, subject: ComptesSubject) {
  const { kind, id } = subject;
  const page = comptesPage(
    store.state,
    W.today,
    kind === "account" || kind === "pot" ? { kind, id } : undefined,
  );
  return comptesMenu(store.state, page, subject);
}
const labels = (store: TestStore, subject: ComptesSubject) =>
  open(store, subject)?.map((g) => g.map((i) => i.label));
const find = (store: TestStore, subject: ComptesSubject, kind: string) =>
  open(store, subject)
    ?.flat()
    .find((i) => i.action.kind === kind);

describe("comptesMenu", () => {
  it("gives the main account everything it can do, and no place to change", () => {
    const store = new TestStore(W, W.today);
    expect(labels(store, { kind: "account", id: main })).toEqual([
      [
        "Corriger le solde",
        "Virement",
        "Mettre de l’argent",
        "Reprendre de l’argent",
      ],
      ["Ajouter une dépense", "Ajouter un revenu"],
      ["Copier le solde", "Modifier", "Archiver", "Supprimer"],
    ]);
    expect(find(store, { kind: "account", id: main }, "delete")).toMatchObject({
      danger: true,
      blocked: ACCOUNT_IN_USE,
    });
    expect(
      find(store, { kind: "account", id: main }, "copyBalance")?.action,
    ).toEqual({ kind: "copyBalance", text: "1482,35" });
  });

  it("starts a savings account's transfer towards it when all its money is in pots", () => {
    const store = new TestStore(W, W.today);
    expect(
      find(store, { kind: "account", id: bank }, "transfer")?.action,
    ).toMatchObject({ draft: { accountId: bank, toAccountId: main } });
    // Every loose euro put in a pot.
    store.ok({
      type: "transaction.upsert",
      id: store.ctx.newId(),
      body: {
        type: "transfer",
        accountId: bank,
        toAccountId: bank,
        potId: null,
        toPotId: voyage,
        amount: 20332,
        date: W.today,
      },
    });
    const subject = { kind: "account", id: bank } as const;
    expect(find(store, subject, "takeOut")).toBeUndefined();
    for (const kind of ["transfer", "putIn"])
      expect(find(store, subject, kind)?.action).toMatchObject({
        draft: { accountId: main, toAccountId: bank, toPotId: null },
      });
    expect(labels(store, subject)?.[0]).toContain("Créer une poche");
  });

  it("fills a pot's two transfers the right way round, and leaves the plain one out of it", () => {
    const store = new TestStore(W, W.today);
    const pot = { kind: "pot", id: voyage } as const;
    expect(labels(store, pot)).toEqual([
      [
        "Virement",
        "Mettre de l’argent",
        "Reprendre de l’argent",
        "Payer avec cette poche",
        "Voir le virement à faire",
      ],
      ["Modifier la ligne", "Les mois à venir"],
      ["Copier le solde", "Modifier", "Descendre", "Archiver", "Supprimer"],
    ]);
    expect(find(store, pot, "putIn")?.action).toMatchObject({
      draft: { accountId: main, toAccountId: bank, toPotId: voyage },
    });
    for (const kind of ["takeOut", "transfer"])
      expect(find(store, pot, kind)?.action).toMatchObject({
        draft: { accountId: bank, potId: voyage, toAccountId: main },
      });
    expect(find(store, pot, "pending")?.action).toEqual({
      kind: "pending",
      id: X.pendingTransfers.voyageBilletsDeTrain,
    });
    expect(find(store, pot, "delete")?.blocked).toBe("Vide la poche d’abord.");
  });

  it("moves an account among its own section's rows, writing only what changes", () => {
    const store = new TestStore(W, W.today);
    const down = find(store, { kind: "account", id: card }, "move");
    expect(down?.label).toBe("Descendre");
    if (down?.action.kind !== "move") throw Error("no move");
    expect(down.action.writes.map((w) => w.id).sort()).toEqual(
      [card, cash].sort(),
    );
    for (const w of down.action.writes)
      if (w.type === "account.patch") store.ok({ ...w, type: w.type });
    const { others } = comptesPage(store.state, W.today).view.everyday;
    expect(others.map((a) => a.id)).toEqual([cash, card]);
    expect(find(store, { kind: "account", id: card }, "move")?.label).toBe(
      "Monter",
    );
  });

  it("offers a meal voucher card no transfer", () => {
    const store = new TestStore(W, W.today);
    expect(labels(store, { kind: "account", id: card })?.[0]).toEqual([
      "Corriger le solde",
    ]);
  });

  it("lists a loan's actions once, with the payment to add when it has none", () => {
    const store = new TestStore(W, W.today);
    const loan = { kind: "loan", id: car } as const;
    expect(labels(store, loan)).toEqual([
      ["Corriger le reste", "Paiements"],
      [
        "Les mois à venir",
        "Modifier la mensualité",
        "Modifier",
        "Descendre",
        "Supprimer",
      ],
    ]);
    const id = store.ctx.newId();
    store.ok({
      type: "account.create",
      body: {
        id,
        name: "Prêt travaux",
        kind: "loan",
        startingBalance: 100000,
        startingDate: W.today,
      },
    });
    expect(labels(store, { kind: "loan", id })).toEqual([
      ["Corriger le reste"],
      [
        "Les mois à venir",
        "Ajouter la mensualité",
        "Modifier",
        "Monter",
        "Supprimer",
      ],
    ]);
  });

  it("gives a split purchase its line and its payments", () => {
    const store = new TestStore({ ...W, baselineExcludes: [] }, W.today);
    expect(
      labels(store, { kind: "instalment", id: X.lines.ordinateur }),
    ).toEqual([["Voir la ligne", "Paiements"]]);
  });

  it("has nothing for what is gone", () => {
    const store = new TestStore(W, W.today);
    const id = store.ctx.newId();
    for (const kind of ["account", "pot", "loan", "instalment"] as const)
      expect(open(store, { kind, id })).toBeNull();
  });
});

it("copies a balance as a person types it", () => {
  expect(balanceText(148235)).toBe("1482,35");
  expect(balanceText(-5)).toBe("-0,05");
  expect(balanceText(4000)).toBe("40,00");
});
