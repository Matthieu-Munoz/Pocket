// The operation queue (patterns.md § Offline and sync, § Undo across the
// offline queue). Pure functions over `QueueState`; the store (store.ts) keeps
// the state, persists it and sends it.
//
// What "sent" means here: an op the server acknowledged (`ok`) has left
// `pending` for `sent`. An op `attempted` but not answered (a timeout) may or
// may not be on the server: it is treated as possibly there, and its `opId` is
// never reused for other content (the server would replay the old result).
// A rejected op (`failure`) is known not to be on the server.
import type { Id, SyncOp, SyncResult, TransactionUpsert } from "@pocket/shared";

/** One operation the phone made, in the queue. */
export type QueuedOp = {
  op: SyncOp;
  /** When it was queued (ISO timestamp): stands in for server times until a bootstrap brings them. */
  queuedAt: string;
  /** Sent at least once: the server may already have it, so its `opId` must not be reused for other content. */
  attempted: boolean;
  /** The server rejected it: why (French, or an error code). It isn't sent again until retried. */
  failure: string | null;
};

export type QueueState = {
  /** Not yet acknowledged by the server, in order. */
  pending: QueuedOp[];
  /** Acknowledged, but not yet in the cached bootstrap: still applied on top of it. */
  sent: QueuedOp[];
  /** A create removed by the delete of a transaction that never reached the server, kept for undo. */
  parked: { id: Id; at: string; ops: QueuedOp[] } | null;
};

export type QueueContext = {
  /** Transactions the cached bootstrap has (the server has them too). */
  serverIds: ReadonlySet<Id>;
  newId: () => Id;
  /** ISO timestamp for `queuedAt`. */
  now: string;
};

/** The transaction an op is about, or null for kinds that aren't on one. */
export function txIdOf(op: SyncOp): Id | null {
  switch (op.kind) {
    case "tx.upsert":
    case "tx.delete":
    case "tx.restore":
      return op.id;
    default:
      return null;
  }
}

const isFor = (id: Id) => (queued: QueuedOp) => txIdOf(queued.op) === id;

function queued(op: SyncOp, ctx: QueueContext): QueuedOp {
  return { op, queuedAt: ctx.now, attempted: false, failure: null };
}

/** The server has, or may have, this transaction. */
function maybeOnServer(q: QueueState, id: Id, ctx: QueueContext): boolean {
  return (
    ctx.serverIds.has(id) ||
    q.sent.some(isFor(id)) ||
    q.pending.some((o) => isFor(id)(o) && o.attempted && o.failure === null)
  );
}

function lastIndexFor(q: QueueState, id: Id): number {
  return q.pending.findLastIndex(isFor(id));
}

/** What to send, in order: everything pending except failed ops. */
export function sendable(q: QueueState): SyncOp[] {
  return q.pending.filter((o) => o.failure === null).map((o) => o.op);
}

/**
 * Save a transaction (create or edit). An edit of a transaction whose upsert
 * is still the last thing queued for it replaces that op rather than adding
 * one; it keeps its `opId` only if it was never attempted.
 */
export function enqueueUpsert(
  q: QueueState,
  id: Id,
  body: TransactionUpsert,
  ctx: QueueContext,
): QueueState {
  const parked = q.parked?.id === id ? null : q.parked;
  const index = lastIndexFor(q, id);
  const last = q.pending[index];
  if (last?.op.kind === "tx.upsert") {
    const opId = last.attempted ? ctx.newId() : last.op.opId;
    const pending = [...q.pending];
    pending[index] = {
      op: { opId, kind: "tx.upsert", id, body },
      queuedAt: last.queuedAt,
      attempted: false,
      failure: null,
    };
    return { ...q, pending, parked };
  }
  const op: SyncOp = { opId: ctx.newId(), kind: "tx.upsert", id, body };
  return { ...q, pending: [...q.pending, queued(op, ctx)], parked };
}

/**
 * Delete a transaction. One that never reached the server leaves the queue
 * altogether (its ops are parked for undo); otherwise a `tx.delete` is queued.
 * Either way the previous delete's undo is over (one snackbar at a time).
 */
export function enqueueDelete(
  q: QueueState,
  id: Id,
  ctx: QueueContext,
): QueueState {
  if (!maybeOnServer(q, id, ctx)) {
    const ops = q.pending.filter(isFor(id));
    if (ops.length === 0) return q;
    return {
      ...q,
      pending: q.pending.filter((o) => !isFor(id)(o)),
      parked: { id, at: ctx.now, ops },
    };
  }
  const op: SyncOp = { opId: ctx.newId(), kind: "tx.delete", id };
  return { ...q, pending: [...q.pending, queued(op, ctx)], parked: null };
}

/**
 * _Annuler_ after a delete (patterns.md § Undo across the offline queue):
 * created offline and unsent → the create comes back, nothing is ever sent;
 * the delete still queued → it is removed; the delete sent (or in flight) →
 * a `tx.restore` is queued.
 */
export function undoDelete(
  q: QueueState,
  id: Id,
  ctx: QueueContext,
): QueueState {
  if (q.parked?.id === id) {
    return { ...q, pending: [...q.pending, ...q.parked.ops], parked: null };
  }
  const index = lastIndexFor(q, id);
  const last = q.pending[index];
  if (last?.op.kind === "tx.delete" && (!last.attempted || last.failure)) {
    return { ...q, pending: q.pending.filter((_, i) => i !== index) };
  }
  if (!maybeOnServer(q, id, ctx)) return q;
  const op: SyncOp = { opId: ctx.newId(), kind: "tx.restore", id };
  return { ...q, pending: [...q.pending, queued(op, ctx)] };
}

/** These ops are about to be sent. */
export function markAttempted(q: QueueState, opIds: Id[]): QueueState {
  const ids = new Set(opIds);
  return {
    ...q,
    pending: q.pending.map((o) =>
      ids.has(o.op.opId) && !o.attempted ? { ...o, attempted: true } : o,
    ),
  };
}

/** `POST sync` answered: `ok` ops move to `sent`, `rejected` ones keep their place with the reason. */
export function applyResults(q: QueueState, results: SyncResult[]): QueueState {
  const byOpId = new Map(results.map((r) => [r.opId, r]));
  const pending: QueuedOp[] = [];
  const sent = [...q.sent];
  for (const o of q.pending) {
    const result = byOpId.get(o.op.opId);
    if (!result) pending.push(o);
    else if (result.status === "ok") sent.push({ ...o, failure: null });
    else pending.push({ ...o, failure: result.reason ?? "rejected" });
  }
  return { ...q, pending, sent };
}

/** _Réessayer_: the failed ops of this transaction go again, under new op ids. */
export function retryFailed(
  q: QueueState,
  id: Id,
  ctx: QueueContext,
): QueueState {
  return {
    ...q,
    pending: q.pending.map((o) =>
      isFor(id)(o) && o.failure !== null
        ? {
            ...o,
            op: { ...o.op, opId: ctx.newId() },
            attempted: false,
            failure: null,
          }
        : o,
    ),
  };
}

/** Drop the failed ops of this transaction (it goes back to what the server has). */
export function discardFailed(q: QueueState, id: Id): QueueState {
  return {
    ...q,
    pending: q.pending.filter((o) => !(isFor(id)(o) && o.failure !== null)),
  };
}

/** A fresh bootstrap includes these acknowledged ops: stop applying them on top. */
export function forgetSent(q: QueueState, opIds: ReadonlySet<Id>): QueueState {
  return { ...q, sent: q.sent.filter((o) => !opIds.has(o.op.opId)) };
}
