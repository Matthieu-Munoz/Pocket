// The phone's data store: the cache, the queue, and the sync runner
// (patterns.md § Offline and sync). No React and no Expo here: device.ts wires
// it to SQLite, the network and the app state, and tests drive it
// with a fake API, in-memory storage and hand-run timers.
//
// - Mutations change the queue at once, store it, then sync if online.
// - A sync sends the sendable ops in order, at most `SYNC_BATCH_MAX` per
//   `POST sync`, batch after batch. `ok` moves an op to `sent` (still applied
//   on top of the cache until a bootstrap has it), `rejected` marks it failed
//   with the reason, and the others go on.
// - A network failure keeps everything and retries after 5 s, 30 s, 2 min,
//   then waits for the next trigger (shown as offline). The server replays
//   results by op id, so a resent batch never duplicates.
// - An error the server answers (a 5xx, an unreadable answer) is not offline:
//   it shows as sending while it backs off 5 s, then 30 s, and the third in a
//   row fails that batch's ops (_Réessayer_ sends them again).
import {
  type ApiClient,
  ApiError,
  type BootstrapResponse,
  DEVICE_MESSAGES,
  ERROR_MESSAGES,
  type Id,
  newId as makeId,
  SYNC_BATCH_MAX,
  type SyncResult,
  syncOpSchema,
  type TransactionUpsert,
  transactionUpsertSchema,
} from "@pocket/shared";
import {
  applyResults,
  discardFailed,
  enqueueDelete,
  enqueueUpsert,
  failOps,
  forgetSent,
  markAttempted,
  type QueueContext,
  type QueuedOp,
  type QueueState,
  retryFailed,
  sendable,
  undoDelete,
  unfailOps,
} from "./queue";
import { emptyQueue, type Storage } from "./storage";
import { applyQueue, type BalanceEngine, type LocalData } from "./view";

const RETRY_DELAYS = [5_000, 30_000, 120_000];

/** Server errors in a row after which the batch's ops are failed. */
const SERVER_ERRORS_BEFORE_FAILING = 3;

/** Why an op is failed while the phone can't store its queue (09-content § Errors). */
export const STORAGE_FAILURE: string = DEVICE_MESSAGES.storage;

/** `reason` of the op kinds the server doesn't handle yet: not French, never shown. */
const UNSUPPORTED_REASON = "unsupported";

/** Wait before retry number `attempt` (0-based) after a network failure; null: wait for a trigger. */
export function nextRetryDelay(attempt: number): number | null {
  return RETRY_DELAYS[attempt] ?? null;
}

/** On foreground, a cache older than this is fetched again (otherwise only the queue is sent). */
export const FOREGROUND_REFRESH_AFTER_MS = 5 * 60_000;

export type SyncState = "idle" | "offline" | "sending" | "failed";
export type SyncStatus = {
  state: SyncState;
  queued: number;
  failed: number;
  /**
   * The phone can't read or store its queue (set only then). What was
   * queued meanwhile is failed with `STORAGE_FAILURE`; with the stored queue
   * still unread, the state is `failed` even with nothing to count.
   */
  storageTrouble?: boolean;
  /** Stored rows set aside as unreadable (set only when there are some). */
  unreadable?: number;
};

/** pocket-components § Sync status: _Sending (over 300ms)_. */
export const SENDING_SHOWN_AFTER_MS = 300;

/**
 * What the sync status shows: a send appears only once it has lasted
 * `SENDING_SHOWN_AFTER_MS`, so a quick save doesn't flicker the icon; until
 * then the state shown before the send stays. `sendingFor` is how long the
 * current send has run (ms), `previous` the status shown before it.
 */
export function shownSyncStatus(
  status: SyncStatus,
  previous: SyncStatus,
  sendingFor: number,
): SyncStatus {
  if (status.state !== "sending" || sendingFor >= SENDING_SHOWN_AFTER_MS)
    return status;
  return {
    ...status,
    state: previous.state === "sending" ? "idle" : previous.state,
  };
}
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
  /** _Réessayer_ on a failed row: its failed ops go again (storage is read and saved first, offline too). */
  retryFailed(id: Id): Promise<void>;
  discardFailed(id: Id): Promise<void>;
  /**
   * _Réessayer_ while `storageTrouble`: reads and stores the queue again,
   * offline too (the ops it had failed go back to queued), then sends if
   * online. Resolves either way; the status says whether it worked.
   */
  retryStorage(): Promise<void>;
  /** A trigger: send the queue now (backoff starts over). */
  syncNow(): Promise<void>;
  /** Sync, then fetch the bootstrap into the cache. Rejects with the `ApiError` if the fetch fails. */
  refresh(): Promise<void>;
  /** App back in the foreground: refresh if the cache is old and the phone online, else sync. */
  onForeground(): Promise<void>;
  dispose(): void;
};

const noop = () => {};

function toApiError(error: unknown): ApiError {
  return error instanceof ApiError
    ? error
    : new ApiError(0, "network", ERROR_MESSAGES.network);
}

/**
 * The server's answer as the queue keeps it: a rejection shows the server's
 * French reason, else the message for its code, else _La requête est
 * invalide._ (R35). What a
 * rejection means is read from `code` only (queue.ts: a `tx.delete` answered
 * `not_found` is done), never from the reason's wording.
 */
function settledResult(r: SyncResult): SyncResult {
  if (r.status === "ok") return { opId: r.opId, status: "ok" };
  const fromCode =
    r.code && r.code in ERROR_MESSAGES
      ? ERROR_MESSAGES[r.code as keyof typeof ERROR_MESSAGES]
      : undefined;
  const reason = r.reason === UNSUPPORTED_REASON ? undefined : r.reason;
  return { ...r, reason: reason || fromCode || ERROR_MESSAGES.invalid };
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
  /**
   * The stored queue has been read. Until it is, nothing saves the queue
   * (a save replaces the whole stored queue) and nothing is sent (the stored
   * ops go first); new ops wait in memory and each trigger reads again.
   */
  let queueLoaded = false;
  let loadingQueue: Promise<boolean> | null = null;
  /** The last read or write of the stored queue failed. */
  let storageTrouble = false;
  /** Ops failed by `markStorageFailures`: they go again once a save works. */
  const storageFailed = new Set<Id>();
  /** Rows the storage set aside as unreadable. */
  let unreadable = 0;
  /** A bootstrap arrived since launch: it has every op acknowledged before. */
  let fetchedThisSession = false;
  let starting: Promise<void> | null = null;
  let error: ApiError | null = null;
  let online = true;
  /** The last sync couldn't reach the server: shown as offline. */
  let unreachable = false;
  /** Server errors in a row; while it backs off after one, shown as sending. */
  let serverErrors = 0;
  let sending = false;
  let attempt = 0;
  let retryTimer: unknown = null;
  let inFlight: Promise<void> | null = null;
  let again = false;
  let refreshing: Promise<void> | null = null;
  /**
   * A bootstrap is on its way: nothing is sent until it lands. An op the
   * server acknowledged meanwhile may or may not be in it, and for a row
   * outside the cached months only its balance would show it: applied on
   * top, it would count twice.
   */
  let bootstrapping = false;
  let sendAfterBootstrap = false;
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
    const unread = storageTrouble && !queueLoaded;
    const state: SyncState = sending
      ? "sending"
      : failed > 0 || unread
        ? "failed"
        : !online || unreachable
          ? "offline"
          : serverErrors > 0 && queued > 0
            ? "sending"
            : "idle";
    const next: SyncStatus = { state, queued, failed };
    if (storageTrouble) next.storageTrouble = true;
    if (unreadable > 0) next.unreadable = unreadable;
    return next;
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
      nextStatus.failed !== status.failed ||
      nextStatus.storageTrouble !== status.storageTrouble ||
      nextStatus.unreadable !== status.unreadable
    )
      status = nextStatus;
    for (const listener of listeners) listener();
  }

  /** The queue can't be stored: what is queued shows as failed, with a reason. */
  function markStorageFailures() {
    storageTrouble = true;
    const ids = queue.pending
      .filter((o) => o.failure === null)
      .map((o) => o.op.opId);
    if (ids.length === 0) return;
    for (const id of ids) storageFailed.add(id);
    queue = failOps(queue, ids, STORAGE_FAILURE);
  }

  /** Reads the stored queue if it hasn't been yet; the ops made meanwhile go after it. */
  function ensureQueue(): Promise<boolean> {
    if (queueLoaded) return Promise.resolve(true);
    loadingQueue ??= storage
      .loadQueue()
      .then(
        async (stored) => {
          const known = new Set(
            [...stored.pending, ...stored.sent].map((o) => o.op.opId),
          );
          const fresh = (o: QueuedOp) => !known.has(o.op.opId);
          queue = {
            pending: [...stored.pending, ...queue.pending.filter(fresh)],
            // Acknowledged before launch: a bootstrap fetched since has them
            // (as refresh's `forgetSent`), so on top they'd count twice.
            sent: fetchedThisSession
              ? queue.sent.filter(fresh)
              : [...stored.sent, ...queue.sent.filter(fresh)],
            parked: queue.parked ?? stored.parked,
          };
          queueLoaded = true;
          unreadable = (await storage.unreadableCount?.().catch(() => 0)) ?? 0;
          return true;
        },
        () => {
          markStorageFailures();
          return false;
        },
      )
      .finally(() => {
        loadingQueue = null;
        emit();
      });
    return loadingQueue;
  }

  /**
   * Stores the queue; never over a stored queue that couldn't be read. False
   * when it isn't stored: what is queued is then failed (`STORAGE_FAILURE`),
   * and goes again by itself once a save works.
   */
  async function persistQueue(): Promise<boolean> {
    if (!(await ensureQueue())) return false;
    // The ops failed by storage are stored as they were, in the same save.
    const unfail = new Set(storageFailed);
    const saved = await storage
      .saveQueue(
        unfail.size > 0 ? unfailOps(queue, unfail, STORAGE_FAILURE) : queue,
      )
      .then(
        () => true,
        () => false,
      );
    if (!saved) {
      markStorageFailures();
      emit();
      return false;
    }
    const was = storageTrouble;
    storageTrouble = false;
    if (unfail.size > 0) {
      queue = unfailOps(queue, unfail, STORAGE_FAILURE);
      for (const id of unfail) storageFailed.delete(id);
    }
    if (was || unfail.size > 0) emit();
    return true;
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

  /** One `POST sync` of the next `SYNC_BATCH_MAX` sendable ops. */
  async function sendOnce(): Promise<void> {
    if (!online) return;
    // Storage in trouble (or the queue unread): read and store it first;
    // if it still fails, the backoff timer tries again.
    if ((storageTrouble || !queueLoaded) && !(await persistQueue())) {
      scheduleRetry();
      return;
    }
    if (bootstrapping) {
      sendAfterBootstrap = true;
      return;
    }
    const ops = sendable(queue).slice(0, SYNC_BATCH_MAX);
    if (ops.length === 0) return;
    const opIds = ops.map((op) => op.opId);
    // Stored as attempted before sending: an op id the server may have seen
    // is never reused for other content, even after a crash.
    queue = markAttempted(queue, opIds);
    sending = true;
    emit();
    try {
      // The mark not stored: a crash would lose it and reuse the op id.
      if (!(await persistQueue())) {
        scheduleRetry();
        return;
      }
      const { results } = await api.sync({ body: { ops } });
      queue = applyResults(queue, results.map(settledResult));
      unreachable = false;
      serverErrors = 0;
      attempt = 0;
      cancelRetry();
      await persistQueue();
      // More than one batch's worth: the next goes at once.
      const sentNow = new Set(opIds);
      if (
        results.length > 0 &&
        sendable(queue).some((op) => !sentNow.has(op.opId))
      )
        again = true;
    } catch (caught) {
      const err = toApiError(caught);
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
      again = false;
      if (!(err.status >= 500 || err.code === "bad_response")) {
        // Not reached, or refused as a whole (401, 403, 404, 429…): handled
        // as offline until a sync gets through; nothing is failed.
        unreachable = true;
        serverErrors = 0;
        scheduleRetry();
        return;
      }
      // The server answered with an error: it is there, just failing.
      unreachable = false;
      serverErrors++;
      if (serverErrors < SERVER_ERRORS_BEFORE_FAILING) {
        scheduleRetry();
        return;
      }
      serverErrors = 0;
      attempt = 0;
      cancelRetry();
      queue = failOps(queue, opIds, ERROR_MESSAGES.server);
      await persistQueue();
    } finally {
      sending = false;
      emit();
    }
  }

  /** Runs syncs until nothing new was asked for meanwhile; one at a time. */
  function runSync(): Promise<void> {
    if (!loaded) return Promise.resolve();
    if (inFlight) {
      again = true;
      return inFlight;
    }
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
        } while (again);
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
      const [storedCache] = await Promise.all([
        storage.loadCache().catch(() => null),
        ensureQueue(),
      ]);
      cache = storedCache;
      loaded = true;
      emit();
    })();
    return starting;
  }

  async function mutate(
    change: (q: QueueState, ctx: QueueContext) => QueueState,
  ): Promise<void> {
    await start();
    queue = change(queue, context());
    emit();
    await persistQueue();
    if (online) void syncNow();
  }

  function refresh(): Promise<void> {
    if (refreshing) return refreshing;
    const run = (async () => {
      await start();
      await syncNow();
      bootstrapping = true;
      // A send that started meanwhile ends before the bootstrap is asked for.
      while (inFlight) await inFlight;
      const inCacheSoon = new Set(queue.sent.map((o) => o.op.opId));
      try {
        const bootstrap = await api.bootstrap();
        cache = bootstrap;
        fetchedThisSession = true;
        queue = forgetSent(queue, inCacheSoon);
        error = null;
        lastBootstrapAt = now().getTime();
        emit();
        await Promise.all([
          storage.saveCache(bootstrap).catch(noop),
          persistQueue(),
        ]);
      } catch (caught) {
        const err = toApiError(caught);
        error = err;
        emit();
        throw err;
      }
    })().finally(() => {
      if (refreshing === run) refreshing = null;
      bootstrapping = false;
      if (sendAfterBootstrap) {
        sendAfterBootstrap = false;
        void runSync();
      }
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
          checked.error.issues[0]?.message ?? ERROR_MESSAGES.invalid,
        );
      const queuedOffline = !online || unreachable;
      await mutate((q, ctx) => enqueueUpsert(q, id, checked.data, ctx));
      return { queuedOffline };
    },
    deleteTransaction: (id) => mutate((q, ctx) => enqueueDelete(q, id, ctx)),
    undoDelete: (id) => mutate((q, ctx) => undoDelete(q, id, ctx)),
    retryFailed: (id) => mutate((q, ctx) => retryFailed(q, id, ctx)),
    discardFailed: (id) => mutate((q, ctx) => discardFailed(q, id, ctx)),
    async retryStorage() {
      await start();
      await persistQueue();
      if (online) void syncNow();
    },

    syncNow,
    refresh,

    onForeground() {
      const stale =
        now().getTime() - lastBootstrapAt > FOREGROUND_REFRESH_AFTER_MS;
      return stale && online ? refresh().catch(noop) : syncNow();
    },

    dispose() {
      cancelRetry();
      listeners.clear();
    },
  };
}
