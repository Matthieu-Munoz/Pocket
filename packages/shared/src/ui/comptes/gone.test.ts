import { expect, it } from "vitest";
import type { Id } from "../../domain/primitives";
import {
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import { comptesPage } from "../../views/comptes";
import { TestStore } from "../../views/testing";

it("says where a loan's or an archived account's address leads instead", () => {
  const store = new TestStore(W, W.today);
  const detail = (kind: "account" | "pot", id: Id) =>
    comptesPage(store.state, W.today, { kind, id }).view.detail;
  const { especes, pretAuto } = X.accounts;
  store.ok({
    type: "pot.create",
    body: {
      id: store.ctx.newId(),
      accountId: X.accounts.livretA,
      name: "Vélo",
      icon: "savings",
      startingBalance: 0,
    },
  });
  const pot = store.state.all("pot").find((p) => p.name === "Vélo")?.id;
  if (!pot) throw Error("no pot");

  expect(detail("account", pretAuto)).toMatchObject({
    kind: "gone",
    instead: { kind: "loan", id: pretAuto },
  });
  store.ok({ type: "account.archive", id: especes });
  store.ok({ type: "pot.archive", id: pot });
  expect(detail("account", especes)).toEqual({
    kind: "gone",
    message: "Compte archivé",
    instead: { kind: "archived" },
  });
  expect(detail("pot", pot)).toEqual({
    kind: "gone",
    message: "Poche archivée",
    instead: { kind: "archived" },
  });
  expect(detail("account", store.ctx.newId())).toEqual({
    kind: "gone",
    message: "Ce compte n’existe plus",
  });
});
