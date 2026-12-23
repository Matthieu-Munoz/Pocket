import { expect, it } from "vitest";
import { ACCOUNT_IN_USE } from "../../commands/removals";
import {
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import { accountsBundle } from "../../views/accounts";
import { TestStore } from "../../views/testing";
import { deleteChoice, loanRemoval, setupAccountRemoval } from "./removal";
import { accountUndoCheck } from "./undo";

const read = (store: TestStore) =>
  accountsBundle(store.state, { today: W.today });
function created(store: TestStore, kind: "current" | "loan") {
  const id = store.ctx.newId();
  store.ok({
    type: "account.create",
    body: {
      id,
      name: "Doublon",
      kind,
      startingBalance: 1000,
      startingDate: W.today,
    },
  });
  return id;
}

it("asks before deleting an unused account, then gives it back whole", () => {
  const store = new TestStore(W, W.today);
  const id = created(store, "current");
  const before = store.get("account", id);
  const choice = deleteChoice(store.state, read(store), "account", id);
  expect(choice).toMatchObject({
    question: "Supprimer « Doublon » ?",
    confirm: "Supprimer",
    blocked: null,
    saved: "Compte supprimé",
  });
  if (choice?.save.type !== "account.delete") throw Error("no save");
  store.ok(choice.save);
  expect(store.get("account", id)).toBeFalsy();
  const check = accountUndoCheck(store.state, choice.undo);
  expect(check(store.state)).toBeNull();
  if (choice.undo.type !== "account.restore") throw Error("no undo");
  store.ok(choice.undo);
  expect(store.get("account", id)).toMatchObject({ name: before?.name });
  // Given back already: the same press can't do it twice.
  expect(check(store.state)).not.toBeNull();
});

it("deletes an empty pot without a question and says why a full one can't go", () => {
  const store = new TestStore(W, W.today);
  const id = store.ctx.newId();
  store.ok({
    type: "pot.create",
    body: {
      id,
      accountId: X.accounts.livretA,
      name: "Vélo",
      icon: "savings",
      startingBalance: 0,
    },
  });
  expect(deleteChoice(store.state, read(store), "pot", id)).toMatchObject({
    question: null,
    blocked: null,
    saved: "Poche supprimée",
  });
  expect(
    deleteChoice(store.state, read(store), "pot", X.pots.voyage)?.blocked,
  ).toBe("Vide la poche d’abord.");
});

it("archives a loan that was used and really deletes one made by mistake", () => {
  const store = new TestStore(W, W.today);
  expect(
    loanRemoval(store.state, read(store), X.accounts.pretAuto)?.save.type,
  ).toBe("account.archive");
  const id = created(store, "loan");
  expect(loanRemoval(store.state, read(store), id)).toMatchObject({
    question: "Supprimer le prêt Doublon ?",
    save: { type: "account.delete", id },
    undo: { type: "account.restore", id },
  });
  expect(
    deleteChoice(store.state, read(store), "account", X.accounts.pretAuto),
  ).toBeNull();
});

it("takes a loan's bill line with it in setup, and gives both back", () => {
  const store = new TestStore(W, W.today);
  const id = created(store, "loan");
  const line = store.ctx.newId();
  const model = store.get("line", X.lines.pretAuto);
  if (!model) throw Error("no line");
  const { createdAt: _c, updatedAt: _u, archivedAt: _a, ...body } = model;
  store.ok({
    type: "line.create",
    body: { ...body, id: line, loanAccountId: id },
  });
  const removal = setupAccountRemoval(store.state, id);
  expect(removal).toMatchObject({ blocked: null, saved: "Compte supprimé" });
  for (const command of removal?.commands ?? []) store.ok(command);
  expect(store.get("account", id)).toBeFalsy();
  expect(store.get("line", line)).toBeFalsy();
  for (const command of removal?.undo ?? []) store.ok(command);
  expect(store.get("account", id)?.name).toBe("Doublon");
  expect(store.get("line", line)?.loanAccountId).toBe(id);
});

it("passes the default on in setup, and says why the last account stays", () => {
  const store = new TestStore(W, W.today);
  const id = created(store, "current");
  store.ok({ type: "settings.patch", body: { defaultAccountId: id } });
  const removal = setupAccountRemoval(store.state, id);
  expect(removal?.blocked).toBeNull();
  for (const command of removal?.commands ?? []) store.ok(command);
  expect(store.state.all("settings")[0]?.defaultAccountId).toBe(
    X.accounts.compteCourant,
  );
  for (const command of removal?.undo ?? []) store.ok(command);
  expect(store.state.all("settings")[0]?.defaultAccountId).toBe(id);

  const alone = new TestStore(
    { ...W, accounts: [], pots: [], lines: [] },
    W.today,
  );
  const only = created(alone, "current");
  alone.ok({ type: "settings.patch", body: { defaultAccountId: only } });
  expect(setupAccountRemoval(alone.state, only)?.blocked).toContain(
    "C’est ton compte par défaut",
  );
});

it("keeps an account its pots or another line still use in setup", () => {
  const store = new TestStore(W, W.today);
  for (const id of [X.accounts.livretA, X.accounts.compteCourant])
    expect(setupAccountRemoval(store.state, id)?.blocked).toContain(
      "Possible seulement",
    );
});

it("keeps a loan whose payments use its line in setup, even one just deleted", () => {
  const store = new TestStore(W, W.today);
  const payments = store.state
    .all("transaction")
    .filter((t) => t.lineId === X.lines.pretAuto);
  expect(payments).not.toHaveLength(0);
  const blocked = () =>
    setupAccountRemoval(store.state, X.accounts.pretAuto)?.blocked;
  expect(blocked()).toBe(ACCOUNT_IN_USE);
  // _Annuler_ would bring them back to a line that is gone.
  for (const { id } of payments) store.ok({ type: "transaction.delete", id });
  expect(blocked()).toBe(ACCOUNT_IN_USE);
});
