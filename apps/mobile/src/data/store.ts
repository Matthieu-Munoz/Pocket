// The phone's data store: the cache, the queue, and the sync runner
// (patterns.md § Offline and sync). No React and no Expo here: device.ts wires
// it to SQLite, the network, the app state and the session, and tests drive it
// with a fake API, in-memory storage and hand-run timers.
//
// - Mutations change the queue at once, store it, then sync if online.
// - A sync sends every sendable op in order, as one `POST sync`. `ok` moves an
//   op to `sent` (still applied on top of the cache until a bootstrap has it),
//   `rejected` marks it failed with the reason, and the others go on.
// - A network failure (or a 5xx, or an unreadable answer) keeps everything
//   and retries after 5 s, 30 s, 2 min, then waits for the next trigger. The
//   server replays results by op id, so a resent batch never duplicates.
// - A 401 hands over to auth; the queue is never dropped by an expired session.
import {
  type ApiClient,
  ApiError,
  type BootstrapResponse,
  ERROR_MESSAGES,
  type Id,
  newId as makeId,
  type SyncOp,
  type SyncResult,
  syncOpSchema,
  type TransactionUpsert,
  transactionUpsertSchema,
} from "@pocket/shared";
import type { Session } from "./auth";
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
import { emptyQueue, type Storage } from "./storage";
import { applyQueue, type BalanceEngine, type LocalData } from "./view";

export type { Session };

const RETRY_DELAYS = [5_000, 30_000, 120_000];

/** Wait before retry number `attempt` (0-based) after a network failure; null: wait for a trigger. */
export function nextRetryDelay(attempt: number): number | null {
  return RETRY_DELAYS[attempt] ?? null;
}

/** On foreground, a cache older than this is fetched again (otherwise only the queue is sent). */
export const FOREGROUND_REFRESH_AFTER_MS = 5 * 60_000;

/**
 * What a session change means for the data: logout (signed in → signed out by
 * the person) clears it; an expired session keeps everything, the queue
 * included, also when the app starts again without a token; signing in fetches.
 */
export function sessionAction(
  previous: Session,
  next: Session,
): "clear" | "refresh" | null {
  if (previous.status === "signedIn" && next.status === "signedOut")
    return next.expired ? null : "clear";
  if (previous.status !== "signedIn" && next.status === "signedIn")
    return "refresh";
  return null;
}

export type SyncState = "idle" | "offline" | "sending" | "failed";
export type SyncStatus = { state: SyncState; queued: number; failed: number };
export type LocalSnapshot = {
  data: LocalData | null;
  /** No cache yet and no answer yet (first launch). */
  loading: boolean;
  /** The last bootstrap failed (cleared by the next one that works). */
  error: ApiError | null;
};

type Timers = {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

export type DataStoreDeps = {
  storage: Storage;
  api: Pick<ApiClient, "sync" | "bootstrap">;
  newId?: () => Id;
  now?: () => Date;
  timers?: Timers;
  /** Defaults to the engine's balance functions. */
  engine?: BalanceEngine;
  /** A 401: the session is over (auth shows the login screen). */
  onUnauthorized?: () => void;
};

export type DataStore = {
  /** Loads the cache and the queue from storage (once). */
  start(): Promise<void>;
  getLocal(): LocalSnapshot;
  getStatus(): SyncStatus;
  subscribe(listener: () => void): () => void;
  setOnline(online: boolean): void;
  saveTransaction(
    id: Id,
    body: TransactionUpsert,
  ): Promise<{ queuedOffline: boolean }>;
  deleteTransaction(id: Id): Promise<void>;
  undoDelete(id: Id): Promise<void>;
  retryFailed(id: Id): Promise<void>;
  discardFailed(id: Id): Promise<void>;
  /** A trigger: send the queue now (backoff starts over). */
  syncNow(): Promise<void>;
  /** Sync, then fetch the bootstrap into the cache. Rejects with the `ApiError` if the fetch fails. */
  refresh(): Promise<void>;
  /** App back in the foreground: refresh if the cache is old and the phone online, else sync. */
  onForeground(): Promise<void>;
  /** Logout: forget the cache and the queue. */
  clear(): Promise<void>;
  dispose(): void;
};

const noop = () => {};

function toApiError(error: unknown): ApiError {
  return error instanceof ApiError
    ? error
    : new ApiError(0, "network", ERROR_MESSAGES.network);
}

/** The server's reason in French when it sent an error code. */
function readableReason(reason: string | undefined): string {
  if (!reason) return ERROR_MESSAGES.server;
  return reason in ERROR_MESSAGES
    ? ERROR_MESSAGES[reason as keyof typeof ERROR_MESSAGES]
    : reason;
}

/**
 * The server's answer as the queue keeps it: reasons in French, and a
 * `tx.delete` answered `not_found` counted as done. That delete went out
 * because an earlier attempt may have created the transaction; the server
 * says it never did, so there is nothing left to delete.
 */
function settledResult(ops: SyncOp[]) {
  const kinds = new Map(ops.map((op) => [op.opId, op.kind]));
  return (r: SyncResult): SyncResult => {
    if (r.status === "ok") return { ...r, reason: undefined };
    if (r.reason === "not_found" && kinds.get(r.opId) === "tx.delete")
      return { opId: r.opId, status: "ok" };
    return { ...r, reason: readableReason(r.reason) };
  };
}

export function createDataStore(deps: DataStoreDeps): DataStore {
  const { storage, api, engine } = deps;
  const newId = deps.newId ?? makeId;
  const now = deps.now ?? (() => new Date());
  const timers: Timers = deps.timers ?? {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (handle) =>
      clearTimeout(handle as ReturnType<typeof setTimeout>),
  };

  let cache: BootstrapResponse | null = null;
  let queue: QueueState = emptyQueue();
  let loaded = false;
  let starting: Promise<void> | null = null;
  let error: ApiError | null = null;
  let online = true;
  /** The last sync couldn't reach the server: shown as offline. */
  let unreachable = false;
  let sending = false;
  /** Bumped by clear(): answers to older requests are dropped. */
  let generation = 0;
  let attempt = 0;
  let retryTimer: unknown = null;
  let inFlight: Promise<void> | null = null;
  let again = false;
  let refreshing: Promise<void> | null = null;
  let lastBootstrapAt = 0;

  const listeners = new Set<() => void>();
  let memo: {
    cache: BootstrapResponse;
    queue: QueueState;
    data: LocalData;
  } | null = null;
  let serverIds: { cache: BootstrapResponse | null; ids: Set<Id> } = {
    cache: null,
    ids: new Set(),
  };
  let local: LocalSnapshot = { data: null, loading: true, error: null };
  let status: SyncStatus = { state: "idle", queued: 0, failed: 0 };

  function computeLocal(): LocalSnapshot {
    let data: LocalData | null = null;
    if (loaded && cache) {
      if (memo?.cache === cache && memo.queue === queue) data = memo.data;
      else {
        data = applyQueue(cache, queue, engine);
        memo = { cache, queue, data };
      }
    }
    return { data, loading: data === null && error === null, error };
  }

  function computeStatus(): SyncStatus {
    const failed = queue.pending.filter((o) => o.failure !== null).length;
    const queued = queue.pending.length - failed;
    const state: SyncState = sending
      ? "sending"
      : failed > 0
        ? "failed"
        : !online || unreachable
          ? "offline"
          : "idle";
    return { state, queued, failed };
  }

  function emit() {
    const nextLocal = computeLocal();
    if (
      nextLocal.data !== local.data ||
      nextLocal.loading !== local.loading ||
      nextLocal.error !== local.error
    )
      local = nextLocal;
    const nextStatus = computeStatus();
    if (
      nextStatus.state !== status.state ||
      nextStatus.queued !== status.queued ||
      nextStatus.failed !== status.failed
    )
      status = nextStatus;
    for (const listener of listeners) listener();
  }

  function persistQueue(): Promise<void> {
    return storage.saveQueue(queue).catch(noop);
  }

  function context(): QueueContext {
    if (serverIds.cache !== cache) {
      serverIds = {
        cache,
        ids: new Set(cache?.transactions.map((t) => t.id) ?? []),
      };
    }
    return { serverIds: serverIds.ids, newId, now: now().toISOString() };
  }

  function cancelRetry() {
    if (retryTimer !== null) timers.clearTimeout(retryTimer);
    retryTimer = null;
  }

  function scheduleRetry() {
    cancelRetry();
    const delay = nextRetryDelay(attempt);
    attempt++;
    if (delay === null) return;
    retryTimer = timers.setTimeout(() => {
      retryTimer = null;
      void runSync();
    }, delay);
  }

  /** One `POST sync` of everything sendable. */
  async function sendOnce(): Promise<void> {
    const gen = generation;
    const ops = sendable(queue);
    if (ops.length === 0 || !online) return;
    // Stored as attempted before sending: an op id the server may have seen
    // is never reused for other content, even after a crash.
    queue = markAttempted(
      queue,
      ops.map((op) => op.opId),
    );
    sending = true;
    emit();
    try {
      await persistQueue();
      if (gen !== generation) return;
      const { results } = await api.sync({ body: { ops } });
      if (gen !== generation) return;
      queue = applyResults(queue, results.map(settledResult(ops)));
      unreachable = false;
      attempt = 0;
      cancelRetry();
      await persistQueue();
    } catch (caught) {
      if (gen !== generation) return;
      const err = toApiError(caught);
      if (err.status === 401) {
        again = false;
        deps.onUnauthorized?.();
        return;
      }
      if (err.status === 400 || err.code === "invalid") {
        // Find the ops that break the contract (written by an older app):
        // they fail alone, the rest goes again at once.
        const bad: SyncResult[] = [];
        for (const op of ops) {
          const checked = syncOpSchema.safeParse(op);
          if (!checked.success)
            bad.push({
              opId: op.opId,
              status: "rejected",
              reason: checked.error.issues[0]?.message ?? err.message,
            });
        }
        if (bad.length > 0) {
          queue = applyResults(queue, bad);
          await persistQueue();
          again = true;
          return;
        }
      }
      unreachable = true;
      again = false;
      scheduleRetry();
    } finally {
      if (gen === generation) {
        sending = false;
        emit();
      }
    }
  }

  /** Runs syncs until nothing new was asked for meanwhile; one at a time. */
  function runSync(): Promise<void> {
    if (!loaded) return Promise.resolve();
    if (inFlight) {
      again = true;
      return inFlight;
    }
    const gen = generation;
    let done = noop;
    const run = new Promise<void>((resolve) => {
      done = resolve;
    });
    inFlight = run;
    void (async () => {
      try {
        do {
          again = false;
          await sendOnce();
        } while (again && gen === generation);
      } finally {
        if (inFlight === run) inFlight = null;
        done();
      }
    })();
    return run;
  }

  function syncNow(): Promise<void> {
    cancelRetry();
    attempt = 0;
    return runSync();
  }

  function start(): Promise<void> {
    starting ??= (async () => {
      const gen = generation;
      const [storedCache, storedQueue] = await Promise.all([
        storage.loadCache().catch(() => null),
        storage.loadQueue().catch(() => emptyQueue()),
      ]);
      if (gen === generation) {
        cache = storedCache;
        queue = storedQueue;
      }
      loaded = true;
      emit();
    })();
    return starting;
  }

  async function mutate(
    change: (q: QueueState, ctx: QueueContext) => QueueState,
  ): Promise<void> {
    await start();
    const gen = generation;
    queue = change(queue, context());
    emit();
    await persistQueue();
    if (gen === generation && online) void syncNow();
  }

  function refresh(): Promise<void> {
    if (refreshing) return refreshing;
    const run = (async () => {
      await start();
      await syncNow();
      const gen = generation;
      const inCacheSoon = new Set(queue.sent.map((o) => o.op.opId));
      try {
        const bootstrap = await api.bootstrap();
        if (gen !== generation) return;
        cache = bootstrap;
        queue = forgetSent(queue, inCacheSoon);
        error = null;
        lastBootstrapAt = now().getTime();
        emit();
        await Promise.all([
          storage.saveCache(bootstrap).catch(noop),
          persistQueue(),
        ]);
      } catch (caught) {
        if (gen !== generation) return;
        const err = toApiError(caught);
        if (err.status === 401) deps.onUnauthorized?.();
        error = err;
        emit();
        throw err;
      }
    })().finally(() => {
      if (refreshing === run) refreshing = null;
    });
    refreshing = run;
    return run;
  }

  return {
    start,
    getLocal: () => local,
    getStatus: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    setOnline(next) {
      const was = online;
      online = next;
      emit();
      if (next && (!was || unreachable)) void syncNow();
    },

    async saveTransaction(id, body) {
      const checked = transactionUpsertSchema.safeParse(body);
      if (!checked.success)
        throw new ApiError(
          0,
          "invalid",
          checked.error.issues[0]?.message ?? ERROR_MESSAGES.server,
        );
      const queuedOffline = !online || unreachable;
      await mutate((q, ctx) => enqueueUpsert(q, id, checked.data, ctx));
      return { queuedOffline };
    },
    deleteTransaction: (id) => mutate((q, ctx) => enqueueDelete(q, id, ctx)),
    undoDelete: (id) => mutate((q, ctx) => undoDelete(q, id, ctx)),
    retryFailed: (id) => mutate((q, ctx) => retryFailed(q, id, ctx)),
    discardFailed: (id) => mutate((q, ctx) => discardFailed(q, id, ctx)),

    syncNow,
    refresh,

    onForeground() {
      const stale =
        now().getTime() - lastBootstrapAt > FOREGROUND_REFRESH_AFTER_MS;
      return stale && online ? refresh().catch(noop) : syncNow();
    },

    async clear() {
      generation++;
      cancelRetry();
      attempt = 0;
      sending = false;
      again = false;
      unreachable = false;
      inFlight = null;
      refreshing = null;
      cache = null;
      queue = emptyQueue();
      error = null;
      memo = null;
      lastBootstrapAt = 0;
      emit();
      await storage.clear().catch(noop);
    },

    dispose() {
      cancelRetry();
      listeners.clear();
    },
  };
}
