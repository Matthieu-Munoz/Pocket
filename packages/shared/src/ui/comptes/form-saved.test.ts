import { expect, it } from "vitest";
import type { Id } from "../../domain/primitives";
import {
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import { TestStore } from "../../views/testing";
import { COMPTES_COPY } from "./copy";
import { formSaved } from "./form-saved";

const { compteCourant: main, livretA: bank, especes: cash } = X.accounts;

function undo(store: TestStore, saved: ReturnType<typeof formSaved>) {
  expect(saved.problem(store.state)).toBeNull();
  for (const command of saved.commands(store.state)) store.ok(command);
}
function account(store: TestStore, kind: "current" | "loan") {
  const id = store.ctx.newId();
  store.ok({
    type: "account.create",
    body: {
      id,
      name: "Nouveau",
      kind,
      startingBalance: 5000,
      startingDate: W.today,
    },
  });
  return id;
}

it("takes back an edit, its type and the default account with it", () => {
  const store = new TestStore(W, W.today);
  store.ok({
    type: "account.patch",
    id: cash,
    body: { name: "Porte-monnaie", kind: "current" },
  });
  store.ok({ type: "settings.patch", body: { defaultAccountId: cash } });
  const saved = formSaved(store.state, {
    kind: "account",
    id: cash,
    before: { name: "Espèces", kind: "cash" },
    previousDefault: main,
  });
  expect(saved.message).toBe("Compte modifié");
  undo(store, saved);
  expect(store.get("account", cash)).toMatchObject({
    name: "Espèces",
    kind: "cash",
  });
  expect(store.state.all("settings")[0]?.defaultAccountId).toBe(main);
});

it("refuses to go back over a newer edit, or an account already used", () => {
  const store = new TestStore(W, W.today);
  const id = account(store, "current");
  const save = { kind: "account" as const, id, before: null };
  const saved = formSaved(store.state, { ...save, previousDefault: main });
  store.ok({
    type: "transaction.upsert",
    id: store.ctx.newId(),
    body: {
      type: "expense",
      accountId: id,
      amount: 100,
      date: W.today,
      name: "Pain",
    },
  });
  expect(saved.problem(store.state)).toContain("aucune opération");
  store.ok({ type: "account.patch", id, body: { name: "Autre" } });
  expect(saved.problem(store.state)).toBe(COMPTES_COPY.changedRecord);
});

it("takes back a loan with the line and the group its form made", () => {
  const store = new TestStore(W, W.today);
  const id = account(store, "loan");
  const [line, group] = [store.ctx.newId(), store.ctx.newId()];
  store.ok({
    type: "group.create",
    body: { id: group, name: "Crédits", icon: "home", color: "ardoise" },
  });
  const [own] = W.lines.filter((l) => l.id === X.lines.pretAuto);
  if (!own) throw Error("no loan line");
  store.ok({
    type: "line.create",
    body: {
      id: line,
      groupId: group,
      name: "Nouveau",
      kind: "bill",
      frequency: "monthly",
      amount: 5000,
      dueDay: 5,
      automatic: true,
      startMonth: own.startMonth,
      defaultAccountId: main,
      loanAccountId: id,
    },
  });
  const saved = formSaved(store.state, {
    kind: "loan",
    id,
    before: null,
    previousDefault: main,
    made: { line, group },
  });
  expect(saved.message).toBe("Prêt ajouté");
  undo(store, saved);
  expect(store.get("account", id)).toBeFalsy();
  expect(store.get("line", line)).toBeFalsy();
  expect(store.get("group", group)).toBeFalsy();
});

it("takes back a pot created with money in it", () => {
  const store = new TestStore(W, W.today);
  const id = store.ctx.newId();
  store.ok({
    type: "pot.create",
    body: {
      id,
      accountId: bank,
      name: "Vélo",
      icon: "savings",
      startingBalance: 3000,
    },
  });
  const saved = formSaved(store.state, {
    kind: "pot",
    id: id as Id,
    before: null,
    previousDefault: main,
  });
  expect(saved.message).toBe("Poche ajoutée");
  undo(store, saved);
  expect(store.get("pot", id)).toBeFalsy();
});

it("leaves a pot whole when a sync gave it a line or a transfer", () => {
  const store = new TestStore(W, W.today);
  const id = store.ctx.newId();
  store.ok({
    type: "pot.create",
    body: {
      id,
      name: "Neuve",
      icon: "🎁",
      accountId: bank,
      startingBalance: 3000,
    },
  });
  const saved = formSaved(store.state, {
    kind: "pot",
    id,
    before: null,
    previousDefault: main,
  });
  expect(saved.problem(store.state)).toBeNull();
  store.ok({
    type: "line.patch",
    id: X.lines.voyage,
    body: { potId: id },
  });
  expect(saved.problem(store.state)).toContain("lignes");
});
