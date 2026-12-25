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
  PullSession,
  pushBatch,
  pushSealed,
  relayTime,
  type SealedRecordWire,
  type SealedRow,
  SYNC_BATCH_MAX,
} from "@pocket/shared";

/** The retry delays after one, two, three or more failures in a row. */
export const BACKOFF_MS = [5_000, 30_000, 120_000] as const;
/** Pushes in one sync at most, so a tab writing non-stop can't hold the pull back. */
const MAX_PUSHES = 50;

/**
 * - `idle`: the last sync went through (or none has run yet).
 * - `syncing`: one runs now.
 * - `offline`: the relay didn't answer; retried with the backoff.
 * - `off`: Cloud Sync is off for this Pocket (`sync_off`); the outbox stays.
 * - `signedOut`: the session is gone (401); nothing runs until sign-in.
 * - `failed`: refused for another reason (`error`); retried with the backoff,
 *   but `wrong_pocket`: the session is another Pocket's or device's, and
 *   nothing more goes out from this store (`onWrongPocket`).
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
  /** A page arrived without all the following pages, including after a restart. */
  pullIncomplete?: boolean;
  receivedPlanVersion?: number;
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
  /**
   * The relay's date, ISO, while it is too far from this browser's clock to
   * be used (`LocalStore.doubtedDate`): the person confirms it.
   */
  doubtedDate?: string | null;
};

export type RelayClient = Pick<ApiClient, "syncPull" | "syncPush"> &
  Partial<Pick<ApiClient, "devicesKey">>;

/** The relay's `Date` header and when it came, on a monotonic clock. */
export type ServerDate = { date: string; receivedAtMs: number };

export { firstPullDone } from "./store-info";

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
  | "relayProof"
  | "meta"
> &
  Partial<
    Pick<
      LocalStore,
      | "receivedPlanVersion"
      | "toSend"
      | "pullFrom"
      | "doubtedDate"
      | "setRepairsAllowed"
    >
  >;

export type Timers = {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

export type SyncRunnerOptions = {
  client: RelayClient;
  /** The epoch of the store's key, which the first sync shows the relay (`showKey`). */
  keyEpoch?: number;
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
  /** The store's key isn't the one to show now (`rotationCommitted`). */
  holdKey?: () => boolean;
  /** The relay named another Pocket or device for this session: the store closes, its outbox kept. */
  onWrongPocket?: () => void;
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
  readonly retry: boolean | "late";

  constructor(state: SyncState, code: string | null, retry: boolean | "late") {
    super(`sync: ${state}`);
    this.state = state;
    this.code = code;
    this.retry = retry;
  }
}

const LATE: ReadonlySet<string> = new Set([
  "too_large",
  "epoch_stale",
  "key_refused",
  "key_unconfirmed",
]);

function stopFor(error: unknown): Stop {
  if (!(error instanceof ApiError) || error.status === 0) {
    return new Stop("offline", null, true);
  }
  if (error.status === 401) return new Stop("signedOut", error.code, false);
  if (error.code === "sync_off") return new Stop("off", error.code, false);
  if (error.code === "wrong_pocket")
    return new Stop("failed", error.code, false);
  // Sent again at once, these get the same answer: another key is needed
  // here, or the relay has no room left for this Pocket.
  const late = LATE.has(error.code);
  return new Stop("failed", error.code, late ? "late" : true);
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
  private keyShown = false;
  private clockWait: { done: Promise<void>; finish: () => void } | null = null;

  constructor(store: SyncTarget, options: SyncRunnerOptions) {
    this.store = store;
    this.options = options;
    this.timers = options.timers ?? (globalThis as unknown as Timers);
    this.current = {
      state: "idle",
      lastSyncedAt: null,
      lastPulledAt: store.meta.lastPulledAt,
      pulled: store.firstPullDone,
      pullIncomplete: store.meta.pullIncomplete,
      receivedPlanVersion: store.receivedPlanVersion,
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
      this.current.quarantine === this.store.quarantineCount &&
      (this.current.doubtedDate ?? null) === this.doubted()
    ) {
      return;
    }
    this.publish({
      ...this.current,
      quarantine: this.store.quarantineCount,
    });
  }

  private held(): boolean {
    return this.options.holdPush?.() === true;
  }

  /** The rows a push would hand out now: an edit waiting for a row the relay holds isn't one. */
  private left(): number {
    return this.store.toSend ?? this.store.outboxCount;
  }

  private doubted(): string | null {
    const ms = this.store.doubtedDate ?? null;
    return ms === null ? null : new Date(ms).toISOString();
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

  /**
   * Prefer the current pull. At the offline indicator's deadline a body may
   * be stalled despite a valid Date. If the first headers are still in
   * flight, share one timer until a Date, settled pull or actual disconnect.
   * Only automatic work waits, outside the store write queue.
   */
  private waitForClock(running: Promise<void>): Promise<void> {
    if (this.clockWait) return this.clockWait.done;
    let timer: unknown;
    let wake!: () => void;
    const done = new Promise<void>((resolve) => {
      wake = resolve;
    });
    const finish = () => {
      if (this.clockWait?.done !== done) return;
      this.timers.clearTimeout(timer);
      this.clockWait = null;
      wake();
    };
    this.clockWait = { done, finish };
    const check = () => {
      if (
        !this.options.lastServerDate ||
        this.serverNow() !== null ||
        globalThis.navigator?.onLine === false
      )
        finish();
      else timer = this.timers.setTimeout(check, 1000);
    };
    timer = this.timers.setTimeout(check, 10000);
    void running.then(finish, finish);
    return done;
  }

  /** Recheck even on a follower's focus-only return. */
  async beforeAutomatic(): Promise<void> {
    if (this.running && !this.stopped) await this.waitForClock(this.running);
    if (this.stopped) return;
    const before = this.store.meta.clockOffsetMs;
    await this.checkClock();
    if (!this.stopped && this.store.meta.clockOffsetMs !== before)
      this.publish({
        ...this.current,
        lastPulledAt: this.store.meta.lastPulledAt,
      });
  }

  /** The tab hands over or closes: no more syncs, no retry timer. */
  stop(): void {
    this.stopped = true;
    this.clockWait?.finish();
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
      const held = this.held();
      if (!held) await this.showKey();
      if (this.stopped) return;
      let drained = held ? false : await this.push();
      if (this.stopped) return;
      await this.pull();
      // Rows the pull read again, or edits that waited for them.
      if (this.left() > 0) drained = false;
      if (this.stopped) return;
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
        // An edit that waits for a row stays counted.
        unsent: this.store.outboxCount,
        progress: null,
        error: null,
      });
    } catch (error) {
      // A refused or interrupted response can still carry a usable Date.
      if (!this.stopped) await this.checkClock().catch(() => undefined);
      const stop = error instanceof Stop ? error : stopFor(error);
      this.publish({
        ...this.current,
        state: stop.state,
        lastPulledAt: this.store.meta.lastPulledAt,
        quarantine: this.store.quarantineCount,
        progress: null,
        error: stop.code,
      });
      if (stop.code === "wrong_pocket") {
        this.stop();
        this.options.onWrongPocket?.();
      } else if (stop.retry) this.scheduleRetry(stop.retry === "late");
    }
  }

  /**
   * `POST devices/key`, once for this store and before any other call that
   * needs its key: the relay learns which key this browser holds, and says
   * whether rows that don't open may be answered (`setRepairsAllowed`). A
   * store that has pulled nothing yet says so (`restart`), with an edit made
   * meanwhile or not: a browser whose old copy froze and was deleted works
   * again from there. An older Pocket's key
   * may not be confirmed yet: syncing goes on.
   */
  private async showKey(): Promise<void> {
    const { client, keyEpoch: epoch } = this.options;
    if (this.keyShown || !client.devicesKey || epoch === undefined) return;
    if (this.options.holdKey?.()) return;
    const { store } = this;
    const empty = store.cursor === 0 && !store.firstPullDone;
    try {
      const { confirmed, allUpdated } = await client.devicesKey({
        body: {
          epoch,
          proof: store.relayProof,
          ...(empty ? { restart: true } : {}),
        },
      });
      store.setRepairsAllowed?.(confirmed && allUpdated);
    } catch (error) {
      if (!(error instanceof ApiError && error.code === "key_unconfirmed"))
        throw stopFor(error);
    }
    this.keyShown = true;
  }

  /** Pushes the outbox, MAX_PUSHES requests at most: whether it is now empty. */
  private async push(): Promise<boolean> {
    let skewRetried = false;
    for (let i = 0; i < MAX_PUSHES; i++) {
      if (this.stopped) return false;
      const rows = pushBatch(this.store.pending(SYNC_BATCH_MAX));
      if (rows.length === 0) return true;
      let answer: Awaited<ReturnType<RelayClient["syncPush"]>>;
      try {
        answer = await pushSealed(
          this.options.client,
          rows.map(toWire),
          this.store.relayProof,
          () => !this.stopped,
          this.store.meta.pullReceipt ??
            (this.store.cursor === 0 ? "initial" : undefined),
        );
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
      if (this.stopped) return false;
      await this.store.acknowledge(
        rows.map((r) => r.slot),
        answer.superseded.map((s) => ({
          slot: base64urlToBytes(s.slot),
          hlc: s.hlc,
        })),
        answer.seq,
        answer.receipt,
      );
    }
    return this.left() === 0;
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
    return relayTime(
      this.options.lastServerDate?.(),
      this.options.monoNow ?? this.options.wallMs,
    );
  }

  /** The offset from the relay's last `Date`, when the corrected clock is far off. */
  private async checkClock(): Promise<void> {
    const server = this.serverNow();
    if (server === null) return;
    const wall = this.options.wallMs();
    if (
      // A date still in doubt is told each time: it may be settled now.
      !this.store.meta.clockDoubt &&
      Math.abs(wall + this.store.meta.clockOffsetMs - server) <=
        MAX_CLOCK_AHEAD_MS
    ) {
      return;
    }
    await this.store.setClockOffset(server - wall);
  }

  private async pull(): Promise<boolean> {
    const start = this.store.cursor;
    const session = new PullSession(this.store);
    while (!this.stopped) {
      const { after, receipt } = session;
      const page = await this.options.client.syncPull({
        query: { after, receipt },
      });
      if (this.stopped) return false;
      await this.checkClock();
      if (this.stopped) return false;
      await session.apply({ ...page, records: page.records.map(fromWire) });
      if (!page.more) return session.repairing;
      this.pulled(
        session.repairing ? 0 : start,
        page.replay ? 0 : after,
        page.seq,
        page.head,
      );
    }
    return false;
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

  private scheduleRetry(late: boolean): void {
    if (this.stopped) return;
    const last = BACKOFF_MS.length - 1;
    const delay =
      BACKOFF_MS[late ? last : Math.min(this.failures, last)] ?? 120_000;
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
      pullIncomplete: this.store.meta.pullIncomplete,
      receivedPlanVersion: this.store.receivedPlanVersion,
      doubtedDate: this.doubted(),
    };
    this.options.onStatus?.(this.current);
  }
}
