// The phone's sync through the relay (local-first Task MS2; design §7.2,
// §8): push the outbox, then pull every page after the cursor, over the
// local store. The queue's triggers and backoff carry over (Phase 2–4):
// after a save, the network coming back, the app coming to the
// foreground, launch and pull to refresh; after a failure, 5 s, 30 s, 2 min,
// then wait for a trigger. Nothing is ever dropped: the outbox stays until
// the relay has each row, the cursor moves only with a page's rows.
//
// - `clock_skew`: the server's time (the error's body, else the `Date`
//   header) gives the clock offset (`setClockOffset`, which also restamps
//   rows written while the clock was ahead); the sync is tried again once.
// - `sync_off`: Cloud Sync was turned off elsewhere. Nothing more is pushed
//   until sync is on again (`setSyncMode("cloud")`); the unsent changes stay
//   and are counted for local-only's screens (`onSyncOff`).
// - `local` (this phone is the data home): nothing goes to the relay, which
//   refuses every push then; tombstone data is wiped as local-only.
// - `unauthorized`: the session expired; local work goes on, the outbox
//   waits for a new sign-in (`sessionRestored`).
// - After every complete pull, tombstone data older than 30 days is wiped
//   (once a day), only when caught up (the store checks). "Today" is read on
//   the corrected clock (device time + the store's offset), never on the
//   device's own: a phone set to 2030 would wipe a tombstone made a minute
//   ago. Before the wipe, the relay's last `Date` (from any answer, with when
//   it came) corrects the offset when the corrected clock is more than
//   `MAX_CLOCK_AHEAD_MS` off: with nothing to push no `clock_skew` comes,
//   and in `local` nothing is pushed at all. Each pulled page's `Date` is
//   checked the same way before its rows land, so the store's "today" (its
//   commands, the automatic entries after a pull) is the relay's (R4). A changed offset forgets the
//   last pull (the store), so that wipe waits for the next complete pull.
//   On a phone that has a since-boot clock, each check anchors the store's
//   clock to it instead (`anchorClock`): the corrected clock then holds
//   offline, whatever the wall clock says (G-5).

import type { LocalStore } from "@pocket/shared";
import {
  ApiError,
  type IsoDate,
  type IsoDateTime,
  MAX_CLOCK_AHEAD_MS,
  PullSession,
  pushBatch,
  relayTime,
  type SealedRow,
  SYNC_BATCH_MAX,
  type SyncMode,
} from "@pocket/shared";
import { deviceToday } from "../today";

export type { SyncMode } from "@pocket/shared";

/** The relay's two routes, rows as the store keeps them (relay.ts converts the wire). */
export type RelayApi = {
  pull(
    after: number,
    receipt?: string,
  ): Promise<{
    receipt?: string;
    replay?: true;
    records: SealedRow[];
    seq: number;
    more: boolean;
    /** The Pocket's newest seq as the page was read (an older relay leaves it out). */
    head?: number;
  }>;
  /** Confirm the final cursor only after its local commit. */
  confirmPull?(after: number, receipt?: string): Promise<void>;
  push(
    rows: SealedRow[],
    /** Of the key that sealed them (`LocalStore.relayProof`). */
    proof: string,
    active?: () => boolean,
    receipt?: string,
  ): Promise<{
    receipt?: string;
    seq: number;
    superseded: { slot: Uint8Array; hlc: string }[];
  }>;
};

/** The part of the store the runner drives. */
export type SyncStore = Pick<
  LocalStore,
  | "pending"
  | "acknowledge"
  | "applyPulled"
  | "setClockOffset"
  | "anchorClock"
  | "wipeTombstoneData"
  | "cursor"
  | "quarantineCount"
  | "doubtedDate"
  | "toSend"
  | "meta"
  | "firstPullDone"
  | "relayProof"
  | "subscribe"
>;

/**
 * `idle`: nothing to say. `sending`: a sync is running. `offline`: no
 * connection, or the relay can't be reached. `failed`: the relay refused
 * (a server error, a clock it still refuses, a stale key epoch); the
 * backoff tries again. `expired`: the session ended; the outbox waits.
 * `syncOff`: Cloud Sync was turned off elsewhere; nothing more is sent.
 * `local`: this phone is the data home; there is nothing to send.
 */
export type RelaySyncState =
  | "idle"
  | "sending"
  | "offline"
  | "failed"
  | "expired"
  | "syncOff"
  | "local";

export type RelaySyncStatus = {
  state: RelaySyncState;
  /** Records changed here and not yet on the relay. */
  outbox: number;
  /** Rows kept but not readable by this version of Pocket. */
  quarantine: number;
  /** The relay's day, when it is too far from this phone's to be used (`LocalStore.doubtedDate`). */
  relayDate?: IsoDate | null;
  /** The last complete pull (_Synchronisé à [heure]_), or null. */
  lastSyncedAt: IsoDateTime | null;
  /** The relay's refusal while `failed` (its code), else null. */
  error: string | null;
  /**
   * This copy has pulled to the end once (`LocalStore.firstPullDone`, kept
   * across a clock correction): what it holds is the Pocket, not half of
   * it. Absent: not known (no store).
   */
  pulled?: boolean;
  /**
   * How far the running pull is, 0 to 1 (below 1), when the relay says how
   * much there is (`head`) and more than a page is left; else null. The
   * first sync's bar after a pairing.
   */
  progress?: number | null;
};

type Timers = {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

export type SyncRunnerDeps = {
  store: SyncStore;
  relay: RelayApi;
  /** How many rows wait in the outbox (the adapter's count). */
  outboxCount: () => Promise<number>;
  /** The Pocket's mode as last known (`GET me`, or this device's own choice). */
  syncMode: () => SyncMode;
  /**
   * The civil date in Europe/Paris at a corrected wall-clock time, ms
   * (default: `deviceToday` at that time, pinned in a development build).
   */
  todayAt?: (wallMs: number) => IsoDate;
  /** The device's wall clock, ms (uncorrected). */
  now: () => number;
  /**
   * The `Date` header of the relay's last answer and when it came, on
   * `monoNow`'s clock: a `clock_skew` with no time in its body, and the
   * check before a wipe.
   */
  lastServerDate?: () => { date: string; receivedAtMs: number } | null;
  /**
   * A monotonic clock, ms, that counts through deep sleep (the phone's
   * since-boot clock; `performance.now` stops there): how long ago the
   * `Date` header came, so a phone clock changed since can't hide the skew.
   * Defaults to `now`.
   */
  monoNow?: () => number;
  /** Sync turned off elsewhere, with this many unsent records. */
  onSyncOff?: (unsent: number) => void;
  /**
   * Before anything of a sync: this phone's key shown to the relay
   * (keys/claim.ts). Rejecting, the sync ends there with its error.
   */
  beforeSync?: () => Promise<unknown>;
  /** The relay answered 401: the session must be renewed. */
  /** A 401: `unauthorized` (the session expired) or `device_revoked` (this phone was removed). */
  onUnauthorized?: (code: string) => void;
  timers?: Timers;
  /** At most this many rows per push (`SYNC_BATCH_MAX`, 100). */
  batchMax?: number;
  /**
   * The push waits (the pull still runs): a new Pocket's first envelope
   * isn't on the relay yet, or was refused because another device made the
   * Pocket's key meanwhile. Rows sealed with a key no other device has
   * must never reach the relay (they'd go to its quarantine there).
   */
  holdPush?: () => boolean;
};

export type SyncRunner = {
  /** Subscribes to the store's saves and runs the launch sync. */
  start(): void;
  stop(): void;
  setOnline(online: boolean): void;
  onForeground(): Promise<void>;
  /** A trigger: sync now (the backoff starts over). Never rejects. */
  syncNow(): Promise<void>;
  /** Pull to refresh: a sync that rejects with the `ApiError` when it fails. */
  refresh(): Promise<void>;
  /** The mode changed (local-only, or `GET me`): `cloud` lifts a `sync_off`. */
  setSyncMode(mode: SyncMode): void;
  /** A new session after `expired`: the outbox goes. */
  sessionRestored(): void;
  getStatus(): RelaySyncStatus;
  subscribe(listener: () => void): () => void;
  /** Resolves once no sync runs and no trigger waits (tests, the emulator bench). */
  settled(): Promise<void>;
};

/** Waits before retry number `attempt` (0-based); null: wait for a trigger. */
const RETRY_DELAYS = [5_000, 30_000, 120_000];
/** Push rounds in one sync, so a writer that never stops can't hold it forever. */
const MAX_PUSH_ROUNDS = 50;

/** Refusals that the same sync, sent again, would only meet again. */
const WAITS: ReadonlySet<string> = new Set([
  "epoch_stale",
  "key_refused",
  "too_large",
]);

function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  return new ApiError(0, "network", "network");
}

export function createSyncRunner(deps: SyncRunnerDeps): SyncRunner {
  const { store, relay } = deps;
  const timers = deps.timers ?? (globalThis as unknown as Timers);
  const batchMax = deps.batchMax ?? SYNC_BATCH_MAX;
  const todayAt = deps.todayAt ?? ((ms: number) => deviceToday(new Date(ms)));

  let online = true;
  let mode: SyncMode = deps.syncMode();
  let off = false;
  let expired = false;
  let unreachable = false;
  let failure: ApiError | null = null;
  let syncing = false;
  let stopped = false;
  let outbox = 0;
  let progress: number | null = null;

  let running: Promise<void> | null = null;
  let again = false;
  /** The run already synced once more for what its own pull made ready. */
  let sentMore = false;
  let lastError: ApiError | null = null;
  let attempt = 0;
  let retryTimer: unknown = null;
  const tasks = new Set<Promise<unknown>>();
  const listeners = new Set<() => void>();
  let unsubscribe: (() => void) | null = null;

  const computeStatus = (): RelaySyncStatus => {
    const state: RelaySyncState = syncing
      ? "sending"
      : mode === "local"
        ? "local"
        : off
          ? "syncOff"
          : expired
            ? "expired"
            : !online || unreachable
              ? "offline"
              : failure
                ? "failed"
                : "idle";
    const doubted = mode === "local" ? null : store.doubtedDate;
    return {
      state,
      outbox,
      quarantine: store.quarantineCount,
      relayDate: doubted === null ? null : todayAt(doubted),
      lastSyncedAt: mode === "local" ? null : store.meta.lastPulledAt,
      error: state === "failed" ? (failure?.code ?? null) : null,
      pulled: store.firstPullDone,
      progress,
    };
  };
  let status = computeStatus();

  function emit() {
    const next = computeStatus();
    if (
      next.state === status.state &&
      next.outbox === status.outbox &&
      next.quarantine === status.quarantine &&
      next.relayDate === status.relayDate &&
      next.lastSyncedAt === status.lastSyncedAt &&
      next.error === status.error &&
      next.pulled === status.pulled &&
      next.progress === status.progress
    ) {
      return;
    }
    status = next;
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        // A screen's listener never breaks the sync.
      }
    }
  }

  function track<T>(p: Promise<T>): Promise<T> {
    tasks.add(p);
    p.finally(() => tasks.delete(p)).catch(() => {});
    return p;
  }

  async function recount(): Promise<number> {
    try {
      outbox = await deps.outboxCount();
    } catch {
      // The count waits for the next change.
    }
    return outbox;
  }

  function cancelRetry() {
    if (retryTimer !== null) timers.clearTimeout(retryTimer);
    retryTimer = null;
  }

  function scheduleRetry(serverError = false) {
    cancelRetry();
    // After 5 s, 30 s and 2 min an unreachable host waits for a new
    // trigger. A reachable server returning 5xx keeps the two-minute
    // cadence (states.md, sync runners). Client refusals stay bounded.
    const delay =
      RETRY_DELAYS[attempt] ?? (serverError ? RETRY_DELAYS.at(-1) : null);
    attempt++;
    if (delay == null || stopped) return;
    retryTimer = timers.setTimeout(() => {
      retryTimer = null;
      void track(run());
    }, delay);
  }

  const canSend = () =>
    !stopped && online && mode === "cloud" && !off && !expired;

  /** The server's time from a `clock_skew`, in ms, or null. */
  function serverMsOf(err: ApiError): number | null {
    if (err.serverTime) {
      const ms = Date.parse(err.serverTime);
      if (Number.isFinite(ms)) return ms;
    }
    return serverNow();
  }

  /** The server's time now, from its last `Date` and how long ago it came; or null. */
  function serverNow(): number | null {
    return relayTime(deps.lastServerDate?.(), deps.monoNow ?? deps.now);
  }

  /**
   * The store's clock on the relay's last `Date`: anchored where the phone
   * has a since-boot clock, else the offset when the corrected clock is far off.
   */
  async function checkClock(): Promise<void> {
    const server = serverNow();
    if (server === null) return;
    if (await store.anchorClock(server)) return;
    const wall = deps.now();
    const corrected = wall + store.meta.clockOffsetMs;
    // A date still in doubt is told each time: it may be settled now.
    if (
      !store.meta.clockDoubt &&
      Math.abs(corrected - server) <= MAX_CLOCK_AHEAD_MS
    )
      return;
    await store.setClockOffset(server - wall);
  }

  async function pushAll(): Promise<void> {
    for (let round = 0; round < MAX_PUSH_ROUNDS; round++) {
      if (!canSend() || deps.holdPush?.()) return;
      const rows = pushBatch(store.pending(batchMax));
      if (rows.length === 0) return;
      const answer = await relay.push(
        rows,
        store.relayProof,
        canSend,
        store.meta.pullReceipt ?? (store.cursor === 0 ? "initial" : undefined),
      );
      if (!canSend()) return;
      await store.acknowledge(
        rows.map((r) => r.slot),
        answer.superseded,
        answer.seq,
        answer.receipt,
      );
    }
    again = true;
  }

  /** After a page that left more: how far the pull is, from where it started to the relay's `head`. */
  function pulledTo(start: number, seq: number, head: number | undefined) {
    if (head === undefined || head <= start) return;
    progress = Math.min(0.99, Math.max(0, (seq - start) / (head - start)));
    emit();
  }

  async function pullAll(): Promise<void> {
    const start = store.cursor;
    const session = new PullSession(store);
    try {
      for (;;) {
        if (!canSend()) return;
        const after = session.after;
        const page = await relay.pull(after, session.receipt);
        if (!canSend()) return;
        // The page's own `Date` corrects the clock before its rows land: the
        // complete page tells the screens a pull is done (automatic entries
        // run then, on the store's corrected today), and a correction after
        // it would forget that pull (R4).
        await checkClock();
        if (!canSend()) return;
        const seq = page.seq;
        await session.apply(page);
        if (!page.more) {
          // Rows that waited for one the pull brought go now, once: what
          // still waits after that stays for a later sync.
          if (!sentMore && !deps.holdPush?.() && store.toSend > 0) {
            sentMore = true;
            again = true;
          }
          if ((seq > after || session.repairing) && canSend())
            await relay.confirmPull?.(seq, page.receipt);
          return;
        }
        pulledTo(session.repairing ? 0 : start, seq, page.head);
      }
    } finally {
      progress = null;
    }
  }

  async function wipeTombstones(localOnly: boolean): Promise<void> {
    try {
      await checkClock();
      const today = todayAt(deps.now() + store.meta.clockOffsetMs);
      if (store.meta.tombstonesWipedOn === today) return;
      await store.wipeTombstoneData(today, { localOnly });
    } catch {
      // Tried again after the next pull.
    }
  }

  /** One sync; the error it ended with, or null. */
  async function cycle(): Promise<ApiError | null> {
    cancelRetry();
    if (!online) {
      await recount();
      return null;
    }
    if (mode === "local") {
      await wipeTombstones(true);
      await recount();
      return null;
    }
    if (off || expired) {
      await recount();
      return null;
    }
    syncing = true;
    emit();
    let skewRetried = false;
    try {
      for (;;) {
        try {
          await deps.beforeSync?.();
          if (!canSend()) return null;
          await pushAll();
          await pullAll();
          break;
        } catch (e) {
          if (!canSend()) return null;
          const err = toApiError(e);
          const server =
            err.code === "clock_skew" && !skewRetried ? serverMsOf(err) : null;
          if (server === null) throw err;
          skewRetried = true;
          if (!(await store.anchorClock(server))) {
            await store.setClockOffset(server - deps.now());
          }
        }
      }
      if (!canSend()) return null;
      unreachable = false;
      failure = null;
      attempt = 0;
      await wipeTombstones(false);
      return null;
    } catch (e) {
      if (!canSend()) return null;
      // Headers can arrive before an HTTP error or a failed body. Apply
      // their Date before notifying the automatic-entry watcher.
      await checkClock().catch(() => undefined);
      if (!canSend()) return null;
      const err = toApiError(e);
      unreachable = err.status === 0;
      if (err.code === "sync_off") {
        off = true;
        const n = await recount();
        if (!stopped && off) deps.onSyncOff?.(n);
      } else if (
        err.code === "unauthorized" ||
        err.code === "device_revoked" ||
        // The session is another account's: nothing goes there, the outbox
        // stays for this Pocket's own.
        err.code === "wrong_pocket"
      ) {
        expired = true;
        deps.onUnauthorized?.(err.code);
      } else if (err.status === 0) {
        scheduleRetry();
      } else {
        failure = err;
        // These wait for a trigger, not for a timer: another key to get, no
        // room for the rows.
        if (!WAITS.has(err.code))
          scheduleRetry(err.status >= 500 && err.status < 600);
      }
      return err;
    } finally {
      // The response Date can arrive just before a disconnect. The body
      // and the page then get discarded, but not the time already known.
      if (!stopped && !online) await checkClock().catch(() => undefined);
      syncing = false;
      await recount();
      emit();
    }
  }

  /** Runs a sync, or marks one more after the running one. */
  function run(): Promise<void> {
    if (stopped) return Promise.resolve();
    if (running) {
      again = true;
      return running;
    }
    sentMore = false;
    running = (async () => {
      do {
        again = false;
        lastError = await cycle();
      } while (again && !stopped);
    })().finally(() => {
      running = null;
      emit();
    });
    return running;
  }

  /** A trigger: the backoff starts over. */
  function trigger(): Promise<void> {
    attempt = 0;
    return track(run());
  }

  return {
    start() {
      if (unsubscribe || stopped) return;
      unsubscribe = store.subscribe((_notes, _more, cause) => {
        void track(
          recount().then(() => {
            emit();
            // A clock correction's own changes wait for the next trigger.
            if (cause !== "clock" && store.toSend > 0 && canSend())
              return trigger();
          }),
        );
      });
      void trigger();
    },

    stop() {
      stopped = true;
      cancelRetry();
      unsubscribe?.();
      unsubscribe = null;
    },

    setOnline(next) {
      const was = online;
      online = next;
      if (!next) unreachable = false;
      emit();
      if (next && !was) void trigger();
    },

    onForeground() {
      return trigger();
    },

    syncNow() {
      return trigger();
    },

    async refresh() {
      await trigger();
      if (lastError) throw lastError;
    },

    setSyncMode(next) {
      mode = next;
      if (next === "cloud") off = false;
      emit();
      void trigger();
    },

    sessionRestored() {
      expired = false;
      emit();
      void trigger();
    },

    getStatus() {
      return status;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    async settled() {
      while (tasks.size > 0 || running) {
        await Promise.all([...tasks, running].map((p) => p?.catch(() => {})));
      }
    },
  };
}
