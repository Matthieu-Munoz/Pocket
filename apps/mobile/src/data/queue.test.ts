import { ERROR_MESSAGES, type Id } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import {
  applyResults,
  discardFailed,
  enqueueDelete,
  enqueueUpsert,
  forgetSent,
  markAttempted,
  type QueueContext,
  type QueueState,
  retryFailed,
  sendable,
  undoDelete,
} from "./queue";
import { emptyQueue } from "./storage";
import { tid, upsertBody } from "./test-fixtures";

const NOW = "2026-12-10T09:00:00.000Z";
const ON_SERVER = tid(100);
const NEW = tid(1);
const OTHER = tid(2);

/** Op ids come out as a1, a2… in order. */
function context(serverIds: Id[] = [ON_SERVER]): QueueContext {
  let n = 0;
  return {
    serverIds: new Set(serverIds),
    newId: () => tid(`a${++n}`),
    now: NOW,
  };
}

const kinds = (q: QueueState) =>
  q.pending.map((o) => `${o.op.kind}:${"id" in o.op ? o.op.id : ""}`);

/** The server acknowledged every op sent so far. */
function ackAll(q: QueueState): QueueState {
  const sent = sendable(q);
  return applyResults(
    markAttempted(
      q,
      sent.map((op) => op.opId),
    ),
    sent.map((op) => ({ opId: op.opId, status: "ok" as const })),
  );
}

describe("enqueueUpsert", () => {
  it("queues a tx.upsert with a new op id, not yet attempted", () => {
    const q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), context());
    expect(q.pending).toEqual([
      {
        op: { opId: tid("a1"), kind: "tx.upsert", id: NEW, body: upsertBody() },
        queuedAt: NOW,
        attempted: false,
        earlierAttempt: false,
        failure: null,
      },
    ]);
    expect(sendable(q)).toEqual([q.pending[0]?.op]);
  });

  it("an edit of a queued, unsent upsert replaces its body and keeps its op id", () => {
    const ctx = context();
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = enqueueUpsert(q, OTHER, upsertBody({ amount: 500 }), ctx);
    q = enqueueUpsert(q, NEW, upsertBody({ amount: 1500 }), ctx);
    expect(q.pending).toHaveLength(2);
    expect(q.pending[0]?.op).toEqual({
      opId: tid("a1"),
      kind: "tx.upsert",
      id: NEW,
      body: upsertBody({ amount: 1500 }),
    });
  });

  it("an edit of an upsert already attempted replaces it with a new op id", () => {
    const ctx = context();
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = enqueueUpsert(q, NEW, upsertBody({ amount: 1500 }), ctx);
    expect(q.pending).toHaveLength(1);
    expect(q.pending[0]).toMatchObject({
      op: { opId: tid("a2"), body: { amount: 1500 } },
      attempted: false,
      earlierAttempt: true,
      failure: null,
    });
  });

  it("an edit of a failed upsert clears the failure (it will be sent again)", () => {
    const ctx = context();
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = applyResults(q, [
      { opId: tid("a1"), status: "rejected", reason: "invalid" },
    ]);
    q = enqueueUpsert(q, NEW, upsertBody({ amount: 1500 }), ctx);
    expect(q.pending).toHaveLength(1);
    expect(q.pending[0]).toMatchObject({
      op: { opId: tid("a2") },
      failure: null,
    });
  });
});

describe("enqueueDelete and undoDelete", () => {
  it("delete of a transaction created offline and never sent removes both; nothing is sent", () => {
    const ctx = context();
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = enqueueUpsert(q, NEW, upsertBody({ amount: 1500 }), ctx);
    q = enqueueDelete(q, NEW, ctx);
    expect(q.pending).toEqual([]);
    expect(sendable(q)).toEqual([]);
    expect(q.parked).toMatchObject({ id: NEW, at: NOW });
  });

  it("undo of that delete brings the create back as it was", () => {
    const ctx = context();
    const created = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    const undone = undoDelete(enqueueDelete(created, NEW, ctx), NEW, ctx);
    expect(undone.pending).toEqual(created.pending);
    expect(undone.parked).toBeNull();
  });

  it("delete of a transaction on the server queues a tx.delete", () => {
    const ctx = context();
    const q = enqueueDelete(emptyQueue(), ON_SERVER, ctx);
    expect(q.pending.map((o) => o.op)).toEqual([
      { opId: tid("a1"), kind: "tx.delete", id: ON_SERVER },
    ]);
  });

  it("delete of a create already sent queues a tx.delete after it", () => {
    const ctx = context([]);
    let q = ackAll(enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx));
    q = enqueueDelete(q, NEW, ctx);
    expect(kinds(q)).toEqual([`tx.delete:${NEW}`]);
  });

  it("delete of a create in flight (attempted, no answer) queues a tx.delete after it", () => {
    const ctx = context([]);
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = enqueueDelete(q, NEW, ctx);
    expect(kinds(q)).toEqual([`tx.upsert:${NEW}`, `tx.delete:${NEW}`]);
    expect(q.parked).toBeNull();
  });

  it("delete after an edit of a create in flight queues a tx.delete (the server may have the create)", () => {
    const ctx = context([]);
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = enqueueUpsert(q, NEW, upsertBody({ amount: 1390 }), ctx);
    q = enqueueDelete(q, NEW, ctx);
    expect(kinds(q)).toEqual([`tx.upsert:${NEW}`, `tx.delete:${NEW}`]);
    expect(q.parked).toBeNull();
    expect(sendable(q).map((op) => op.kind)).toEqual([
      "tx.upsert",
      "tx.delete",
    ]);
  });

  it("the edit keeps that mark through a rejection and a second edit", () => {
    const ctx = context([]);
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = enqueueUpsert(q, NEW, upsertBody({ amount: 1390 }), ctx);
    q = markAttempted(q, [tid("a2")]);
    q = applyResults(q, [
      { opId: tid("a2"), status: "rejected", reason: "Compte supprimé" },
    ]);
    q = enqueueUpsert(q, NEW, upsertBody({ amount: 1400 }), ctx);
    q = enqueueDelete(q, NEW, ctx);
    expect(kinds(q)).toEqual([`tx.upsert:${NEW}`, `tx.delete:${NEW}`]);
    expect(q.parked).toBeNull();
  });

  it("delete of a transaction on the server drops its failed ops: the delete supersedes them", () => {
    const ctx = context();
    let q = enqueueUpsert(emptyQueue(), ON_SERVER, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = applyResults(q, [
      { opId: tid("a1"), status: "rejected", reason: "Compte supprimé" },
    ]);
    q = enqueueDelete(q, ON_SERVER, ctx);
    expect(kinds(q)).toEqual([`tx.delete:${ON_SERVER}`]);
    expect(q.pending.some((o) => o.failure !== null)).toBe(false);
    q = ackAll(q);
    expect(q.pending).toEqual([]);
    expect(retryFailed(q, ON_SERVER, ctx).pending).toEqual([]);
  });

  it("delete of a transaction on the server keeps its other live ops before the delete", () => {
    const ctx = context();
    let q = enqueueUpsert(emptyQueue(), ON_SERVER, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = applyResults(q, [
      { opId: tid("a1"), status: "rejected", reason: "Compte supprimé" },
    ]);
    q = enqueueUpsert(q, OTHER, upsertBody(), ctx);
    q = enqueueDelete(q, ON_SERVER, ctx);
    expect(kinds(q)).toEqual([`tx.upsert:${OTHER}`, `tx.delete:${ON_SERVER}`]);
  });

  it("undo when the create was sent and the delete is still queued removes the delete", () => {
    const ctx = context([]);
    let q = ackAll(enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx));
    q = undoDelete(enqueueDelete(q, NEW, ctx), NEW, ctx);
    expect(q.pending).toEqual([]);
  });

  it("undo when the delete was already sent queues a tx.restore", () => {
    const ctx = context();
    let q = ackAll(enqueueDelete(emptyQueue(), ON_SERVER, ctx));
    expect(q.pending).toEqual([]);
    q = undoDelete(q, ON_SERVER, ctx);
    expect(q.pending.map((o) => o.op)).toEqual([
      { opId: tid("a2"), kind: "tx.restore", id: ON_SERVER },
    ]);
  });

  it("undo while the delete is in flight queues a tx.restore after it", () => {
    const ctx = context();
    let q = enqueueDelete(emptyQueue(), ON_SERVER, ctx);
    q = undoDelete(markAttempted(q, [tid("a1")]), ON_SERVER, ctx);
    expect(kinds(q)).toEqual([
      `tx.delete:${ON_SERVER}`,
      `tx.restore:${ON_SERVER}`,
    ]);
  });

  it("undo of a delete the server rejected just drops it", () => {
    const ctx = context();
    let q = markAttempted(enqueueDelete(emptyQueue(), ON_SERVER, ctx), [
      tid("a1"),
    ]);
    q = applyResults(q, [
      {
        opId: tid("a1"),
        status: "rejected",
        code: "conflict",
        reason: "Ce mois est clôturé",
      },
    ]);
    expect(undoDelete(q, ON_SERVER, ctx).pending).toEqual([]);
  });

  /** A create sent without an answer, then an edit the server rejected. */
  function failedEditOfCreateInFlight(ctx: QueueContext): QueueState {
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = enqueueUpsert(q, NEW, upsertBody({ amount: 1390 }), ctx);
    q = markAttempted(q, [tid("a2")]);
    return applyResults(q, [
      { opId: tid("a2"), status: "rejected", reason: "Compte supprimé" },
    ]);
  }

  it("delete keeps the failed ops it drops with it; undo puts them back exactly", () => {
    const ctx = context([]);
    const before = failedEditOfCreateInFlight(ctx);
    const deleted = enqueueDelete(before, NEW, ctx);
    expect(kinds(deleted)).toEqual([`tx.delete:${NEW}`]);
    expect(deleted.parked).toEqual({
      id: NEW,
      at: NOW,
      ops: before.pending,
    });
    const undone = undoDelete(deleted, NEW, ctx);
    expect(undone.pending).toEqual(before.pending);
    expect(undone.parked).toBeNull();
  });

  it("undo after that delete was sent queues a restore, then the failed ops as they were", () => {
    const ctx = context();
    let q = enqueueUpsert(emptyQueue(), ON_SERVER, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = applyResults(q, [
      { opId: tid("a1"), status: "rejected", reason: "Compte supprimé" },
    ]);
    const failed = q.pending;
    q = ackAll(enqueueDelete(q, ON_SERVER, ctx));
    q = undoDelete(q, ON_SERVER, ctx);
    expect(kinds(q)).toEqual([
      `tx.restore:${ON_SERVER}`,
      `tx.upsert:${ON_SERVER}`,
    ]);
    expect(q.pending.slice(1)).toEqual(failed);
  });

  it("a tx.delete answered not_found is done, and not taken as the row being on the server", () => {
    const ctx = context([]);
    const before = failedEditOfCreateInFlight(ctx);
    let q = enqueueDelete(before, NEW, ctx);
    q = markAttempted(q, [tid("a3")]);
    q = applyResults(q, [
      {
        opId: tid("a3"),
        status: "rejected",
        code: "not_found",
        reason: "Cet élément n’existe plus",
      },
    ]);
    expect(q.pending).toEqual([]);
    expect(q.sent).toEqual([]);
    // Undo brings the failed edit back and queues no restore: the server never had it.
    const undone = undoDelete(q, NEW, ctx);
    expect(undone.pending).toEqual(before.pending);
    expect(sendable(undone)).toEqual([]);
  });

  it("a tx.delete answered not_found takes the create rejected before it along: nothing is left", () => {
    const ctx = context([]);
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = enqueueDelete(q, NEW, ctx);
    q = markAttempted(q, [tid("a2")]);
    q = applyResults(q, [
      { opId: tid("a1"), status: "rejected", reason: "Compte supprimé" },
      { opId: tid("a2"), status: "rejected", code: "not_found" },
    ]);
    expect(q).toEqual(emptyQueue());
    expect(kinds(undoDelete(q, NEW, ctx))).toEqual([]);
  });

  it("a delete answered ok takes the ops rejected before it too, and keeps later ones", () => {
    const ctx = context();
    let q = enqueueUpsert(emptyQueue(), ON_SERVER, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = enqueueDelete(q, ON_SERVER, ctx);
    q = enqueueUpsert(q, NEW, upsertBody(), ctx);
    q = markAttempted(q, [tid("a2"), tid("a3")]);
    q = applyResults(q, [
      { opId: tid("a1"), status: "rejected", reason: "Compte supprimé" },
      { opId: tid("a2"), status: "ok" },
      { opId: tid("a3"), status: "rejected", reason: "Compte supprimé" },
    ]);
    expect(kinds(q)).toEqual([`tx.upsert:${NEW}`]);
    expect(q.sent.map((o) => o.op.opId)).toEqual([tid("a2")]);
  });

  it("not_found on any other op is a failure like the others", () => {
    const ctx = context();
    let q = enqueueUpsert(emptyQueue(), ON_SERVER, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = applyResults(q, [
      {
        opId: tid("a1"),
        status: "rejected",
        code: "not_found",
        reason: "Cet élément n’existe plus",
      },
    ]);
    expect(q.pending[0]?.failure).toBe("Cet élément n’existe plus");
  });

  it("a second delete ends the first one's undo: its parked create is gone", () => {
    const ctx = context();
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = enqueueDelete(q, NEW, ctx);
    q = enqueueDelete(q, ON_SERVER, ctx);
    expect(q.parked).toBeNull();
    expect(kinds(undoDelete(q, NEW, ctx))).toEqual([`tx.delete:${ON_SERVER}`]);
  });

  it("delete of something the phone and the server don't know changes nothing", () => {
    const q = enqueueDelete(emptyQueue(), OTHER, context());
    expect(q).toEqual(emptyQueue());
  });
});

describe("results and failures", () => {
  it("ok moves the op to sent; rejected keeps it in place with its reason", () => {
    const ctx = context();
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = enqueueDelete(q, ON_SERVER, ctx);
    q = enqueueUpsert(q, OTHER, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1"), tid("a2"), tid("a3")]);
    q = applyResults(q, [
      { opId: tid("a1"), status: "ok" },
      { opId: tid("a2"), status: "rejected", reason: "Compte supprimé" },
      { opId: tid("a3"), status: "ok" },
    ]);
    expect(q.sent.map((o) => o.op.opId)).toEqual([tid("a1"), tid("a3")]);
    expect(q.pending).toHaveLength(1);
    expect(q.pending[0]).toMatchObject({
      op: { opId: tid("a2") },
      failure: "Compte supprimé",
    });
  });

  it("a failed op stays in place and doesn't block the ones after it", () => {
    const ctx = context();
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = applyResults(q, [
      { opId: tid("a1"), status: "rejected", reason: "Compte introuvable" },
    ]);
    q = enqueueUpsert(q, OTHER, upsertBody(), ctx);
    expect(kinds(q)).toEqual([`tx.upsert:${NEW}`, `tx.upsert:${OTHER}`]);
    expect(sendable(q).map((op) => op.opId)).toEqual([tid("a2")]);
  });

  it("results for ops no longer queued are ignored", () => {
    const ctx = context();
    const q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    expect(
      applyResults(q, [{ opId: tid("a9"), status: "ok" }]).pending,
    ).toEqual(q.pending);
  });

  it("retryFailed sends the op again under a new op id", () => {
    const ctx = context();
    let q = markAttempted(enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx), [
      tid("a1"),
    ]);
    q = applyResults(q, [
      { opId: tid("a1"), status: "rejected", reason: "invalid" },
    ]);
    q = retryFailed(q, NEW, ctx);
    expect(q.pending[0]).toMatchObject({
      op: { opId: tid("a2"), body: upsertBody() },
      attempted: false,
      failure: null,
    });
    expect(sendable(q)).toHaveLength(1);
  });

  it("discardFailed drops the failed ops of that transaction only", () => {
    const ctx = context();
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = enqueueUpsert(q, OTHER, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = applyResults(q, [
      { opId: tid("a1"), status: "rejected", reason: "invalid" },
    ]);
    q = discardFailed(q, NEW, ctx);
    expect(kinds(q)).toEqual([`tx.upsert:${OTHER}`]);
  });

  it("discardFailed of an edit that replaced a create in flight queues a tx.delete", () => {
    const ctx = context([]);
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = enqueueUpsert(q, NEW, upsertBody({ amount: 1390 }), ctx);
    q = markAttempted(q, [tid("a2")]);
    q = applyResults(q, [
      { opId: tid("a2"), status: "rejected", reason: "Compte supprimé" },
    ]);
    q = discardFailed(q, NEW, ctx);
    expect(q.pending.map((o) => o.op)).toEqual([
      { opId: tid("a3"), kind: "tx.delete", id: NEW },
    ]);
  });

  it("discardFailed of a failed edit of a transaction on the server just drops it", () => {
    const ctx = context();
    let q = enqueueUpsert(emptyQueue(), ON_SERVER, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = enqueueUpsert(q, ON_SERVER, upsertBody({ amount: 1390 }), ctx);
    q = markAttempted(q, [tid("a2")]);
    q = applyResults(q, [
      { opId: tid("a2"), status: "rejected", reason: "Compte supprimé" },
    ]);
    expect(discardFailed(q, ON_SERVER, ctx).pending).toEqual([]);
  });

  it("forgetSent drops acknowledged ops once a bootstrap has them", () => {
    const ctx = context();
    let q = ackAll(enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx));
    q = enqueueUpsert(q, OTHER, upsertBody(), ctx);
    q = ackAll(q);
    q = forgetSent(q, new Set([tid("a1")]));
    expect(q.sent.map((o) => o.op.opId)).toEqual([tid("a2")]);
  });

  it("never mutates the state it is given", () => {
    const ctx = context();
    const q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    const frozen = structuredClone(q);
    enqueueUpsert(q, NEW, upsertBody({ amount: 1 }), ctx);
    enqueueDelete(q, NEW, ctx);
    markAttempted(q, [tid("a1")]);
    applyResults(q, [{ opId: tid("a1"), status: "ok" }]);
    expect(q).toEqual(frozen);
  });
});

describe("applyResults without a reason", () => {
  it("keeps the French invalid-request message, never an English word", () => {
    const ctx = context();
    let q = markAttempted(enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx), [
      tid("a1"),
    ]);
    q = applyResults(q, [{ opId: tid("a1"), status: "rejected" }]);
    expect(q.pending[0]?.failure).toBe(ERROR_MESSAGES.invalid);
  });
});

describe("sendable holds back what follows a failure", () => {
  it("an op whose transaction has an earlier failed op waits for Réessayer or Supprimer", () => {
    const ctx = context();
    let q = enqueueDelete(emptyQueue(), ON_SERVER, ctx);
    q = markAttempted(q, [tid("a1")]);
    q = applyResults(q, [
      { opId: tid("a1"), status: "rejected", reason: "Compte supprimé" },
    ]);
    // A restore queued behind the failed delete, and an unrelated create.
    q = {
      ...q,
      pending: [
        ...q.pending,
        {
          op: { opId: tid("r1"), kind: "tx.restore", id: ON_SERVER },
          queuedAt: "2026-12-10T09:00:00.000Z",
          attempted: false,
          earlierAttempt: false,
          failure: null,
        },
      ],
    };
    q = enqueueUpsert(q, NEW, upsertBody(), ctx);
    expect(
      sendable(q).map((op) => `${op.kind}:${"id" in op ? op.id : ""}`),
    ).toEqual([`tx.upsert:${NEW}`]);
  });
});

describe("sendable never holds back a delete", () => {
  it("a delete behind a failed create goes: it supersedes the failure", () => {
    const ctx = context([]);
    let q = enqueueUpsert(emptyQueue(), NEW, upsertBody(), ctx);
    q = markAttempted(q, [tid("a1")]);
    q = enqueueDelete(q, NEW, ctx);
    q = applyResults(q, [
      { opId: tid("a1"), status: "rejected", reason: "Compte supprimé" },
    ]);
    expect(sendable(q).map((op) => op.kind)).toEqual(["tx.delete"]);
  });
});
