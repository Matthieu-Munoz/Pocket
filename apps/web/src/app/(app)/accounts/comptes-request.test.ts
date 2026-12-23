import type { Id } from "@pocket/shared";
import {
  exampleWorld as W,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { expect, it } from "vitest";
import { readComptes } from "./comptes-request";

const state = stateFromWorld(W);
it("leaves the list address alone and selects the everyday lead for wide screens", () => {
  const request = readComptes(state, W.today, null);
  expect(request.page.view.detail).toMatchObject({
    kind: "account",
    account: { id: X.accounts.compteCourant },
  });
  expect(request).toMatchObject({ loan: null, missing: null, detail: false });
});
it("opens a linked loan in the list and keeps the everyday detail", () => {
  const request = readComptes(state, W.today, {
    kind: "loan",
    id: X.accounts.pretAuto,
  });
  expect(request).toMatchObject({
    loan: X.accounts.pretAuto,
    missing: null,
    detail: false,
  });
  expect(request.page.view.detail).toMatchObject({
    kind: "account",
    account: { id: X.accounts.compteCourant },
  });
});
it("resolves real detail pages and gives stale links a safe destination", () => {
  const pot = readComptes(state, W.today, { kind: "pot", id: X.pots.voyage });
  expect(pot).toMatchObject({ loan: null, missing: null, detail: true });
  expect(pot.page.view.detail).toMatchObject({
    kind: "pot",
    pot: { id: X.pots.voyage },
  });
  for (const kind of ["loan", "account", "pot"] as const) {
    const gone = readComptes(state, W.today, { kind, id: X.lines.pretAuto });
    expect(gone.missing).toContain("n’existe plus");
    expect(gone.detail).toBe(false);
  }
});
it("marks the right pending transfer even when coming from another section", () => {
  const id = readComptes(state, W.today, null).page.bundle.pending[0]?.id;
  expect(id).toBeTruthy();
  expect(readComptes(state, W.today, null, id).page.view.slips.focusId).toBe(
    `transfer:${id}`,
  );
});

it("sends a loan's or an archived account's address where it lives now", () => {
  const read = (kind: "account" | "pot" | "loan", id: Id, on = state) =>
    readComptes(on, W.today, { kind, id });
  expect(read("account", X.accounts.pretAuto).instead).toEqual({
    kind: "loan",
    id: X.accounts.pretAuto,
  });
  const at = "2026-12-09T10:00:00.000Z";
  const archived = stateFromWorld({
    ...W,
    accounts: W.accounts.map((a) =>
      a.id === X.accounts.especes || a.id === X.accounts.pretAuto
        ? { ...a, archivedAt: at }
        : a,
    ),
    pots: W.pots.map((p) => ({ ...p, archivedAt: at })),
  });
  for (const [kind, id] of [
    ["account", X.accounts.especes],
    ["pot", X.pots.voyage],
    ["loan", X.accounts.pretAuto],
  ] as const)
    expect(read(kind, id, archived).instead).toEqual({ kind: "archived" });
  expect(read("account", X.lines.pretAuto).instead).toBeUndefined();
});
