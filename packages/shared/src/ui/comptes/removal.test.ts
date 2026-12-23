import { expect, it } from "vitest";
import {
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import { accountsBundle } from "../../views/accounts";
import { TestStore } from "../../views/testing";
import { deleteChoice, loanRemoval } from "./removal";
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
