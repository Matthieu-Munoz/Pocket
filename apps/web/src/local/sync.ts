// The web's sync runner (design §7.2; plan, Task WS1): only the leader tab
// runs one. A sync pushes the outbox (at most `SYNC_BATCH_MAX` rows a
// request), then pulls every page after the saved cursor, then wipes old
// tombstone data. An outbox longer than one sync's pushes is sent by a
// follow-up sync right after. The phone's rules carry over: triggers coalesce, failures
// retry after 5 s, 30 s, then every 2 min, and nothing in the outbox is ever
// dropped: a refused push leaves it for the next sync.
//
// "Today" for the tombstone wipe is read on the corrected clock (the wall
// clock plus the store's offset), never on the browser's own (R5): a browser
// set to 2030 would wipe the data of every tombstone at once, and a purged
// row beats every later version. As on the phone, the relay's last `Date`
// (`lastServerDate`) corrects the offset when the corrected clock is more
// than `MAX_CLOCK_AHEAD_MS` off: before each pulled page lands (so the
// store's commands and the complete pull use the relay's time) and before
// the wipe. With nothing to push no `clock_skew` comes to do it.
import {
  type ApiClient,
  ApiError,
  base64urlToBytes,
  bytesToBase64url,
  type IsoDate,
  type LocalStore,
  MAX_CLOCK_AHEAD_MS,
  type SealedRecordWire,
  type SealedRow,
  SYNC_BATCH_MAX,
} from "@pocket/shared";

/** The retry delays after one, two, three or more failures in a row. */
export const BACKOFF_MS = [5_000, 30_000, 120_000] as const;
/** Pushes in one sync at most, so a tab writing non-stop can't hold the pull back. */
const MAX_PUSHES = 50;
/** Pages in one sync at most (a relay that never says `more: false`). */
const MAX_PAGES = 10_000;

/**
 * - `idle`: the last sync went through (or none has run yet).
 * - `syncing`: one runs now.
 * - `offline`: the relay didn't answer; retried with the backoff.
 * - `off`: Cloud Sync is off for this Pocket (`sync_off`); the outbox stays.
 * - `signedOut`: the session is gone (401); nothing runs until sign-in.
 * - `failed`: refused for another reason (`error`); retried with the backoff.
 */
export type SyncState =
  | "idle"
  | "syncing"
  | "offline"
  | "off"
  | "signedOut"
  | "failed";

export type SyncStatus = {
  state: SyncState;
  /** The last sync that pushed everything and pulled to the end (this launch's). */
  lastSyncedAt: string | null;
  /**
   * The store's last complete pull (`StoreMeta.lastPulledAt`, kept across
   * launches): null while this copy has never pulled to the end, so what it
   * holds may be half the Pocket (`firstPullDone`).
   */
  lastPulledAt: string | null;
  /**
   * The store has pulled to the end once (`LocalStore.firstPullDone`): kept
   * across launches and across a clock correction, which forgets
   * `lastPulledAt` only.
   */
  pulled: boolean;
  /** Rows that couldn't be read (the sync status shows the count). */
  quarantine: number;
  /**
   * This browser's changes the relay hasn't taken yet (the store's outbox),
   * kept by the leader at every write and sync: what Réglages and the
   * sign-out dialog say.
   */
  unsent: number;
  /**
   * How far the running pull is, 0 to 1, when the relay said how much there
   * is (`head`) and more than a page is left; null otherwise. The first
   * sync's bar (pairing.md: _Récupération de tes données… 42 %_).
   */
  progress: number | null;
  /** The refusal's code (`failed`), for the screens' message. */
  error: string | null;
};

export type RelayClient = Pick<ApiClient, "syncPull" | "syncPush">;

/** The relay's `Date` header and when it came, on a monotonic clock. */
export type ServerDate = { date: string; receivedAtMs: number };

/**
 * Whether this copy can be read as the Pocket: it has pulled to the end
 * once (kept by the store, so a reload offline still counts), or Cloud
 * Sync is off (local only: the copy is the Pocket). Until then what it
 * lacks may only not have arrived yet: no screen reads it as an empty or
 * new budget, and nothing writes the settings record from defaults
 * (design §7.4).
 */
export function firstPullDone(sync: SyncStatus | null | undefined): boolean {
  if (!sync) return false;
  return sync.state === "off" || sync.pulled || sync.lastPulledAt !== null;
}

/** What the runner uses of the store. */
export type SyncTarget = Pick<
  LocalStore,
  | "pending"
  | "acknowledge"
  | "applyPulled"
  | "cursor"
  | "setClockOffset"
  | "wipeTombstoneData"
  | "quarantineCount"
  | "outboxCount"
  | "firstPullDone"
  | "meta"
>;

export type Timers = {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

export type SyncRunnerOptions = {
  client: RelayClient;
  /** The device's wall clock (uncorrected: the store adds its offset). */
  wallMs: () => number;
  /** Today in Europe/Paris at a corrected wall-clock time, ms. */
  today: (correctedWallMs: number) => IsoDate;
  /**
   * The `Date` header of the relay's last answer and when it came, on
   * `monoNow`'s clock (`relay-date.ts`): the clock's check before a pulled
   * page lands and before the wipe, and a `clock_skew` without a time.
   */
  lastServerDate?: () => ServerDate | null;
  /** A monotonic clock, ms (`performance.now`); defaults to `wallMs`. */
  monoNow?: () => number;
  timers?: Timers;
  onStatus?: (status: SyncStatus) => void;
  /**
   * The push waits (the pull still runs): a new Pocket's first envelope
   * isn't on the relay yet, or was refused (`@/local/first-envelope`).
   * Rows sealed with a key no other device has never go up.
   */
  holdPush?: () => boolean;
};

const toWire = (row: SealedRow): SealedRecordWire => ({
  slot: bytesToBase64url(row.slot),
  epoch: row.epoch,
  hlc: row.hlc,
  blob: bytesToBase64url(row.blob),
});

const fromWire = (record: SealedRecordWire): SealedRow => ({
  slot: base64urlToBytes(record.slot),
  epoch: record.epoch,
  hlc: record.hlc,
  blob: base64urlToBytes(record.blob),
});

/** Stops a sync, with the state it leaves. */
class Stop extends Error {
  readonly state: SyncState;
  readonly code: string | null;
  readonly retry: boolean;

  constructor(state: SyncState, code: string | null, retry: boolean) {
    super(`sync: ${state}`);
    this.state = state;
    this.code = code;
    this.retry = retry;
  }
}

function stopFor(error: unknown): Stop {
  if (!(error instanceof ApiError) || error.status === 0) {
    return new Stop("offline", null, true);
  }
  if (error.status === 401) return new Stop("signedOut", error.code, false);
  if (error.code === "sync_off") return new Stop("off", error.code, false);
  return new Stop("failed", error.code, true);
}

export class SyncRunner {
  private readonly store: SyncTarget;
  private readonly options: SyncRunnerOptions;
  private readonly timers: Timers;
  private current: SyncStatus;
  private running: Promise<void> | null = null;
  private wanted = false;
  private failures = 0;
  private retryTimer: unknown = null;
  private stopped = false;

  constructor(store: SyncTarget, options: SyncRunnerOptions) {
    this.store = store;
    this.options = options;
    this.timers = options.timers ?? (globalThis as unknown as Timers);
    this.current = {
      state: "idle",
      lastSyncedAt: null,
      lastPulledAt: store.meta.lastPulledAt,
      pulled: store.firstPullDone,
      quarantine: store.quarantineCount,
      unsent: store.outboxCount,
      progress: null,
      error: null,
    };
  }

  get status(): SyncStatus {
    return this.current;
  }

  /** A trigger (a save, back online, the tab shown, launch): one sync soon, coalesced. */
  request(): void {
    if (this.stopped) return;
    this.wanted = true;
    if (!this.running) this.running = this.loop();
  }

  /**
   * The store changed outside a sync (a write): its outbox and quarantine
   * counts published again, if they moved.
   */
  refresh(): void {
    if (
      this.current.unsent === this.store.outboxCount &&
      this.current.quarantine === this.store.quarantineCount
    ) {
      return;
    }
    this.publish({
      ...this.current,
      quarantine: this.store.quarantineCount,
    });
  }

  /** Runs a sync now (after the current one) and resolves with its status. */
  async syncNow(): Promise<SyncStatus> {
    this.request();
    await this.settled();
    return this.current;
  }

  /** Resolves when no sync is running or wanted. */
  async settled(): Promise<void> {
    while (this.running) await this.running;
  }

  /** The tab hands over or closes: no more syncs, no retry timer. */
  stop(): void {
    this.stopped = true;
    this.wanted = false;
    this.clearRetry();
  }

  private async loop(): Promise<void> {
    try {
      while (this.wanted && !this.stopped) {
        this.wanted = false;
        await this.once();
      }
    } finally {
      this.running = null;
    }
  }

  private async once(): Promise<void> {
    this.clearRetry();
    this.publish({ ...this.current, state: "syncing", error: null });
    try {
      const held = this.options.holdPush?.() === true;
      const drained = held ? false : await this.push();
      await this.pull();
      await this.checkClock();
      await this.store.wipeTombstoneData(
        this.options.today(
          this.options.wallMs() + this.store.meta.clockOffsetMs,
        ),
      );
      this.failures = 0;
      if (!drained) {
        // Rows are left after MAX_PUSHES: not a sync that pushed everything
        // (lastSyncedAt stays), and the loop runs one more for the rest.
        // Held, the rows wait for the envelope (its upload asks a sync).
        if (!held) this.wanted = true;
        this.publish({
          ...this.current,
          ...(held ? { state: "idle" as const, error: null } : {}),
          lastPulledAt: this.store.meta.lastPulledAt,
          quarantine: this.store.quarantineCount,
          progress: null,
        });
        return;
      }
      this.publish({
        state: "idle",
        lastSyncedAt: new Date(this.options.wallMs()).toISOString(),
        lastPulledAt: this.store.meta.lastPulledAt,
        pulled: this.store.firstPullDone,
        quarantine: this.store.quarantineCount,
        unsent: 0,
        progress: null,
        error: null,
      });
    } catch (error) {
      const stop = error instanceof Stop ? error : stopFor(error);
      this.publish({
        ...this.current,
        state: stop.state,
        lastPulledAt: this.store.meta.lastPulledAt,
        quarantine: this.store.quarantineCount,
        progress: null,
        error: stop.code,
      });
      if (stop.retry) this.scheduleRetry();
    }
  }

  /** Pushes the outbox, MAX_PUSHES requests at most: whether it is now empty. */
  private async push(): Promise<boolean> {
    let skewRetried = false;
    for (let i = 0; i < MAX_PUSHES; i++) {
      const rows = this.store.pending(SYNC_BATCH_MAX);
      if (rows.length === 0) return true;
      let answer: Awaited<ReturnType<RelayClient["syncPush"]>>;
      try {
        answer = await this.options.client.syncPush({
          body: { records: rows.map(toWire) },
        });
      } catch (error) {
        const server =
          error instanceof ApiError &&
          error.code === "clock_skew" &&
          !skewRetried
            ? this.serverMsOf(error)
            : null;
        if (server !== null) {
          // The relay's clock against this device's: new clocks (and the
          // outbox rows stamped too far ahead) use the corrected one.
          skewRetried = true;
          await this.store.setClockOffset(server - this.options.wallMs());
          continue;
        }
        throw stopFor(error);
      }
      await this.store.acknowledge(
        rows.map((r) => r.slot),
        answer.superseded.map((s) => ({
          slot: base64urlToBytes(s.slot),
          hlc: s.hlc,
        })),
        answer.seq,
      );
    }
    return this.store.pending(1).length === 0;
  }

  /** The server's time from a `clock_skew`: its body, else the last `Date`. */
  private serverMsOf(error: ApiError): number | null {
    if (error.serverTime) {
      const ms = Date.parse(error.serverTime);
      if (Number.isFinite(ms)) return ms;
    }
    return this.serverNow();
  }

  /** The server's time now, from its last `Date` and how long ago it came; or null. */
  private serverNow(): number | null {
    const last = this.options.lastServerDate?.() ?? null;
    if (last === null) return null;
    const ms = Date.parse(last.date);
    if (!Number.isFinite(ms)) return null;
    const monoNow = this.options.monoNow ?? this.options.wallMs;
    return ms + Math.max(0, monoNow() - last.receivedAtMs);
  }

  /** The offset from the relay's last `Date`, when the corrected clock is far off. */
  private async checkClock(): Promise<void> {
    const server = this.serverNow();
    if (server === null) return;
    const wall = this.options.wallMs();
    if (
      Math.abs(wall + this.store.meta.clockOffsetMs - server) <=
      MAX_CLOCK_AHEAD_MS
    ) {
      return;
    }
    await this.store.setClockOffset(server - wall);
  }

  private async pull(): Promise<void> {
    const start = this.store.cursor;
    for (let i = 0; i < MAX_PAGES; i++) {
      const after = this.store.cursor;
      let page: Awaited<ReturnType<RelayClient["syncPull"]>>;
      try {
        page = await this.options.client.syncPull({ query: { after } });
      } catch (error) {
        throw stopFor(error);
      }
      // The page's `Date` corrects the clock before its rows land: the
      // complete page is the store's "caught up", read on that clock.
      await this.checkClock();
      // A page that doesn't move the cursor ends the pull here (complete
      // only when the relay says so), so a lying relay can't spin us.
      const stuck = page.more && page.seq <= after;
      await this.store.applyPulled(page.records.map(fromWire), page.seq, {
        complete: !page.more,
      });
      if (!page.more) return;
      if (stuck) throw new Stop("failed", "bad_response", true);
      this.pulled(start, after, page.seq, page.head);
    }
    throw new Stop("failed", "bad_response", true);
  }

  /**
   * After a page that left more: how far the pull is, from where it started
   * to the relay's `head`. The first page also says 0, so the bar shows
   * from the start.
   */
  private pulled(
    start: number,
    after: number,
    seq: number,
    head: number | undefined,
  ): void {
    if (head === undefined || head <= start) return;
    const fraction = (n: number) =>
      Math.min(0.99, Math.max(0, (n - start) / (head - start)));
    if (after === start) this.publish({ ...this.current, progress: 0 });
    this.publish({ ...this.current, progress: fraction(seq) });
  }

  private scheduleRetry(): void {
    if (this.stopped) return;
    const delay =
      BACKOFF_MS[Math.min(this.failures, BACKOFF_MS.length - 1)] ?? 120_000;
    this.failures++;
    this.retryTimer = this.timers.setTimeout(() => {
      this.retryTimer = null;
      this.request();
    }, delay);
  }

  private clearRetry(): void {
    if (this.retryTimer !== null) {
      this.timers.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  /** Every status says the outbox and the first pull as they are now. */
  private publish(status: SyncStatus): void {
    this.current = {
      ...status,
      unsent: this.store.outboxCount,
      pulled: this.store.firstPullDone,
    };
    this.options.onStatus?.(this.current);
  }
}
