import { expect, it } from "vitest";
import {
  exampleWorld as W,
  exampleIds as X,
} from "../../fixtures/example-world";
import { TestStore } from "../../views/testing";
import { COMPTES_COPY as copy } from "./copy";
import { accountUndoCheck, pendingGuard } from "./undo";

const id = X.pendingTransfers.voyageBilletsDeTrain;
it("guards both halves of a confirmed transfer, including a change back to the same amount", () => {
  const store = new TestStore(W, W.today);
  const transactionId = store.ctx.newId();
  store.ok({
    type: "transfer.done",
    id,
    body: { transactionId, date: W.today },
  });
  const undo = { type: "transaction.delete" as const, id: transactionId };
  const check = accountUndoCheck(store.state, undo, id);
  expect(check(store.state)).toBeNull();
  const tx = store.get("transaction", transactionId);
  if (!tx) throw Error("missing transaction");
  store.put("transaction", { ...tx, amount: tx.amount + 1 });
  store.put("transaction", tx);
  expect(check(store.state)).toBe(copy.changedRecord);
  const next = accountUndoCheck(store.state, undo, id);
  const pending = store.get("pendingTransfer", id);
  store.put("pendingTransfer", pending);
  expect(next(store.state)).toBe(copy.changedRecord);
});
it("never restores an ignored slip over a later edit to the source expense", () => {
  const store = new TestStore(W, W.today);
  const sourceTransactionId = store.get(
    "pendingTransfer",
    id,
  )?.sourceTransactionId;
  if (!sourceTransactionId) throw Error("missing expense");
  store.ok({ type: "transfer.delete", id });
  const check = accountUndoCheck(store.state, { type: "transfer.restore", id });
  expect(check(store.state)).toBeNull();
  store.put("transaction", {
    ...store.get("transaction", sourceTransactionId),
    description: "modifié",
  });
  expect(check(store.state)).toBe(copy.changedRecord);
});
it("ignores unrelated edits, rejects a newer account or pot and a missing record", () => {
  const store = new TestStore(W, W.today);
  const account = X.accounts.livretA;
  const pot = X.pots.voyage;
  const a = accountUndoCheck(store.state, {
    type: "account.star",
    id: account,
  });
  const p = accountUndoCheck(store.state, { type: "pot.unarchive", id: pot });
  store.put("pot", store.get("pot", pot));
  expect(p(store.state)).toBe(copy.changedRecord);
  expect(a(store.state)).toBeNull();
  store.put("account", store.get("account", account));
  expect(a(store.state)).toBe(copy.changedRecord);
  expect(
    accountUndoCheck(store.state, {
      type: "transaction.delete",
      id: store.ctx.newId(),
    })(store.state),
  ).toBe(copy.changedRecord);
});
it("checks again when the local queue reaches Undo", () => {
  const store = new TestStore(W, W.today);
  const transactionId = store.ctx.newId();
  store.ok({
    type: "transfer.done",
    id,
    body: { transactionId, date: W.today },
  });
  const undo = { type: "transaction.delete" as const, id: transactionId };
  const check = accountUndoCheck(store.state, undo, id);
  const queued = { ...undo, ...check.guard };
  expect(check(store.state)).toBeNull();
  store.put("transaction", {
    ...store.get("transaction", transactionId),
    description: "modifié",
  });
  expect(store.run(queued)).toMatchObject({
    error: "conflict",
    message: copy.changedRecord,
  });
  expect(store.get("transaction", transactionId)?.description).toBe("modifié");
});
it.each(["transfer.done", "transfer.delete"] as const)(
  "refuses queued %s after the pending amount changed",
  (type) => {
    const store = new TestStore(W, W.today);
    const command = {
      type,
      id,
      ...pendingGuard(store.state, id),
      body: { transactionId: store.ctx.newId(), date: W.today },
    };
    store.put("pendingTransfer", {
      ...store.get("pendingTransfer", id),
      amount: 15600,
    });
    expect(store.run(command)).toMatchObject({
      error: "conflict",
      message: copy.changedTransfer,
    });
    expect(store.get("pendingTransfer", id)).toMatchObject({
      amount: 15600,
      doneAt: null,
    });
  },
);
