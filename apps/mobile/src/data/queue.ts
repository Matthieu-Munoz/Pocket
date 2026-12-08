// The operation queue (patterns.md § Offline and sync, § Undo across the
// offline queue). Types only for now; the reducer comes with Task D2.
import type { Id, SyncOp } from "@pocket/shared";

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
