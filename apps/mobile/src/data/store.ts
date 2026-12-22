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
// - Due items (plan 2026-12-09): _Valider_ and _Pas ce mois-ci_ are queued
//   like transactions. Moving money and the undo of a skip already sent are
//   plan edits: online only (patterns.md § Offline and sync), written through
//   the API, then shown at once by patching the cached overrides until the
//   next bootstrap.
// - Pots (Phase 4 plan): _C’est fait_ is queued like a create (its transfer);
//   a pot-paid expense carries the id of its repay. Editing, deleting and
//   restoring a pending transfer, and correcting a balance online, go through
//   the API and patch the cache the same way. Offline, a corrected balance is
//   queued as an adjustment; _C’est le bon_ is online only.
// - Habits (Phase 6 plan, Decisions): _Terminer_ on the check-in and the
//   reminders are queued (`checkIn.done`, `settings.reminders`) and show at
//   once; a line given from the check-in's chips is a transaction upsert.
//   Every local save and every sync answer is told to `onChange`'s listeners
//   (the reminders reschedule on them).
import {
  type AccountCorrectResponse,
  type ApiClient,
  ApiError,
  accountCorrectRequestSchema,
  type BootstrapResponse,
  type Cents,
  type CloseRequest,
  type CloseResponse,
  checkInDoneRequestSchema,
  closeRequestSchema,
  DEVICE_MESSAGES,
  type DueSkipRequest,
  type DueValidateRequest,
  dueSkipRequestSchema,
  dueValidateRequestSchema,
  ERROR_MESSAGES,
  type Id,
  type IsoDate,
  type LineOverride,
  type MonthKey,
  type MonthSummary,
  newId as makeId,
  type PendingTransfer,
  type PlanMoveRequest,
  type PlanMoveResponse,
  type PreviousOverride,
  pendingTransferDoneSchema,
  pendingTransferPatchSchema,
  planMoveRequestSchema,
  type Reminders,
  type ReopenResponse,
  remindersSchema,
  SYNC_BATCH_MAX,
  type SyncResult,
  syncOpSchema,
  type Transaction,
  type TransactionUpsert,
  transactionUpsertSchema,
  weekOf,
} from "@pocket/shared";
import {
  QUEUED_AT_CLOSE,
  queuedAtCloseText,
  queuedAtReopenText,
  reopenedTransfers,
  withClose,
  withReopen,
} from "./close";
import {
  applyResults,
  discardFailed,
  dropLoneUpsert,
  dropSkips,
  enqueueCheckInDone,
  enqueueDelete,
  enqueueReminders,
  enqueueSkip,
  enqueueTransferDone,
  enqueueUpsert,
  enqueueValidate,
  failOps,
  forgetSent,
  markAttempted,
  mayHaveReached,
  type QueueContext,
  type QueuedOp,
  type QueueState,
  retryFailed,
  retryUnattached,
  sendable,
  skipState,
  undoDelete,
  unfailOps,
} from "./queue";
import { emptyQueue, type Storage } from "./storage";
import { deviceToday } from "./today";
import { applyQueue, type BalanceEngine, ENGINE, type LocalData } from "./view";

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
/** What changed the phone's data: a local save, or a sync answer or bootstrap. */
export type DataChangeCause = "save" | "sync";

/** A transaction as the upsert that would write it again (the check-in's chips, their undo). */
export function upsertOf(tx: Transaction): TransactionUpsert {
  return {
    type: tx.type,
    amount: tx.amount,
    date: tx.date,
    countsFor: tx.countsFor,
    accountId: tx.accountId,
    potId: tx.potId,
    toAccountId: tx.toAccountId,
    toPotId: tx.toPotId,
    lineId: tx.lineId,
    description: tx.description,
    // A cache from before the owner round has neither key.
    name: tx.name ?? null,
    emoji: tx.emoji ?? null,
    paidFromPotId: tx.paidFromPotId,
    tags: tx.tags,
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

/** The routes the store calls: sync and bootstrap, and the online-only plan writes and month fetch. */
export type StoreApi = Pick<
  ApiClient,
  | "sync"
  | "bootstrap"
  | "planMove"
  | "lineOverridesPut"
  | "lineOverridesDelete"
  | "monthSummary"
  | "transfersUpdate"
  | "transfersDelete"
  | "transfersRestore"
  | "accountsCorrect"
  | "closeMonth"
  | "reopenMonth"
>;

export type DataStoreDeps = {
  storage: Storage;
  api: StoreApi;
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
  /**
   * Told after each local save (`save`: a queued write, or an online write
   * shown in the cache) and each sync answer or bootstrap (`sync`). The
   * reminders reschedule on it (patterns.md § Notifications).
   */
  onChange(listener: (cause: DataChangeCause) => void): () => void;
  setOnline(online: boolean): void;
  saveTransaction(
    id: Id,
    body: TransactionUpsert,
  ): Promise<{ queuedOffline: boolean }>;
  deleteTransaction(id: Id): Promise<void>;
  undoDelete(id: Id): Promise<void>;
  /**
   * _Valider_ a due item: queued as the create of a new transaction (its id
   * is returned; undo is `deleteTransaction` / `undoDelete`). Throws an
   * `ApiError` `invalid` when the body breaks the contract.
   */
  validateDue(
    body: Omit<DueValidateRequest, "transactionId">,
  ): Promise<{ transactionId: Id; queuedOffline: boolean }>;
  /** _Pas ce mois-ci_: queued; `previous` is the month's override before it (null: none), for undo. */
  skipDue(
    body: DueSkipRequest,
  ): Promise<{ previous: Cents | null; queuedOffline: boolean }>;
  /**
   * Undo a skip: one still only on the phone leaves the queue; otherwise the
   * override is put back online (`previous`, or deleted when null). Throws
   * the network `ApiError` offline.
   */
  undoSkip(body: DueSkipRequest, previous: Cents | null): Promise<void>;
  /** _Prendre sur une autre ligne_, online only: throws the network `ApiError` offline, queuing nothing. */
  moveMoney(body: PlanMoveRequest): Promise<PlanMoveResponse>;
  /** Puts each override back as it was before a move (online only). */
  undoMove(previous: PreviousOverride[]): Promise<void>;
  /** A month's Home bundle from the server (online only: throws the network `ApiError` offline). */
  monthSummary(month: MonthKey): Promise<MonthSummary>;
  /**
   * _C’est fait_ on a pending transfer: queued (works offline) as the create
   * of its transfer, dated `date`. Undo is `deleteTransaction` of the
   * returned id (unsent: nothing is ever sent).
   */
  markTransferDone(
    pendingId: Id,
    date: IsoDate,
  ): Promise<{ transactionId: Id; queuedOffline: boolean }>;
  /** A pending transfer's amount (online only: throws the network `ApiError` offline). */
  updatePending(id: Id, amount: Cents): Promise<PendingTransfer>;
  /** _Supprimer_ on a pending transfer (online only); its expense counts in the month again. */
  deletePending(id: Id): Promise<PendingTransfer>;
  /** _Annuler_ after `deletePending` (online only). */
  restorePending(id: Id): Promise<PendingTransfer>;
  /**
   * _Corriger le solde_ (of the pot, with `potId`): online through the
   * route, which also sets _Vérifié le_; offline, the gap from the phone's
   * balance is queued as an adjustment dated `today`. The same balance
   * offline throws the network `ApiError` (_Disponible en ligne_). Online,
   * while an op that may have reached the server (no answer, a 5xx) moves
   * this balance, it throws the `server` `ApiError` and writes nothing.
   * `transactionId`: the adjustment, null when nothing was adjusted.
   */
  correctBalance(args: {
    accountId: Id;
    balance: Cents;
    potId?: Id;
    today: IsoDate;
  }): Promise<{ transactionId: Id | null; queuedOffline: boolean }>;
  /**
   * _Terminer_ on the check-in of the week holding `day`: queued (works
   * offline) as `checkIn.done` for its Monday; the week is done on the phone
   * at once. A week already done queues nothing.
   */
  markCheckInDone(day: IsoDate): Promise<{ queuedOffline: boolean }>;
  /**
   * A reminders change in _Réglages_ (only the fields given): applied on the
   * phone at once and queued; a second change replaces the one still
   * queued. Throws an `ApiError` `invalid` when the body breaks the contract.
   */
  setReminders(patch: Partial<Reminders>): Promise<{ queuedOffline: boolean }>;
  /**
   * A line given to an expense from the check-in's chips: queued as its
   * upsert with `lineId` (name, emoji and the rest kept). `previous` is the
   * upsert before, for `undoAssign`. Throws `not_found` for a transaction
   * the phone doesn't have.
   */
  assignLine(
    id: Id,
    lineId: Id,
  ): Promise<{ previous: TransactionUpsert; queuedOffline: boolean }>;
  /**
   * _Annuler_ after `assignLine`: an assignment still only on the phone
   * leaves the queue (nothing is sent); otherwise `previous` is queued.
   */
  undoAssign(id: Id, previous: TransactionUpsert): Promise<void>;
  /**
   * Closes the month (online only: throws the network `ApiError` offline,
   * _Disponible en ligne_). What is queued is sent first; the answer (the
   * close, its carries, its pending transfer) is in the cache at once.
   */
  closeMonth(month: MonthKey, body: CloseRequest): Promise<CloseResponse>;
  /** Reopens the month (online only, the queue sent first); its close's effects leave the cache at once. */
  reopenMonth(month: MonthKey): Promise<ReopenResponse>;
  isOnline(): boolean;
  /** _Réessayer_ on a failed row: its failed ops go again (storage is read and saved first, offline too). */
  retryFailed(id: Id): Promise<void>;
  discardFailed(id: Id): Promise<void>;
  /**
   * _Réessayer_ in the sync sheet: the failed ops on no transaction (a skip
   * failed by server errors, which no row shows) go again, then the queue is
   * sent. Resolves once that send is over.
   */
  retryUnattached(): Promise<void>;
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
  /** Stops immediately. Resolves once outstanding local storage operations settle. */
  dispose(): Promise<void>;
};

const noop = () => {};

function toApiError(error: unknown): ApiError {
  return error instanceof ApiError
    ? error
    : new ApiError(0, "network", ERROR_MESSAGES.network);
}

/** What an online-only call throws while the phone is offline. */
function offlineError(): ApiError {
  return new ApiError(0, "network", ERROR_MESSAGES.network);
}

/** A body checked against its contract, or the `ApiError` `invalid` with the French message. */
function checked<T>(
  result:
    | { success: true; data: T }
    | { success: false; error: { issues: { message: string }[] } },
): T {
  if (result.success) return result.data;
  throw new ApiError(
    0,
    "invalid",
    result.error.issues[0]?.message ?? ERROR_MESSAGES.invalid,
  );
}

/** Overrides with these set (by line and month), or removed where `amount` is null. */
function withOverrides(
  overrides: LineOverride[],
  changes: (LineOverride | (PreviousOverride & { amount: null }))[],
): LineOverride[] {
  let next = overrides;
  for (const change of changes) {
    const same = (o: LineOverride) =>
      o.lineId === change.lineId && o.month === change.month;
    next = next.filter((o) => !same(o));
    if (change.amount !== null) next = [...next, change as LineOverride];
  }
  return next;
}

/**
 * The cache with a pending transfer as the server answered it (an edit, a
 * delete or a restore): the row, its pot's owed back, and, for a `potRepay`,
 * whether its expense is paid from the pot (a deleted repay clears it).
 */
function withPending(
  cache: BootstrapResponse,
  row: PendingTransfer,
  engine: BalanceEngine,
): BootstrapResponse {
  const before = cache.pendingTransfers.find((p) => p.id === row.id);
  const pendingTransfers = before
    ? cache.pendingTransfers.map((p) => (p.id === row.id ? row : p))
    : [...cache.pendingTransfers, row];
  const starts = new Map(cache.accounts.map((a) => [a.id, a.startingDate]));
  const touched = new Set([before?.fromPotId, row.fromPotId]);
  const pots = cache.pots.map((pot) => {
    const start = starts.get(pot.accountId);
    if (!touched.has(pot.id) || start === undefined) return pot;
    const owed = (pending: PendingTransfer[]) =>
      engine.potBalance(pot, [], pending, start).owedBack;
    const delta = owed(pendingTransfers) - owed(cache.pendingTransfers);
    return delta === 0 ? pot : { ...pot, owedBack: pot.owedBack + delta };
  });
  const source = row.kind === "potRepay" ? row.sourceTransactionId : null;
  const transactions =
    source === null
      ? cache.transactions
      : cache.transactions.map((t) =>
          t.id === source
            ? { ...t, paidFromPotId: row.deletedAt ? null : row.fromPotId }
            : t,
        );
  return { ...cache, pendingTransfers, pots, transactions };
}

/**
 * The cache with a correction the route answered: its adjustment (if any),
 * which moves the account (and the pot) by its amount, and _Vérifié le_.
 * The account's balance is moved rather than replaced: the server's may
 * already count ops the phone still applies on top of the cache.
 */
function withCorrection(
  cache: BootstrapResponse,
  answer: AccountCorrectResponse,
  potId: Id | null,
): BootstrapResponse {
  const tx = answer.transaction;
  const gap = tx?.amount ?? 0;
  return {
    ...cache,
    accounts: cache.accounts.map((a) =>
      a.id === answer.account.id
        ? {
            ...a,
            checkedOn: answer.account.checkedOn,
            balance: a.balance + gap,
          }
        : a,
    ),
    pots:
      potId === null || gap === 0
        ? cache.pots
        : cache.pots.map((p) =>
            p.id === potId ? { ...p, balance: p.balance + gap } : p,
          ),
    transactions: tx
      ? [...cache.transactions.filter((t) => t.id !== tx.id), tx]
      : cache.transactions,
  };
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

  // Once disposed, no continuation can start more local work. Wait for
  // storage already handed off (reads can write quarantine rows too), never
  // for a network response.
  let disposed = false;
  const pending = new Set<Promise<unknown>>();
  function track<T>(operation: Promise<T>): Promise<T> {
    pending.add(operation);
    const settled = () => pending.delete(operation);
    void operation.then(settled, settled);
    return operation;
  }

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
  const changeListeners = new Set<(cause: DataChangeCause) => void>();
  /**
   * Runs inside the store's own critical sections (before the queue is
   * stored, inside the sync's try, before a bootstrap is stored), so a
   * listener that throws must not reach them: each runs on its own, and its
   * error is only logged.
   */
  function changed(cause: DataChangeCause) {
    if (disposed) return;
    for (const listener of changeListeners) {
      try {
        listener(cause);
      } catch (e) {
        console.warn("onChange listener failed", e);
      }
    }
  }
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
        data = applyQueue(cache, queue, engine, deviceToday(now()));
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
    if (disposed) return;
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
    if (disposed) return Promise.resolve(false);
    if (queueLoaded) return Promise.resolve(true);
    loadingQueue ??= track(storage.loadQueue())
      .then(
        async (stored) => {
          if (disposed) return false;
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
          if (storage.unreadableCount)
            unreadable = await track(storage.unreadableCount()).catch(() => 0);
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
    if (!(await ensureQueue()) || disposed) return false;
    // The ops failed by storage are stored as they were, in the same save.
    const unfail = new Set(storageFailed);
    const saved = await track(
      storage.saveQueue(
        unfail.size > 0 ? unfailOps(queue, unfail, STORAGE_FAILURE) : queue,
      ),
    ).then(
      () => true,
      () => false,
    );
    if (disposed) return false;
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
    if (disposed) return;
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
    if (disposed) return;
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
      if (disposed) return;
      const { results } = await api.sync({ body: { ops } });
      if (disposed) return;
      queue = applyResults(queue, results.map(settledResult));
      unreachable = false;
      serverErrors = 0;
      attempt = 0;
      cancelRetry();
      await persistQueue();
      emit();
      changed("sync");
      // More than one batch's worth: the next goes at once.
      const sentNow = new Set(opIds);
      if (
        results.length > 0 &&
        sendable(queue).some((op) => !sentNow.has(op.opId))
      )
        again = true;
    } catch (caught) {
      if (disposed) return;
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
    if (disposed || !loaded) return Promise.resolve();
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
    if (disposed) return Promise.resolve();
    starting ??= (async () => {
      const [storedCache] = await Promise.all([
        track(storage.loadCache()).catch(() => null),
        ensureQueue(),
      ]);
      if (disposed) return;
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
    if (disposed) return;
    queue = change(queue, context());
    emit();
    changed("save");
    await persistQueue();
    if (online) void syncNow();
  }

  function refresh(): Promise<void> {
    if (disposed) return Promise.resolve();
    if (refreshing) return refreshing;
    const run = (async () => {
      await start();
      await syncNow();
      bootstrapping = true;
      // A send that started meanwhile ends before the bootstrap is asked for.
      while (inFlight) await inFlight;
      if (disposed) return;
      const inCacheSoon = new Set(queue.sent.map((o) => o.op.opId));
      try {
        const bootstrap = await api.bootstrap();
        if (disposed) return;
        cache = bootstrap;
        fetchedThisSession = true;
        queue = forgetSent(queue, inCacheSoon);
        error = null;
        lastBootstrapAt = now().getTime();
        emit();
        changed("sync");
        await Promise.all([saveCache(bootstrap).catch(noop), persistQueue()]);
      } catch (caught) {
        if (disposed) return;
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

  const isOnline = () => online && !unreachable;

  function saveCache(value: BootstrapResponse) {
    return disposed ? Promise.resolve() : track(storage.saveCache(value));
  }

  /**
   * After an online plan write: shows its overrides at once by patching the
   * cache (kept for the next launch), then fetches a bootstrap. One already
   * on its way may predate the write, so the fetch waits for it and goes
   * again.
   */
  async function patchCache(
    change: (cached: BootstrapResponse) => BootstrapResponse,
  ): Promise<void> {
    if (disposed) return;
    if (cache) {
      cache = change(cache);
      emit();
      changed("save");
      await saveCache(cache).catch(noop);
    }
    const running = refreshing;
    void (running ? running.catch(noop).then(refresh) : refresh()).catch(noop);
  }

  function patchOverrides(
    changes: Parameters<typeof withOverrides>[1],
  ): Promise<void> {
    return patchCache((c) => ({
      ...c,
      overrides: withOverrides(c.overrides, changes),
    }));
  }

  /**
   * These acknowledged ops into the cache, as the server has them, and out of
   * `sent`: a later write the server made over them (a route's answer) is then
   * not redone by replaying them. The cache is stored before the queue: a
   * crash between the two replays them on a cache that has them, which
   * changes nothing. A cache that fails to save keeps them in `sent` too.
   */
  async function foldSent(opIds: ReadonlySet<Id>): Promise<void> {
    const ops = queue.sent.filter((o) => opIds.has(o.op.opId));
    if (!cache || ops.length === 0) return;
    const {
      delivery: _delivery,
      failures: _failures,
      ...folded
    } = applyQueue(
      cache,
      { pending: [], sent: ops, parked: null },
      engine,
      deviceToday(now()),
    );
    cache = folded;
    const saved = await saveCache(folded).then(
      () => true,
      () => false,
    );
    // Not stored: the ops stay in `sent` and replay onto the stored cache.
    if (saved) queue = forgetSent(queue, opIds);
    emit();
    if (saved) await persistQueue();
  }

  /**
   * An online write to a pending transfer: what is queued lands first (the
   * row may be the queue's), then the answer patches the cache. The ops
   * acknowledged before the route ran are folded into the cache first: the
   * answer is over them, and an expense's upsert replayed on top would
   * rebuild the repay the route just edited or deleted.
   */
  async function writePending(
    call: () => Promise<{ pendingTransfer: PendingTransfer }>,
  ): Promise<PendingTransfer> {
    await start();
    if (!isOnline()) throw offlineError();
    await syncNow();
    const landed = new Set(queue.sent.map((o) => o.op.opId));
    if (disposed) throw offlineError();
    const { pendingTransfer } = await call();
    await foldSent(landed);
    await patchCache((c) => withPending(c, pendingTransfer, engine ?? ENGINE));
    return pendingTransfer;
  }

  /**
   * A close or a reopen: online only; what is queued lands first (so the
   * close counts it), the ops acknowledged before the route ran are folded
   * into the cache, then the answer patches it.
   */
  async function writeClose<T>(
    call: () => Promise<T>,
    patch: (cached: BootstrapResponse, answer: T) => BootstrapResponse,
    refused: (unsent: number) => string,
  ): Promise<T> {
    await start();
    if (!isOnline()) throw offlineError();
    await syncNow();
    if (!isOnline()) throw offlineError();
    // The close must count every queued op: one still unsent (a 5xx, a
    // rejected op) refuses it.
    if (queue.pending.length > 0)
      throw new ApiError(0, QUEUED_AT_CLOSE, refused(queue.pending.length));
    const landed = new Set(queue.sent.map((o) => o.op.opId));
    const answer = await call();
    await foldSent(landed);
    await patchCache((c) => patch(c, answer));
    return answer;
  }

  /**
   * What the ops that never reached the server (never sent, or refused) move
   * this account's balance, or this pot's, by on the phone: its balance with
   * the whole queue − with what the server has. Null when an op that may have
   * reached it (sent with no answer, a 5xx: it may have committed) moves that
   * balance: the server's balance is then unknown.
   */
  function queuedShift(accountId: Id, potId: Id | null): number | null {
    const data = computeLocal().data;
    const cached = cache;
    if (!cached || !data) return 0;
    const balanceIn = (d: LocalData) =>
      potId === null
        ? d.accounts.find((a) => a.id === accountId)?.balance
        : d.pots.find((p) => p.id === potId)?.balance;
    const withOps = (ops: QueuedOp[]) =>
      balanceIn(
        applyQueue(
          cached,
          { pending: ops, sent: queue.sent, parked: null },
          engine,
        ),
      );
    const server = withOps([]);
    const maybe = [...queue.pending, ...(queue.parked?.ops ?? [])].filter(
      mayHaveReached,
    );
    // Each alone and all together: either may move it.
    if (
      maybe.length > 0 &&
      [...maybe.map((o) => [o]), maybe].some((ops) => withOps(ops) !== server)
    )
      return null;
    const phone = balanceIn(data);
    return phone === undefined || server === undefined ? 0 : phone - server;
  }

  /**
   * The id of the `potRepay` a pot-paid expense names: its live row's (the
   * server's, or the queue's), else a new one.
   */
  function repayIdFor(id: Id): Id {
    const data = computeLocal().data;
    const row = data?.pendingTransfers.find(
      (p) =>
        p.kind === "potRepay" &&
        p.sourceTransactionId === id &&
        p.deletedAt === null,
    );
    return row?.id ?? newId();
  }

  /** Each override back to `amount` (PUT), or deleted when null (DELETE; already gone is fine). */
  async function restoreOverrides(previous: PreviousOverride[]) {
    const done: Parameters<typeof withOverrides>[1] = [];
    for (const p of previous) {
      if (disposed) throw offlineError();
      const params = { id: p.lineId, month: p.month };
      if (p.amount === null) {
        await api.lineOverridesDelete({ params }).catch((error: unknown) => {
          if (!(error instanceof ApiError && error.code === "not_found"))
            throw error;
        });
        done.push({ ...p, amount: null });
      } else {
        done.push(
          await api.lineOverridesPut({ params, body: { amount: p.amount } }),
        );
      }
    }
    return done;
  }

  return {
    start,
    getLocal: () => local,
    getStatus: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onChange(listener) {
      changeListeners.add(listener);
      return () => {
        changeListeners.delete(listener);
      };
    },

    setOnline(next) {
      if (disposed) return;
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
      let valid = checked.data;
      // A pot payment names its repay, so a replay and the phone's copy agree.
      if (
        valid.type === "expense" &&
        valid.paidFromPotId !== null &&
        valid.pendingTransferId === undefined
      ) {
        await start();
        valid = { ...valid, pendingTransferId: repayIdFor(id) };
      }
      await mutate((q, ctx) => enqueueUpsert(q, id, valid, ctx));
      return { queuedOffline };
    },
    async validateDue(body) {
      const transactionId = newId();
      const valid = checked(
        dueValidateRequestSchema.safeParse({ ...body, transactionId }),
      );
      const queuedOffline = !isOnline();
      await mutate((q, ctx) =>
        enqueueValidate(q, { ...valid, transactionId }, ctx),
      );
      return { transactionId, queuedOffline };
    },

    async skipDue(body) {
      const valid = checked(dueSkipRequestSchema.safeParse(body));
      await start();
      // The server's override before the skip: the cache has it.
      const previous =
        cache?.overrides.find(
          (o) => o.lineId === valid.lineId && o.month === valid.month,
        )?.amount ?? null;
      const queuedOffline = !isOnline();
      await mutate((q, ctx) => enqueueSkip(q, valid, ctx));
      return { previous, queuedOffline };
    },

    async undoSkip(body, previous) {
      await start();
      if (skipState(queue, body) === "unsent") {
        await mutate((q) => dropSkips(q, body));
        return;
      }
      if (!isOnline()) throw offlineError();
      // A skip on its way lands first, so the restore comes after it.
      await syncNow();
      const done = await restoreOverrides([
        { lineId: body.lineId, month: body.month, amount: previous },
      ]);
      queue = dropSkips(queue, body);
      emit();
      await persistQueue();
      await patchOverrides(done);
    },

    async moveMoney(body) {
      const valid = checked(planMoveRequestSchema.safeParse(body));
      await start();
      if (!isOnline()) throw offlineError();
      const answer = await api.planMove({ body: valid });
      await patchOverrides(answer.overrides);
      return answer;
    },

    async undoMove(previous) {
      await start();
      if (!isOnline()) throw offlineError();
      await patchOverrides(await restoreOverrides(previous));
    },

    async monthSummary(month) {
      if (!isOnline()) throw offlineError();
      return api.monthSummary({ params: { month } });
    },

    async markTransferDone(pendingId, date) {
      const transactionId = newId();
      const body = checked(
        pendingTransferDoneSchema.safeParse({ date, transactionId }),
      );
      const queuedOffline = !isOnline();
      await mutate((q, ctx) =>
        enqueueTransferDone(q, pendingId, { ...body, transactionId }, ctx),
      );
      return { transactionId, queuedOffline };
    },

    updatePending(id, amount) {
      const body = checked(pendingTransferPatchSchema.safeParse({ amount }));
      return writePending(() => api.transfersUpdate({ params: { id }, body }));
    },
    deletePending: (id) =>
      writePending(() => api.transfersDelete({ params: { id } })),
    restorePending: (id) =>
      writePending(() => api.transfersRestore({ params: { id } })),

    async correctBalance({ accountId, balance, potId, today }) {
      const body = checked(
        accountCorrectRequestSchema.safeParse(
          potId === undefined ? { balance } : { balance, potId },
        ),
      );
      await start();
      if (isOnline()) {
        // The route takes the gap from the server's balance; the bank's was
        // typed against the phone's. What is queued lands first, and what
        // never reached the server (an op refused) is taken off the typed
        // balance, so the adjustment is the one the phone shows. An op on
        // this balance that may have reached it (no answer, a 5xx) leaves the
        // server's balance unknown: refused, nothing written.
        await syncNow();
        if (disposed) throw offlineError();
        const shift = queuedShift(accountId, potId ?? null);
        if (shift === null)
          throw new ApiError(0, "server", ERROR_MESSAGES.server);
        const answer = await api.accountsCorrect({
          params: { id: accountId },
          body: shift === 0 ? body : { ...body, balance: body.balance - shift },
        });
        await patchCache((c) => withCorrection(c, answer, potId ?? null));
        return {
          transactionId: answer.transaction?.id ?? null,
          queuedOffline: false,
        };
      }
      const data = computeLocal().data;
      const account = data?.accounts.find((a) => a.id === accountId);
      const pot =
        potId === undefined
          ? undefined
          : data?.pots.find((p) => p.id === potId && p.accountId === accountId);
      if (!account || (potId !== undefined && !pot))
        throw new ApiError(404, "not_found", ERROR_MESSAGES.not_found);
      const gap = balance - (pot ? pot.balance : account.balance);
      // _C’est le bon_ writes only _Vérifié le_: the route's job.
      if (gap === 0) throw offlineError();
      const transactionId = newId();
      // Balances count from the account's starting date (as the route).
      const startsLater = account.startingDate > today;
      const upsert = checked(
        transactionUpsertSchema.safeParse({
          type: "adjustment",
          amount: gap,
          date: startsLater ? account.startingDate : today,
          countsFor: null,
          accountId,
          potId: potId ?? null,
          toAccountId: null,
          toPotId: null,
          lineId: null,
          description: null,
          name: null,
          emoji: null,
          paidFromPotId: null,
          tags: [],
        }),
      );
      await mutate((q, ctx) => enqueueUpsert(q, transactionId, upsert, ctx));
      return { transactionId, queuedOffline: true };
    },

    closeMonth(month, body) {
      const request = checked(closeRequestSchema.safeParse(body));
      const balances = engine ?? ENGINE;
      return writeClose(
        () => api.closeMonth({ params: { month }, body: request }),
        (c, answer) => {
          const closed = withClose(c, answer);
          return answer.pendingTransfer
            ? withPending(closed, answer.pendingTransfer, balances)
            : closed;
        },
        queuedAtCloseText,
      );
    },

    reopenMonth(month) {
      const balances = engine ?? ENGINE;
      return writeClose(
        () => api.reopenMonth({ params: { month } }),
        (c, { close }) =>
          reopenedTransfers(c, close).reduce(
            (next, row) => withPending(next, row, balances),
            withReopen(c, close),
          ),
        queuedAtReopenText,
      );
    },

    async markCheckInDone(day) {
      const { week } = checked(
        checkInDoneRequestSchema.safeParse({ week: weekOf(day).start }),
      );
      await start();
      const queuedOffline = !isOnline();
      const done = computeLocal().data?.checkIns.some((c) => c.week === week);
      if (!done) await mutate((q, ctx) => enqueueCheckInDone(q, week, ctx));
      return { queuedOffline };
    },

    async setReminders(patch) {
      const valid = checked(remindersSchema.partial().safeParse(patch));
      const queuedOffline = !isOnline();
      if (Object.keys(valid).length > 0)
        await mutate((q, ctx) => enqueueReminders(q, valid, ctx));
      return { queuedOffline };
    },

    async assignLine(id, lineId) {
      await start();
      const tx = computeLocal().data?.transactions.find(
        (t) => t.id === id && t.deletedAt === null,
      );
      if (!tx) throw new ApiError(404, "not_found", ERROR_MESSAGES.not_found);
      const previous = upsertOf(tx);
      const { queuedOffline } = await this.saveTransaction(id, {
        ...previous,
        lineId,
      });
      return { previous, queuedOffline };
    },

    async undoAssign(id, previous) {
      await start();
      // Dropping the assignment shows the cached row: only when that is
      // the row as it was before it (no other edit queued with it).
      const cached = cache?.transactions.find((t) => t.id === id);
      const asBefore =
        cached !== undefined &&
        JSON.stringify(upsertOf(cached)) === JSON.stringify(previous);
      const dropped = asBefore ? dropLoneUpsert(queue, id, context()) : null;
      if (dropped) {
        await mutate(() => dropped);
        return;
      }
      await this.saveTransaction(id, previous);
    },

    isOnline,

    deleteTransaction: (id) => mutate((q, ctx) => enqueueDelete(q, id, ctx)),
    undoDelete: (id) => mutate((q, ctx) => undoDelete(q, id, ctx)),
    retryFailed: (id) => mutate((q, ctx) => retryFailed(q, id, ctx)),
    discardFailed: (id) => mutate((q, ctx) => discardFailed(q, id, ctx)),
    async retryUnattached() {
      await start();
      queue = retryUnattached(queue, context());
      emit();
      await persistQueue();
      await syncNow();
    },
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

    async dispose() {
      disposed = true;
      online = false;
      cache = null;
      memo = null;
      queue = emptyQueue();
      local = { data: null, loading: false, error: null };
      status = { state: "offline", queued: 0, failed: 0 };
      cancelRetry();
      listeners.clear();
      changeListeners.clear();
      await Promise.allSettled(pending);
    },
  };
}
