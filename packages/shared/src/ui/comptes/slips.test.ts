import { expect, it } from "vitest";
import {
  ledgerWithWrites,
  transactionCommands,
} from "../../commands/transactions";
import { transferCommands } from "../../commands/transfers";
import type { Id } from "../../domain/primitives";
import {
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import { stateFromWorld } from "../../fixtures/state-from-world";
import { accountsBundle } from "../../views/accounts";
import { comptesRead } from "../../views/comptes";
import { homeBundle } from "../../views/home";
import { homeObjects } from "../../views/home-objects";
import { testContext } from "../../views/testing";
import { slipsView } from "../objects";
import { comptesSlips, pendingReview } from "./slips";

const ctx = testContext(W.today);
const state = stateFromWorld(W);
const b = accountsBundle(state, ctx);
const id = X.pendingTransfers.voyageBilletsDeTrain;
const newId = "01939a00-0000-7000-8000-00000000fffa" as Id;
it("reuses Home’s transfer slip and excludes Home’s other tasks", () => {
  const home = homeBundle(state, { today: W.today });
  if (home.kind !== "month") throw Error("no month");
  const { slips } = homeObjects(state, home, 50785);
  const all = slipsView({
    ...slips,
    sync: null,
    mouse: false,
    tipsSeen: [],
    later: [],
  }).all;
  const view = comptesRead(state, W.today);
  expect(view.slips.all).toEqual(all.filter((s) => s.key === "transfer"));
  expect(view.slips.front).toMatchObject({
    id: `transfer:${id}`,
    spoken: "C’est fait, 180 euros repris de la poche Voyage",
    more: { choices: [{ kind: "ignore" }] },
  });
  expect(view.slips.focusId).toBeNull();
  expect(comptesSlips({ ...b, pending: [] }, [])).toMatchObject({
    front: null,
    behind: [],
    rest: 0,
    all: [],
  });
});

it("leads with the warning and can bring a requested transfer out of overflow without changing the others", () => {
  const item = b.pending[0];
  if (!item) throw Error("missing transfer");
  const pending = [
    item,
    ...[1, 2, 3].map((i) => ({ ...item, id: String(i) as Id })),
  ];
  const warnings = comptesRead(
    stateFromWorld({
      ...W,
      lines: W.lines.map((l) =>
        l.id === X.lines.electricite ? { ...l, amount: 148236 } : l,
      ),
    }),
    W.today,
  ).warnings;
  const ordinary = comptesSlips({ ...b, pending }, warnings);
  expect(ordinary.front).toMatchObject({
    key: "low",
    title: "Compte courant trop juste",
    detail: "dès aujourd’hui",
    more: null,
  });
  expect(ordinary.behind.map((s) => s.id)).toEqual([`transfer:${id}`]);
  expect(ordinary.rest).toBe(3);
  const linked = comptesSlips({ ...b, pending }, warnings, "3");
  expect(linked.focusId).toBe("transfer:3");
  expect(linked.front?.id).toBe(linked.focusId);
  expect(linked.all.slice(1)).toEqual(ordinary.all.slice(0, -1));
  expect(comptesSlips({ ...b, pending }, warnings, "gone")).toEqual(ordinary);
});

it("confirms a pending transfer today, then deletes only its transaction to reopen it", () => {
  const view = pendingReview(b, id, newId);
  if (!view) throw Error("no pending transfer");
  expect(view).toMatchObject({
    title: "De Voyage à Compte courant",
    reason: "Billets de train",
    date: "le 1er décembre",
    amount: "180 €",
    done: {
      saved: "180 € vers Compte courant",
      command: {
        type: "transfer.done",
        id,
        body: { date: W.today, transactionId: newId },
      },
    },
  });
  const done = transferCommands["transfer.done"](state, view.done.command, ctx);
  if ("error" in done) throw Error(done.message);
  const after = ledgerWithWrites(state, done.writes, ctx);
  expect(pendingReview(accountsBundle(after, ctx), id, newId)).toBeNull();
  const next = comptesRead(after, W.today);
  expect(next.badge.count).toBe(0);
  expect(next.line?.end.balance).toBe(
    comptesRead(state, W.today).line?.end.balance,
  );
  const undo = transactionCommands["transaction.delete"](
    after,
    view.done.undo,
    ctx,
  );
  if ("error" in undo) throw Error(undo.message);
  expect(
    comptesRead(ledgerWithWrites(after, undo.writes, ctx), W.today).slips.front
      ?.id,
  ).toBe(`transfer:${id}`);
});

it("keeps the existing explanation for ignoring a transfer and restores it on undo", () => {
  const view = pendingReview(b, id, newId);
  if (!view) throw Error("missing transfer");
  expect(view.ignore.saved).toContain("Billets de train compte dans novembre");
  const drop = transferCommands["transfer.delete"](
    state,
    view.ignore.command,
    ctx,
  );
  if ("error" in drop) throw Error(drop.message);
  const after = ledgerWithWrites(state, drop.writes, ctx);
  expect(comptesRead(after, W.today).slips.front).toBeNull();
  const undo = transferCommands["transfer.restore"](
    after,
    view.ignore.undo,
    ctx,
  );
  if ("error" in undo) throw Error(undo.message);
  expect(
    comptesRead(ledgerWithWrites(after, undo.writes, ctx), W.today).badge.count,
  ).toBe(1);
});

it("names an incoming leftover and its destination pot", () => {
  const original = W.pendingTransfers.find((p) => p.kind === "leftoverToPot");
  if (!original) throw Error("missing leftover");
  const bundle = {
    ...b,
    pending: [{ ...original, doneAt: null, transferTransactionId: null }],
  };
  expect(comptesSlips(bundle, []).front).toMatchObject({
    title: "Mettre 126,40 €",
    detail: "dans la poche Voyage",
  });
  expect(pendingReview(bundle, original.id, newId)).toMatchObject({
    title: "De Compte courant à Voyage",
    reason: "Reste de novembre",
    done: { saved: "126,40 € dans Voyage" },
  });
});

it("dates a partial pot payment by the expense and the waiting slip by its own creation day", () => {
  const data = stateFromWorld({
    ...W,
    pendingTransfers: W.pendingTransfers.map((t) =>
      t.id === id
        ? {
            ...t,
            createdAt: "2026-12-03T11:00:00.000Z",
            updatedAt: "2026-12-03T11:00:00.000Z",
            amount: 12345,
          }
        : t,
    ),
  });
  const bundle = accountsBundle(data, ctx);
  expect(comptesSlips(bundle, []).front?.more?.text).toContain(
    "Depuis le 3 décembre.",
  );
  expect(pendingReview(bundle, id, newId)).toMatchObject({
    date: "le 1er décembre",
    amount: "123,45 €",
    expenseAmount: "180 €",
    done: { saved: "123,45 € vers Compte courant" },
  });
  const review = pendingReview(b, id, newId);
  expect(review?.expenseAmount).toBeNull();
});
it("checks the transfer words that were on screen before applying a decision", () => {
  const slip = comptesSlips(b, []).front;
  const review = pendingReview(b, id, newId);
  if (!slip || !review) throw Error("missing slip");
  expect(pendingReview(b, id, newId, slip)).toEqual(review);
  expect(pendingReview(b, id, newId, review)).toEqual(review);
  expect(
    pendingReview(b, id, newId, { ...slip, detail: "de la poche Voiture" }),
  ).toBeNull();
  expect(pendingReview(b, id, newId, { ...review, amount: "1 €" })).toBeNull();
});

it("names the purchase a transfer repays, for its row to open it (AC-04)", () => {
  expect(pendingReview(b, id, newId)?.expenseId).toBe(
    state.get("pendingTransfer", id)?.sourceTransactionId,
  );
});
