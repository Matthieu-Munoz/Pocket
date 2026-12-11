// The operation queue (patterns.md § Offline and sync, § Undo across the
// offline queue). Pure functions over `QueueState`; the store (store.ts) keeps
// the state, persists it and sends it.
//
// What "sent" means here: an op the server acknowledged (`ok`) has left
// `pending` for `sent`. An op `attempted` but not answered (a timeout) may or
// may not be on the server: it is treated as possibly there, and its `opId` is
// never reused for other content (the server would replay the old result).
// A rejected op (`failure`) is known not to be on the server. An edit that
// replaces an op which may be on the server carries `earlierAttempt`, so the
// transaction still counts as possibly there. A `tx.delete` answered
// `not_found` is done, and proves nothing: it leaves the queue without going
// to `sent`.
//
// Due items (plan 2026-12-09, Decisions): a `due.validate` carries the
// client's `transactionId` and is that transaction's create, so editing,
// deleting and undoing it follow the transaction rules above. A `due.skip`
// (an override to 0 for a line and month) is on no transaction: a second one
// for the same line and month replaces the first, an unsent one can be taken
// back (`skipState`, `dropSkips`), and one the server rejects leaves the
// queue (the item is due again).
//
// _C’est fait_ (Phase 4 plan, Decisions): a `transfer.done` carries the
// client's `transactionId` and is the create of that transfer, like a
// `due.validate`. Undoing it is deleting the transfer (unsent: both leave the
// queue; sent: a `tx.delete`, which reopens the pending row on the server).
// A second one for the same pending row replaces the one still unsent.
//
// Habits (Phase 6 plan, Decisions): _Terminer_ on the check-in is a
// `checkIn.done` for the week's Monday, queued once per week (the server
// keeps the first `doneAt`). A reminders change is a `settings.reminders`
// with the fields changed; a second change merges into the one still queued
// (last write wins on the server). Neither is on a transaction, and either
// one the server refuses leaves the queue, like a skip: the server's state
// stands.
import {
  type DueSkipRequest,
  type DueValidateRequest,
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  type PendingTransferDone,
  type Reminders,
  type SyncOp,
  type SyncResult,
  type TransactionUpsert,
} from "@pocket/shared";

/** One operation the phone made, in the queue. */
export type QueuedOp = {
  op: SyncOp;
  /** When it was queued (ISO timestamp): stands in for server times until a bootstrap brings them. */
  queuedAt: string;
  /** Sent at least once: the server may already have it, so its `opId` must not be reused for other content. */
  attempted: boolean;
  /**
   * It replaced an op that was attempted and not rejected (or one that itself
   * had this mark): the server may hold the transaction even if this op never
   * reaches it.
   */
  earlierAttempt: boolean;
  /** The server rejected it: why (French, or an error code). It isn't sent again until retried. */
  failure: string | null;
};

export type QueueState = {
  /** Not yet acknowledged by the server, in order. */
  pending: QueuedOp[];
  /** Acknowledged, but not yet in the cached bootstrap: still applied on top of it. */
  sent: QueuedOp[];
  /**
   * The ops the last delete took out of `pending`, kept for its undo: all of
   * them for a transaction that never reached the server, else its failed ops
   * (the queued `tx.delete` supersedes them).
   */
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
    case "due.validate":
    case "transfer.done":
      return op.body.transactionId ?? null;
    default:
      return null;
  }
}

const isFor = (id: Id) => (queued: QueuedOp) => txIdOf(queued.op) === id;

function queued(op: SyncOp, ctx: QueueContext): QueuedOp {
  return {
    op,
    queuedAt: ctx.now,
    attempted: false,
    earlierAttempt: false,
    failure: null,
  };
}

/** This op is, or may be, on the server, or it replaced one that may be. */
export function mayHaveReached(o: QueuedOp): boolean {
  return (o.attempted && o.failure === null) || o.earlierAttempt === true;
}

/** The server has, or may have, this transaction. */
function maybeOnServer(q: QueueState, id: Id, ctx: QueueContext): boolean {
  return (
    ctx.serverIds.has(id) ||
    q.sent.some(isFor(id)) ||
    q.pending.some((o) => isFor(id)(o) && mayHaveReached(o))
  );
}

function deleteOp(id: Id, ctx: QueueContext): QueuedOp {
  return queued({ opId: ctx.newId(), kind: "tx.delete", id }, ctx);
}

function lastIndexFor(q: QueueState, id: Id): number {
  return q.pending.findLastIndex(isFor(id));
}

/**
 * What to send, in order: everything pending except failed ops and the
 * upserts and restores that follow a failed op of the same transaction (a
 * restore sent while the delete before it failed would be undone by
 * _Réessayer_). Those wait for _Réessayer_ or _Supprimer_ on the failure. A
 * `tx.delete` always goes: it supersedes the failed ops before it, which
 * leave with it once it settles (`applyResults`).
 */
export function sendable(q: QueueState): SyncOp[] {
  const held = new Set<Id>();
  const ops: SyncOp[] = [];
  for (const o of q.pending) {
    const id = txIdOf(o.op);
    if (o.failure !== null) {
      if (id !== null) held.add(id);
    } else if (id === null || o.op.kind === "tx.delete" || !held.has(id))
      ops.push(o.op);
  }
  return ops;
}

/**
 * Save a transaction (create or edit). An edit of a transaction whose upsert
 * is still the last thing queued for it replaces that op rather than adding
 * one; it keeps its `opId` only if it was never attempted, and remembers when
 * the op it replaces may already be on the server.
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
      earlierAttempt: mayHaveReached(last),
      failure: null,
    };
    return { ...q, pending, parked };
  }
  const op: SyncOp = { opId: ctx.newId(), kind: "tx.upsert", id, body };
  return { ...q, pending: [...q.pending, queued(op, ctx)], parked };
}

/**
 * _Valider_ a due item: the create of transaction `body.transactionId` (the
 * caller always sets it, so the transaction rules apply to it).
 */
export function enqueueValidate(
  q: QueueState,
  body: DueValidateRequest & { transactionId: Id },
  ctx: QueueContext,
): QueueState {
  const parked = q.parked?.id === body.transactionId ? null : q.parked;
  // Every validate names the potRepay a pot-paid bill gets (the op's own id
  // unless the caller set one), so the server's row and the phone's
  // optimistic copy are one; the server ignores it for any other line.
  const opId = ctx.newId();
  const named = { ...body, pendingTransferId: body.pendingTransferId ?? opId };
  const op: SyncOp = { opId, kind: "due.validate", body: named };
  return { ...q, pending: [...q.pending, queued(op, ctx)], parked };
}

/**
 * _C’est fait_ on pending transfer `pendingId`: the create of transaction
 * `body.transactionId` (the caller always sets it). One still unsent for the
 * same pending row is replaced in place (its op id kept unless it was
 * attempted); one that may be on the server stays, and this one follows it.
 */
export function enqueueTransferDone(
  q: QueueState,
  pendingId: Id,
  body: PendingTransferDone & { transactionId: Id },
  ctx: QueueContext,
): QueueState {
  const parked = q.parked?.id === body.transactionId ? null : q.parked;
  const index = q.pending.findLastIndex(
    (o) => o.op.kind === "transfer.done" && o.op.id === pendingId,
  );
  const last = q.pending[index];
  const op = (opId: Id): SyncOp => ({
    opId,
    kind: "transfer.done",
    id: pendingId,
    body,
  });
  if (!last || mayHaveReached(last))
    return {
      ...q,
      pending: [...q.pending, queued(op(ctx.newId()), ctx)],
      parked,
    };
  const pending = [...q.pending];
  pending[index] = {
    ...queued(op(last.attempted ? ctx.newId() : last.op.opId), ctx),
    queuedAt: last.queuedAt,
  };
  return { ...q, pending, parked };
}

const isSkipOf =
  (body: DueSkipRequest) =>
  (o: QueuedOp): boolean =>
    o.op.kind === "due.skip" &&
    o.op.body.lineId === body.lineId &&
    o.op.body.month === body.month;

/**
 * _Pas ce mois-ci_: a `due.skip` for the line and month. One already queued
 * for them is replaced in place (its op id kept unless it was attempted).
 */
export function enqueueSkip(
  q: QueueState,
  body: DueSkipRequest,
  ctx: QueueContext,
): QueueState {
  const index = q.pending.findLastIndex(isSkipOf(body));
  const last = q.pending[index];
  if (!last) {
    const op: SyncOp = { opId: ctx.newId(), kind: "due.skip", body };
    return { ...q, pending: [...q.pending, queued(op, ctx)] };
  }
  const pending = [...q.pending];
  pending[index] = {
    op: {
      opId: last.attempted ? ctx.newId() : last.op.opId,
      kind: "due.skip",
      body,
    },
    queuedAt: last.queuedAt,
    attempted: false,
    earlierAttempt: mayHaveReached(last),
    failure: null,
  };
  return { ...q, pending };
}

/**
 * Where the skip of this line and month is: `none` queued (it is in the
 * cache, or there is none), `unsent` (only on the phone: undo drops it), or
 * `mayBeOnServer` (acknowledged, attempted, or replacing an attempt: undo
 * has to restore the override online).
 */
export function skipState(
  q: QueueState,
  body: DueSkipRequest,
): "none" | "unsent" | "mayBeOnServer" {
  const is = isSkipOf(body);
  if (q.sent.some(is) || q.pending.some((o) => is(o) && mayHaveReached(o)))
    return "mayBeOnServer";
  return q.pending.some(is) ? "unsent" : "none";
}

/**
 * _Terminer_: `checkIn.done` for the week starting `monday`. Nothing new when
 * one for that week is already queued or acknowledged.
 */
export function enqueueCheckInDone(
  q: QueueState,
  monday: IsoDate,
  ctx: QueueContext,
): QueueState {
  const isFor = (o: QueuedOp) =>
    o.op.kind === "checkIn.done" && o.op.body.week === monday;
  if (q.sent.some(isFor) || q.pending.some(isFor)) return q;
  const op: SyncOp = {
    opId: ctx.newId(),
    kind: "checkIn.done",
    body: { week: monday },
  };
  return { ...q, pending: [...q.pending, queued(op, ctx)] };
}

/**
 * A reminders change: the fields in `patch`. One still pending takes them
 * (merged over its own, in place; its op id kept unless it was attempted,
 * and it may be on the server if the one it replaces was). One already
 * acknowledged stays, and this one follows it.
 */
export function enqueueReminders(
  q: QueueState,
  patch: Partial<Reminders>,
  ctx: QueueContext,
): QueueState {
  const index = q.pending.findLastIndex(
    (o) => o.op.kind === "settings.reminders",
  );
  const last = q.pending[index];
  if (last?.op.kind !== "settings.reminders") {
    const op: SyncOp = {
      opId: ctx.newId(),
      kind: "settings.reminders",
      body: patch,
    };
    return { ...q, pending: [...q.pending, queued(op, ctx)] };
  }
  const pending = [...q.pending];
  pending[index] = {
    op: {
      opId: last.attempted ? ctx.newId() : last.op.opId,
      kind: "settings.reminders",
      body: { ...last.op.body, ...patch },
    },
    queuedAt: last.queuedAt,
    attempted: false,
    earlierAttempt: mayHaveReached(last),
    failure: null,
  };
  return { ...q, pending };
}

/**
 * Takes back an upsert that is all the queue holds for a transaction the
 * server has, while it is only on the phone (never attempted, replacing
 * nothing that may be on the server): the cached row shows again and nothing
 * is sent. Null when it can't be taken back that way.
 */
export function dropLoneUpsert(
  q: QueueState,
  id: Id,
  ctx: QueueContext,
): QueueState | null {
  if (!ctx.serverIds.has(id) || q.sent.some(isFor(id))) return null;
  if (q.parked?.id === id) return null;
  const ops = q.pending.filter(isFor(id));
  const [only] = ops;
  if (
    ops.length !== 1 ||
    !only ||
    only.op.kind !== "tx.upsert" ||
    only.attempted ||
    only.failure !== null ||
    mayHaveReached(only)
  )
    return null;
  return { ...q, pending: q.pending.filter((o) => o !== only) };
}

/** Takes every skip of this line and month out of the queue (pending and sent). */
export function dropSkips(q: QueueState, body: DueSkipRequest): QueueState {
  const keep = (o: QueuedOp) => !isSkipOf(body)(o);
  return { ...q, pending: q.pending.filter(keep), sent: q.sent.filter(keep) };
}

/**
 * Delete a transaction. One that never reached the server leaves the queue
 * altogether (its ops are parked for undo); otherwise a `tx.delete` is queued
 * and its failed ops leave `pending` for `parked`: the delete supersedes them
 * (a failed upsert retried after it would bring the transaction back), and
 * undo puts them back. Either way the previous delete's undo is over (one
 * snackbar at a time).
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
  const failed = (o: QueuedOp) => isFor(id)(o) && o.failure !== null;
  const dropped = q.pending.filter(failed);
  const pending = q.pending.filter((o) => !failed(o));
  return {
    ...q,
    pending: [...pending, deleteOp(id, ctx)],
    parked: dropped.length > 0 ? { id, at: ctx.now, ops: dropped } : null,
  };
}

/**
 * _Annuler_ after a delete (patterns.md § Undo across the offline queue):
 * created offline and unsent → the create comes back, nothing is ever sent;
 * the delete still queued → it is removed; the delete sent (or in flight) →
 * a `tx.restore` is queued. The ops the delete parked come back as they were
 * (in the delete's place, or after the restore): the transaction is restored
 * exactly, failed edits included.
 */
export function undoDelete(
  q: QueueState,
  id: Id,
  ctx: QueueContext,
): QueueState {
  const back = q.parked?.id === id ? q.parked.ops : [];
  const rest: QueueState = back.length > 0 ? { ...q, parked: null } : q;
  const index = lastIndexFor(rest, id);
  const last = rest.pending[index];
  if (last?.op.kind === "tx.delete" && (!last.attempted || last.failure)) {
    const pending = [...rest.pending];
    pending.splice(index, 1, ...back);
    return { ...rest, pending };
  }
  if (!maybeOnServer(rest, id, ctx)) {
    if (back.length === 0) return q;
    return { ...rest, pending: [...rest.pending, ...back] };
  }
  const op: SyncOp = { opId: ctx.newId(), kind: "tx.restore", id };
  return { ...rest, pending: [...rest.pending, queued(op, ctx), ...back] };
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

/**
 * `POST sync` answered: `ok` ops move to `sent`, `rejected` ones keep their
 * place with the reason. A `tx.delete` rejected `not_found` is done: it went
 * out because an earlier attempt may have created the transaction, and the
 * server says it never did. It leaves the queue without going to `sent`, so
 * it never counts as the transaction being on the server (an undo then
 * queues no `tx.restore` the server would reject forever).
 *
 * A rejected `due.skip` leaves the queue too: it is on no transaction, so
 * no row could offer _Réessayer_ or _Supprimer_ for it, and the server's
 * refusal means the override isn't there (the item shows as due again).
 *
 * A delete that settles (`ok` or `not_found`) supersedes the ops before it
 * for its transaction that failed (a create sent, timed out, then rejected
 * in the same answer as the delete behind it): they leave with it, as
 * `enqueueDelete` drops the ones already failed, or the row would come back.
 */
export function applyResults(q: QueueState, results: SyncResult[]): QueueState {
  const byOpId = new Map(results.map((r) => [r.opId, r]));
  const kept: { o: QueuedOp; at: number }[] = [];
  const sent = [...q.sent];
  /** Transaction → position of its last settled delete. */
  const settled = new Map<Id, number>();
  q.pending.forEach((o, at) => {
    const result = byOpId.get(o.op.opId);
    if (!result) kept.push({ o, at });
    else if (result.status === "ok") sent.push({ ...o, failure: null });
    else if (result.code === "not_found" && o.op.kind === "tx.delete") {
      /* done */
    } else if (o.op.kind === "due.skip") {
      /* refused: the override isn't there, the item is due again */
    } else if (
      o.op.kind === "checkIn.done" ||
      o.op.kind === "settings.reminders"
    ) {
      /* refused: the server's check-ins and reminders stand */
    } else
      kept.push({
        o: { ...o, failure: result.reason ?? ERROR_MESSAGES.invalid },
        at,
      });
    if (
      o.op.kind === "tx.delete" &&
      (result?.status === "ok" || result?.code === "not_found")
    )
      settled.set(o.op.id, at);
  });
  const superseded = ({ o, at }: { o: QueuedOp; at: number }) => {
    const id = txIdOf(o.op);
    const deleteAt = id === null ? undefined : settled.get(id);
    return deleteAt !== undefined && at < deleteAt && o.failure !== null;
  };
  const pending = kept.filter((k) => !superseded(k)).map((k) => k.o);
  return { ...q, pending, sent };
}

/**
 * These ops stop with `reason` until _Réessayer_, without an answer of the
 * server's for them: it kept failing (a 5xx after the retries), or the phone
 * couldn't store the queue. One that was attempted may have been applied, so
 * it keeps counting as possibly there (`earlierAttempt`): a delete of the
 * transaction still goes out.
 */
export function failOps(
  q: QueueState,
  opIds: Id[],
  reason: string,
): QueueState {
  const ids = new Set(opIds);
  return {
    ...q,
    pending: q.pending.map((o) =>
      ids.has(o.op.opId) && o.failure === null
        ? {
            ...o,
            failure: reason,
            earlierAttempt: o.earlierAttempt || o.attempted,
          }
        : o,
    ),
  };
}

/** Takes back `failOps` for these ops (still failed with `reason`): they go as they were. */
export function unfailOps(
  q: QueueState,
  opIds: ReadonlySet<Id>,
  reason: string,
): QueueState {
  return {
    ...q,
    pending: q.pending.map((o) =>
      opIds.has(o.op.opId) && o.failure === reason
        ? { ...o, failure: null }
        : o,
    ),
  };
}

/** The failed ops `which` picks go again, under new op ids. */
function retryWhere(
  q: QueueState,
  which: (o: QueuedOp) => boolean,
  ctx: QueueContext,
): QueueState {
  return {
    ...q,
    pending: q.pending.map((o) =>
      o.failure !== null && which(o)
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

const unattached = (o: QueuedOp) => txIdOf(o.op) === null;

/**
 * _Réessayer_: the failed ops of this transaction go again, under new op ids,
 * with the failed ops that are on no transaction (a skip failed by server
 * errors), which no row could retry otherwise.
 */
export function retryFailed(
  q: QueueState,
  id: Id,
  ctx: QueueContext,
): QueueState {
  return retryWhere(q, (o) => isFor(id)(o) || unattached(o), ctx);
}

/**
 * _Réessayer_ in the sync sheet when no row failed: the failed ops on no
 * transaction (a skip failed by server errors) go again, under new op ids.
 * A failed transaction op waits for its own row's _Réessayer_.
 */
export function retryUnattached(q: QueueState, ctx: QueueContext): QueueState {
  return retryWhere(q, unattached, ctx);
}

/**
 * Drop the failed ops of this transaction (it goes back to what the server
 * has). When nothing else on the phone shows it but a dropped op replaced one
 * that may be on the server, a `tx.delete` is queued: the row is gone for the
 * person, so it must not come back with the next bootstrap.
 */
export function discardFailed(
  q: QueueState,
  id: Id,
  ctx: QueueContext,
): QueueState {
  const failed = (o: QueuedOp) => isFor(id)(o) && o.failure !== null;
  const dropped = q.pending.filter(failed);
  const pending = q.pending.filter((o) => !failed(o));
  const next = { ...q, pending };
  const stillShown =
    ctx.serverIds.has(id) || q.sent.some(isFor(id)) || pending.some(isFor(id));
  if (stillShown || !dropped.some((o) => o.earlierAttempt === true))
    return next;
  return { ...next, pending: [...pending, deleteOp(id, ctx)] };
}

/** A fresh bootstrap includes these acknowledged ops: stop applying them on top. */
export function forgetSent(q: QueueState, opIds: ReadonlySet<Id>): QueueState {
  return { ...q, sent: q.sent.filter((o) => !opIds.has(o.op.opId)) };
}
