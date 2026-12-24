// One store per origin (design §5.1; plan, Task WS1). Every tab of a Pocket
// asks for the same Web Lock; the tab holding it is the leader: it opens the
// IndexedDB store, runs the sync and every write. The other tabs follow:
// they send their commands over a BroadcastChannel and keep a read-only copy
// of the records the leader sends (the whole set when they join, then only
// what changed). When the leader closes, the lock passes to the next tab,
// which opens the store with the keys the leader handed it. A leader whose
// store fails to open says so (every tab shows `failed`) and lets the lock
// go: the next tab waiting for it tries in turn, and `retry()` asks again.
//
// Keys cross the channel only as non-extractable `CryptoKey` handles
// (`PocketKeys`), never as bytes: a tab can use them, nobody can read them.
import {
  type CommandInput,
  type CommandOutcome,
  type CommandType,
  type CryptoProvider,
  deriveKeys,
  type HeldKey,
  type Id,
  type IsoDate,
  type LocalRecord,
  type LocalState,
  type LocalStore,
  type Note,
  POCKET_TIME_ZONE,
  type PocketKeys,
  RECORD_KINDS,
  type ResultOf,
  relayTime,
  storeRevision,
  todayIn,
  webCryptoProvider,
} from "@pocket/shared";
import { CLOSE_SYNC_TEXT } from "@/ui/close/close-copy";
import { closeGate } from "@/ui/close/local-run";
import type { IndexedDbAdapter } from "./adapter";
import { defaultIndexedDb, deleteDatabase } from "./idb";
import { type DataKey, KeyStore, parseDevKey } from "./key";
import { MirrorState } from "./mirror";
import { firstPullDone, storeDatabaseName } from "./store-info";
import type {
  RelayClient,
  SyncRunner,
  SyncRunnerOptions,
  SyncStatus,
  Timers,
} from "./sync";
import { uuidV7 } from "./uuid";

/**
 * - `opening`: finding the leader, or the leader opening the store.
 * - `locked`: no key on this browser: pair or type the phrase (keys-ux).
 * - `ready`: `state` reads, `run` writes.
 * - `failed`: the store couldn't open (`error`), in the leader and so in
 *   every tab; `retry()` tries again.
 */
export type TabPhase = "opening" | "locked" | "ready" | "failed";
export type TabRole = "leader" | "follower";

/** What the screens read; a new object after every change (`useSyncExternalStore`). */
export type TabSnapshot = {
  phase: TabPhase;
  role: TabRole;
  /** The records, once `ready`. The same object across changes: read `version`. */
  state: LocalState | null;
  /** Bumps on every change of `state`. */
  version: number;
  sync: SyncStatus | null;
  /** The notes of the last change (a conflict, a closed month). */
  notes: readonly Note[];
  error: string | null;
  /**
   * The store's clock correction, ms (`StoreMeta.clockOffsetMs`, set from
   * the relay's `Date`): the screens' today is the wall clock plus this,
   * as the store's commands read it (R4). 0 until a sync learns it.
   */
  clockOffsetMs: number;
};

/** A follower's command that found no leader to run it (it is not applied). */
export class NoLeaderError extends Error {
  constructor() {
    super("local store: no leader tab to run the command");
    this.name = "NoLeaderError";
  }
}

/**
 * A follower's command whose leader went away without answering (the browser
 * closed its tab): it may or may not be applied. Read the state before
 * running it again; never retry it blindly.
 */
export class LeaderLostError extends Error {
  constructor() {
    super("local store: the leader tab went away before it answered");
    this.name = "LeaderLostError";
  }
}

/**
 * A write refused before this copy's first complete pull (`firstPullDone`).
 * To the settings record: it may only not have arrived yet, and a command
 * would make it from the defaults, with a newer clock than the Pocket's own,
 * which would then replace it on every device. An account's month, or a line
 * changing account: their closes and rows may not have arrived, so a closed
 * month could move and open rows be missed. Not applied.
 */
export class NotPulledError extends Error {
  constructor() {
    super("local store: this write waits for the first complete pull");
    this.name = "NotPulledError";
  }
}

/**
 * The commands that wait for the first complete pull (`NotPulledError`):
 * those that may write the settings singleton (`ensureSettings`: the
 * reminders and the default account, setup's step, the start day, and a
 * first account, which becomes the default one), an account's month, which
 * reads every close and places every open row again, and the first month's
 * start, which reads every balance.
 */
const WHOLE_COPY_WRITES: ReadonlySet<CommandType> = new Set<CommandType>([
  "settings.patch",
  "setup.patch",
  "settings.startDay",
  "account.create",
  "account.monthStart",
  "month.begin",
  "month.undoRestart",
]);

/**
 * Whether a command waits for the first complete pull: `WHOLE_COPY_WRITES`,
 * and a line given another default account, whose open rows are placed again
 * on its month. The line's editor sends the account with every save: the one
 * the line has already changes nothing, and is let through.
 */
function needsWholeCopy(
  command: CommandInput,
  state: LocalState | null,
): boolean {
  if (command.type !== "line.patch") return WHOLE_COPY_WRITES.has(command.type);
  const { defaultAccountId } = command.body;
  if (defaultAccountId === undefined) return false;
  return (
    state?.get("line", command.id as Id)?.defaultAccountId !== defaultAccountId
  );
}

/** Sync triggers besides launch and a save: back online, the tab shown or hidden. */
export type Triggers = (on: { sync(): void; background(): void }) => () => void;

export type TabStoreOptions = {
  pocketId: Id;
  deviceId: Id;
  /** POCKET_DEV_KEY as `pageDevKey()` handed it (null in production). */
  devKey?: string | null;
  /** The server's pinned today (`todayOverride()`, E2E); else today in Paris. */
  pinnedToday?: IsoDate | null;
  client: RelayClient;
  indexedDB?: IDBFactory;
  keyRange?: typeof IDBKeyRange;
  keyStore?: KeyStore;
  provider?: CryptoProvider;
  locks?: LockManager;
  channel?: (name: string) => BroadcastChannel;
  triggers?: Triggers;
  timers?: Timers;
  wallMs?: () => number;
  /**
   * The relay's last `Date` (`relay-date.ts`): the leader's sync corrects the
   * store's clock with it, so "today" is the relay's (R4, R5).
   */
  lastServerDate?: SyncRunnerOptions["lastServerDate"];
  /** The clock `lastServerDate`'s `receivedAtMs` is on (`performance.now`). */
  monoNow?: () => number;
  tabId?: string;
  /** The leader's sync holds its push while this says so (a new Pocket's first envelope). */
  holdPush?: () => boolean;
};

type Msg =
  | { t: "hello"; from: string }
  | {
      t: "state";
      from: string;
      to: string;
      records: LocalRecord[];
      keys: PocketKeys;
      sync: SyncStatus | null;
      clockOffsetMs: number;
    }
  | { t: "changed"; from: string; records: LocalRecord[]; notes: Note[] }
  | { t: "locked"; from: string; to: string }
  | { t: "failed"; from: string; error: string }
  | { t: "unlock"; keys: PocketKeys }
  | { t: "run"; from: string; to: string; id: number; command: CommandInput }
  | {
      t: "outcome";
      to: string;
      id: number;
      outcome?: CommandOutcome<unknown>;
      failed?: string;
    }
  | { t: "sync"; from: string; status: SyncStatus; clockOffsetMs: number }
  | { t: "syncNow" }
  | {
      t: "switch";
      from: string;
      to: string;
      id: number;
      keys: PocketKeys;
      expected: string;
    }
  | { t: "switched"; to: string; id: number; failed?: string }
  | { t: "keep"; from: string; to: string; id: number; pulledSeq: number }
  | { t: "push"; from: string; to: string; id: number }
  | { t: "kept"; to: string; id: number; size?: number; failed?: string }
  | { t: "unsent"; from: string; to: string; id: number }
  | {
      t: "unsentList";
      to: string;
      id: number;
      records?: LocalRecord[];
      failed?: string;
    }
  | { t: "leaving"; from: string };

const EVERYONE = "*";
const keyOf = (r: LocalRecord) => `${r.kind}:${r.id}`;

/** Back online and the tab shown: sync; the tab hidden: write the snapshot. */
export const browserTriggers: Triggers = (on) => {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }
  const online = () => on.sync();
  const visibility = () => {
    if (document.visibilityState === "visible") on.sync();
    else on.background();
  };
  window.addEventListener("online", online);
  document.addEventListener("visibilitychange", visibility);
  return () => {
    window.removeEventListener("online", online);
    document.removeEventListener("visibilitychange", visibility);
  };
};

type Pending = {
  leader: string;
  resolve: (o: CommandOutcome<unknown>) => void;
  reject: (e: Error) => void;
};

export class TabStore {
  readonly tabId: string;
  private readonly o: TabStoreOptions;
  private readonly provider: CryptoProvider;
  private readonly keyStore: KeyStore;
  private readonly ownsKeyStore: boolean;
  private readonly channel: BroadcastChannel;
  private readonly abort = new AbortController();
  private current: TabSnapshot;
  private readonly listeners = new Set<() => void>();
  private closed = false;

  // Every tab: the keys as handles, once known (unlock, or from the leader).
  private keys: PocketKeys | null = null;

  // Leader.
  private releaseLock: (() => void) | null = null;
  /** Asked for the lock and not given it yet (in the queue). */
  private awaitingLock = false;
  private adapter: IndexedDbAdapter | null = null;
  private store: LocalStore | null = null;
  private runner: SyncRunner | null = null;
  private stopTriggers: (() => void) | null = null;
  private sent = new Map<string, LocalRecord>();
  private opening: Promise<void> | null = null;
  /** Followers' commands being run: answered before the leader leaves. */
  private answering = new Set<Promise<void>>();

  // Follower.
  private leaderId: string | null = null;
  private mirror = new MirrorState();
  private runs = new Map<number, Pending>();
  private nextRun = 0;
  /** Key switches sent to the leader, by id (`switchKey`). */
  private switches = new Map<
    number,
    { resolve: () => void; reject: (e: Error) => void }
  >();
  /** `keepOwnUnsent` and `pushNow` calls sent to the leader, by id (both answered by `kept`). */
  private keeps = new Map<
    number,
    { resolve: (size: number) => void; reject: (e: Error) => void }
  >();
  /** `unsentRecords` calls sent to the leader, by id. */
  private unsents = new Map<
    number,
    { resolve: (records: LocalRecord[]) => void; reject: (e: Error) => void }
  >();

  private constructor(options: TabStoreOptions) {
    this.o = options;
    this.tabId = options.tabId ?? uuidV7();
    this.provider = options.provider ?? webCryptoProvider(globalThis.crypto);
    this.ownsKeyStore = !options.keyStore;
    this.keyStore =
      options.keyStore ?? new KeyStore({ indexedDB: options.indexedDB });
    this.channel = (options.channel ?? ((n) => new BroadcastChannel(n)))(
      `pocket-store-${options.pocketId}`,
    );
    this.current = {
      phase: "opening",
      role: "follower",
      state: null,
      version: 0,
      sync: null,
      notes: [],
      error: null,
      clockOffsetMs: 0,
    };
  }

  /** This tab's store: it follows the leader, or leads once the lock is its own. */
  static start(options: TabStoreOptions): TabStore {
    // Signed-out routes never start a tab. Load the command engine as soon
    // as a device joins, including followers that may take over offline.
    void import("./leader-store").catch(() => {});
    const tab = new TabStore(options);
    tab.channel.onmessage = (e: MessageEvent<Msg>) => tab.receive(e.data);
    tab.post({ t: "hello", from: tab.tabId });
    tab.requestLock();
    return tab;
  }

  /** Queues for the Web Lock; leads once it is this tab's. */
  private requestLock(): void {
    if (this.awaitingLock || this.releaseLock) return;
    this.awaitingLock = true;
    const locks = this.o.locks ?? globalThis.navigator.locks;
    locks
      .request(
        `pocket-store-${this.o.pocketId}`,
        { signal: this.abort.signal },
        () =>
          new Promise<void>((release) => {
            this.awaitingLock = false;
            this.releaseLock = release;
            if (this.closed) release();
            else this.lead().catch((error: unknown) => this.fail(error));
          }),
      )
      .catch(() => {
        // Aborted: this tab closed while it waited for the lock.
        this.awaitingLock = false;
      });
  }

  get snapshot(): TabSnapshot {
    return this.current;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Runs a command in the leader's store (this tab's, or over the channel). */
  run<T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
  ): Promise<CommandOutcome<ResultOf<T>>> {
    if (
      !firstPullDone(this.current.sync) &&
      needsWholeCopy(command, this.current.state)
    ) {
      return Promise.reject(new NotPulledError());
    }
    if (this.store) return this.runHere(command);
    const leader = this.leaderId;
    if (!leader || this.current.phase !== "ready") {
      return Promise.reject(new NoLeaderError());
    }
    const id = ++this.nextRun;
    return new Promise((resolve, reject) => {
      this.runs.set(id, {
        leader,
        resolve: resolve as (o: CommandOutcome<unknown>) => void,
        reject,
      });
      this.post({ t: "run", from: this.tabId, to: leader, id, command });
    });
  }

  /**
   * Unlocks with the data key (pairing, the phrase, the dev key): kept as
   * the person chose (_Se souvenir de ce navigateur_), then the leader's
   * store opens.
   */
  async unlock(
    key: DataKey,
    { remember }: { remember: boolean },
  ): Promise<void> {
    await this.keyStore.keep(this.o.pocketId, key, { remember });
    const keys = await deriveKeys(this.provider, key.dataKey, key.epoch);
    this.keys = keys;
    if (this.releaseLock) {
      if (!this.store) await this.openWith(keys);
    } else {
      this.post({ t: "unlock", keys });
    }
  }

  /**
   * The key rotation's switch (devices.md § Key rotation), with every record
   * already on the relay under `key`: the new key kept as the person chose,
   * then the leader deletes this browser's store and opens it again, empty,
   * under the new key; it pulls the re-sealed records back and every tab
   * follows. No reload, so a key this browser doesn't remember (kept in
   * the tabs' memory) is not lost on the way. Run from any tab.
   */
  async switchKey(
    key: DataKey,
    { remember }: { remember: boolean },
  ): Promise<void> {
    const expected = storeRevision(this.current.state);
    const keys = await deriveKeys(this.provider, key.dataKey, key.epoch);
    if (this.releaseLock) {
      await this.switchHere(keys, expected, () =>
        this.keyStore.keep(this.o.pocketId, key, { remember }),
      );
      return;
    }
    const leader = this.leaderId;
    if (!leader) throw new NoLeaderError();
    const id = ++this.nextRun;
    await new Promise<void>((resolve, reject) => {
      this.switches.set(id, { resolve, reject });
      this.post({
        t: "switch",
        from: this.tabId,
        to: leader,
        id,
        keys,
        expected,
      });
    });
    await this.keyStore.keep(this.o.pocketId, key, { remember });
    this.keys = keys;
  }

  /** The key this tab holds, as the relay knows it (a rotation begins with it), or null. */
  async heldKey(): Promise<HeldKey | null> {
    const keys = this.keys ?? (await this.recallKeys());
    return keys && { epoch: keys.epoch, proof: keys.proof };
  }

  /** The leader's side of `switchKey`. */
  private async switchHere(
    keys: PocketKeys,
    expected: string,
    keep?: () => Promise<void>,
  ): Promise<void> {
    await this.opening;
    const store = this.store;
    if (!store) throw new NoLeaderError();
    await store.withWritesPaused(async () => {
      if (store !== this.store || storeRevision(store.state) !== expected)
        throw new Error("rotation: store changed before switch");
      await keep?.();
      await this.replaceStore(keys);
    });
  }

  private async replaceStore(keys: PocketKeys): Promise<void> {
    this.stopTriggers?.();
    this.stopTriggers = null;
    this.runner?.stop();
    this.runner = null;
    await Promise.allSettled([...this.answering]);
    if (this.store) {
      await this.store.settled().catch(() => undefined);
      this.store.close();
      this.store = null;
    }
    this.adapter?.close();
    this.adapter = null;
    this.sent = new Map();
    await deleteDatabase(
      this.o.indexedDB ?? defaultIndexedDb(),
      storeDatabaseName(this.o.pocketId),
    );
    this.publish({
      state: null,
      sync: null,
      version: this.current.version + 1,
    });
    await this.openWith(keys);
    if (this.current.phase !== "ready") {
      throw new Error(this.current.error ?? "local store: the switch failed");
    }
  }

  /**
   * This browser's own changes the relay took past the home's pull position
   * back among the unsent ones (`LocalStore.keepOwnUnsent`), in the
   * leader's store: Cloud Sync turned off from here, the home a phone that
   * may not have pulled them (local-only). Every tab's count follows.
   * Resolves with the outbox's size.
   */
  async keepOwnUnsent(home: { pulledSeq: number }): Promise<number> {
    if (this.releaseLock) return this.keepHere(home.pulledSeq);
    const leader = this.leaderId;
    if (!leader) throw new NoLeaderError();
    const id = ++this.nextRun;
    const { pulledSeq } = home;
    return new Promise<number>((resolve, reject) => {
      this.keeps.set(id, { resolve, reject });
      this.post({ t: "keep", from: this.tabId, to: leader, id, pulledSeq });
    });
  }

  /** The leader's side of `keepOwnUnsent`. */
  private async keepHere(pulledSeq: number): Promise<number> {
    await this.opening?.catch(() => undefined);
    if (!this.store) throw new Error("local store: not open");
    const size = await this.store.keepOwnUnsent({ pulledSeq });
    this.runner?.refresh();
    return size;
  }

  /**
   * A sync now, waited for, in the leader's store: resolves with the
   * changes still unsent once it ends (sent, or what the relay or the
   * network kept back). Signing out sends first (design §8.5).
   */
  async pushNow(): Promise<number> {
    if (this.releaseLock) return this.pushHere();
    const leader = this.leaderId;
    if (!leader) throw new NoLeaderError();
    const id = ++this.nextRun;
    return new Promise<number>((resolve, reject) => {
      this.keeps.set(id, { resolve, reject });
      this.post({ t: "push", from: this.tabId, to: leader, id });
    });
  }

  /** The leader's side of `pushNow`. */
  private async pushHere(): Promise<number> {
    await this.opening?.catch(() => undefined);
    if (!this.store || !this.runner) throw new Error("local store: not open");
    await this.runner.syncNow();
    return this.store.outboxCount;
  }

  /**
   * The records the leader's outbox holds (`LocalStore.unsentRecords`): the
   * plain export of the changes no relay has (_Exporter ces modifications_).
   */
  async unsentRecords(): Promise<LocalRecord[]> {
    if (this.releaseLock) return this.unsentHere();
    const leader = this.leaderId;
    if (!leader) throw new NoLeaderError();
    const id = ++this.nextRun;
    return new Promise<LocalRecord[]>((resolve, reject) => {
      this.unsents.set(id, { resolve, reject });
      this.post({ t: "unsent", from: this.tabId, to: leader, id });
    });
  }

  /** The leader's side of `unsentRecords`. */
  private async unsentHere(): Promise<LocalRecord[]> {
    await this.opening?.catch(() => undefined);
    if (!this.store) throw new Error("local store: not open");
    return this.store.unsentRecords();
  }

  /**
   * After `failed`: tries to open the store again. This tab queues for the
   * lock (a failed leader let it go) and leads unless another tab opens the
   * store first; every tab follows the one that does.
   */
  retry(): void {
    if (this.closed || this.current.phase !== "failed") return;
    if (this.releaseLock) return;
    this.publish({ phase: "opening", error: null });
    this.requestLock();
  }

  /** Asks the leader for a sync now (pull to refresh, _Réessayer_). */
  syncNow(): void {
    if (this.runner) this.runner.request();
    else this.post({ t: "syncNow" });
  }

  /** Closes this tab's side: a leader writes its snapshot, then hands over. */
  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.abort.abort();
    for (const p of this.runs.values()) p.reject(new NoLeaderError());
    this.runs.clear();
    this.rejectSwitches(new NoLeaderError());
    if (this.releaseLock) {
      await this.opening?.catch(() => undefined);
      this.stopTriggers?.();
      this.runner?.stop();
      // A command already taken is answered (`post` lets outcomes through
      // while closing), so `leaving` only refuses commands never run.
      await Promise.allSettled([...this.answering]);
      if (this.store) {
        await this.store.background().catch(() => undefined);
        await this.store.settled().catch(() => undefined);
        this.store.close();
      }
      this.adapter?.close();
      this.post({ t: "leaving", from: this.tabId });
      this.releaseLock();
    }
    this.channel.close();
    if (this.ownsKeyStore) this.keyStore.close();
    this.listeners.clear();
  }

  // --- leader ----------------------------------------------------------------

  private async lead(): Promise<void> {
    if (this.closed) return;
    // Commands sent to the leader before this tab: it is gone (its lock is
    // ours) and may not have said `leaving` (a tab the browser closed).
    this.follow(this.tabId);
    this.publish({ role: "leader", phase: "opening" });
    const keys = this.keys ?? (await this.recallKeys());
    if (this.closed || this.store) return;
    if (!keys) {
      this.publish({ phase: "locked" });
      this.post({ t: "locked", from: this.tabId, to: EVERYONE });
      return;
    }
    await this.openWith(keys);
  }

  private async recallKeys(): Promise<PocketKeys | null> {
    const key =
      (await this.keyStore.recall(this.o.pocketId).catch(() => null)) ??
      parseDevKey(this.o.devKey);
    if (!key) return null;
    return deriveKeys(this.provider, key.dataKey, key.epoch);
  }

  private openWith(keys: PocketKeys): Promise<void> {
    this.opening ??= this.open(keys).finally(() => {
      this.opening = null;
    });
    return this.opening;
  }

  private async open(keys: PocketKeys): Promise<void> {
    this.keys = keys;
    this.publish({ phase: "opening" });
    const wallMs = this.o.wallMs ?? (() => Date.now());
    // Today at the corrected clock the store and the runner hand in (the
    // wall clock plus the relay's offset), never the browser's own date.
    const today = (correctedWallMs: number) =>
      this.o.pinnedToday ??
      todayIn(POCKET_TIME_ZONE, new Date(correctedWallMs));
    try {
      const { LocalStore, IndexedDbAdapter, SyncRunner } = await import(
        "./leader-store"
      );
      if (this.closed) return;
      this.adapter = new IndexedDbAdapter(this.o.pocketId, {
        indexedDB: this.o.indexedDB,
        keyRange: this.o.keyRange,
      });
      const store = await LocalStore.open(this.adapter, this.provider, keys, {
        pocketId: this.o.pocketId,
        deviceId: this.o.deviceId,
        wallMs,
        relayNow: () =>
          relayTime(this.o.lastServerDate?.(), this.o.monoNow ?? wallMs),
        today,
        newId: () => uuidV7(wallMs()),
      });
      if (this.closed) {
        store.close();
        return;
      }
      this.store = store;
      this.sent = new Map();
      this.changedRecords();
      store.subscribe((notes) => this.leaderChanged(notes));
      this.runner = new SyncRunner(store, {
        client: this.o.client,
        wallMs,
        today,
        lastServerDate: this.o.lastServerDate,
        monoNow: this.o.monoNow,
        timers: this.o.timers,
        holdPush: this.o.holdPush,
        onStatus: (status) => {
          // A sync's clock check may have moved the offset: it goes with it.
          const clockOffsetMs = this.store?.meta.clockOffsetMs ?? 0;
          this.publish({ sync: status, clockOffsetMs });
          this.post({ t: "sync", from: this.tabId, status, clockOffsetMs });
        },
      });
      this.stopTriggers = (this.o.triggers ?? browserTriggers)({
        sync: () => this.runner?.request(),
        background: () => {
          void this.store?.background().catch(() => undefined);
        },
      });
      this.publish({
        phase: "ready",
        state: store.state,
        version: this.current.version + 1,
        sync: this.runner.status,
        error: null,
        clockOffsetMs: store.meta.clockOffsetMs,
      });
      this.sendState(EVERYONE);
      this.runner.request();
    } catch (error) {
      this.adapter?.close();
      this.adapter = null;
      this.fail(error);
    }
  }

  /**
   * The store didn't open: every tab shows `failed`, and the lock goes to
   * the next tab waiting for it (which tries in turn), or to a `retry()`.
   * Holding it would leave the others in `opening` for good.
   */
  private fail(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error);
    const release = this.releaseLock;
    this.releaseLock = null;
    this.leaderId = null;
    this.publish({ role: "follower", phase: "failed", error: message });
    this.post({ t: "failed", from: this.tabId, error: message });
    release?.();
  }

  private async runHere<T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
  ): Promise<CommandOutcome<ResultOf<T>>> {
    const store = this.store;
    if (!store) throw new NoLeaderError();
    if (command.type === "automatic.materialize") {
      // A returning tab can be ready just before the leader starts its
      // launch pull. Give it this turn, then let its Date correct the clock
      // before generating dated entries. A failed pull still runs offline.
      await Promise.resolve();
      const runner = this.runner;
      if (!runner || this.closed) throw new NoLeaderError();
      await runner.beforeAutomatic();
      if (this.closed || this.store !== store || this.runner !== runner)
        throw new NoLeaderError();
    }
    // Both the follower's gate and this tab's status can predate an edit
    // ahead of us. Sample the leader's clock and outbox in our queue turn.
    const outcome = await store.run(command, {
      beforeRun: () => {
        if (command.type !== "month.close" && command.type !== "month.reopen")
          return;
        const sync = this.runner?.status;
        const gate = closeGate(
          sync ? { ...sync, unsent: store.outboxCount } : null,
          globalThis.navigator?.onLine !== false,
          this.o.wallMs?.() ?? Date.now(),
        );
        if (gate !== "ready")
          return { error: "conflict", message: CLOSE_SYNC_TEXT.onlineOnly };
      },
    });
    if (!("error" in outcome)) this.runner?.request();
    return outcome;
  }

  /** The records whose version changed since the last call (object identity: the store replaces a record it changes). */
  private changedRecords(): LocalRecord[] {
    const state = this.store?.state;
    if (!state) return [];
    const changed: LocalRecord[] = [];
    for (const kind of RECORD_KINDS) {
      for (const r of state.records(kind)) {
        const key = keyOf(r);
        if (this.sent.get(key) !== r) {
          this.sent.set(key, r);
          changed.push(r);
        }
      }
    }
    return changed;
  }

  private leaderChanged(notes: readonly Note[]): void {
    const records = this.changedRecords();
    this.publish({ version: this.current.version + 1, notes });
    // A write grew the outbox: every tab's count says so before the sync.
    this.runner?.refresh();
    this.post({
      t: "changed",
      from: this.tabId,
      records,
      notes: [...notes],
    });
  }

  private sendState(to: string): void {
    const state = this.store?.state;
    if (!state || !this.keys) return;
    const records = RECORD_KINDS.flatMap((k) => state.records(k));
    this.post({
      t: "state",
      from: this.tabId,
      to,
      records,
      keys: this.keys,
      sync: this.runner?.status ?? null,
      clockOffsetMs: this.store?.meta.clockOffsetMs ?? 0,
    });
  }

  private async answerRun(msg: Extract<Msg, { t: "run" }>): Promise<void> {
    try {
      const outcome = await this.runHere(msg.command as never);
      this.post({ t: "outcome", to: msg.from, id: msg.id, outcome });
    } catch (error) {
      this.post({
        t: "outcome",
        to: msg.from,
        id: msg.id,
        failed: error instanceof Error ? error.message : String(error),
      });
    }
  }

  // --- messages --------------------------------------------------------------

  private receive(msg: Msg): void {
    if (this.closed) return;
    const leading = this.releaseLock !== null;
    switch (msg.t) {
      case "hello":
        if (!leading) return;
        if (this.store) this.sendState(msg.from);
        else if (this.current.phase === "locked") {
          this.post({ t: "locked", from: this.tabId, to: msg.from });
        }
        return;
      case "unlock":
        if (leading && !this.store) void this.openWith(msg.keys);
        else if (!leading) this.keys ??= msg.keys;
        return;
      case "run":
        if (msg.to !== this.tabId) return;
        if (this.store) {
          const answer = this.answerRun(msg).finally(() => {
            this.answering.delete(answer);
          });
          this.answering.add(answer);
        } else {
          this.post({
            t: "outcome",
            to: msg.from,
            id: msg.id,
            failed: "not ready",
          });
        }
        return;
      case "syncNow":
        this.runner?.request();
        return;
      case "switch":
        if (msg.to !== this.tabId || !leading) return;
        this.switchHere(msg.keys, msg.expected).then(
          () => this.post({ t: "switched", to: msg.from, id: msg.id }),
          (error: unknown) =>
            this.post({
              t: "switched",
              to: msg.from,
              id: msg.id,
              failed: error instanceof Error ? error.message : String(error),
            }),
        );
        return;
      case "keep":
        if (msg.to !== this.tabId || !leading) return;
        this.keepHere(msg.pulledSeq).then(
          (size) => this.post({ t: "kept", to: msg.from, id: msg.id, size }),
          (error: unknown) =>
            this.post({
              t: "kept",
              to: msg.from,
              id: msg.id,
              failed: error instanceof Error ? error.message : String(error),
            }),
        );
        return;
      case "push":
        if (msg.to !== this.tabId || !leading) return;
        this.pushHere().then(
          (size) => this.post({ t: "kept", to: msg.from, id: msg.id, size }),
          (error: unknown) =>
            this.post({
              t: "kept",
              to: msg.from,
              id: msg.id,
              failed: error instanceof Error ? error.message : String(error),
            }),
        );
        return;
      case "kept": {
        if (msg.to !== this.tabId) return;
        const pending = this.keeps.get(msg.id);
        if (!pending) return;
        this.keeps.delete(msg.id);
        if (msg.failed !== undefined || msg.size === undefined) {
          pending.reject(new Error(msg.failed ?? "local store: not kept"));
        } else pending.resolve(msg.size);
        return;
      }
      case "unsent":
        if (msg.to !== this.tabId || !leading) return;
        this.unsentHere().then(
          (records) =>
            this.post({ t: "unsentList", to: msg.from, id: msg.id, records }),
          (error: unknown) =>
            this.post({
              t: "unsentList",
              to: msg.from,
              id: msg.id,
              failed: error instanceof Error ? error.message : String(error),
            }),
        );
        return;
      case "unsentList": {
        if (msg.to !== this.tabId) return;
        const pending = this.unsents.get(msg.id);
        if (!pending) return;
        this.unsents.delete(msg.id);
        if (msg.failed !== undefined || msg.records === undefined) {
          pending.reject(new Error(msg.failed ?? "local store: not listed"));
        } else pending.resolve(msg.records);
        return;
      }
      case "switched": {
        if (msg.to !== this.tabId) return;
        const pending = this.switches.get(msg.id);
        if (!pending) return;
        this.switches.delete(msg.id);
        if (msg.failed) pending.reject(new Error(msg.failed));
        else pending.resolve();
        return;
      }
      case "state":
        if (leading || (msg.to !== EVERYONE && msg.to !== this.tabId)) return;
        this.follow(msg.from);
        this.keys = msg.keys;
        this.mirror.reset(msg.records);
        this.publish({
          role: "follower",
          phase: "ready",
          state: this.mirror,
          version: this.current.version + 1,
          sync: msg.sync,
          error: null,
          clockOffsetMs: msg.clockOffsetMs,
        });
        return;
      case "changed":
        if (leading || msg.from !== this.leaderId) return;
        if (this.current.phase !== "ready") return;
        this.mirror.apply(msg.records);
        this.publish({ version: this.current.version + 1, notes: msg.notes });
        return;
      case "failed":
        // The leader let the lock go: what was sent to it never ran.
        if (leading) return;
        if (this.leaderId === msg.from) this.leaderId = null;
        for (const p of this.runs.values()) p.reject(new NoLeaderError());
        this.runs.clear();
        this.publish({ role: "follower", phase: "failed", error: msg.error });
        return;
      case "locked":
        if (leading || (msg.to !== EVERYONE && msg.to !== this.tabId)) return;
        this.follow(msg.from);
        this.publish({ role: "follower", phase: "locked" });
        return;
      case "outcome": {
        if (msg.to !== this.tabId) return;
        const pending = this.runs.get(msg.id);
        if (!pending) return;
        this.runs.delete(msg.id);
        if (msg.outcome) pending.resolve(msg.outcome);
        else pending.reject(new NoLeaderError());
        return;
      }
      case "sync":
        if (!leading && msg.from === this.leaderId) {
          this.publish({
            sync: msg.status,
            clockOffsetMs: msg.clockOffsetMs,
          });
        }
        return;
      case "leaving":
        // It answered every command it ran first: the rest were never run.
        if (msg.from !== this.leaderId) return;
        this.leaderId = null;
        for (const p of this.runs.values()) p.reject(new NoLeaderError());
        this.runs.clear();
        this.rejectSwitches(new LeaderLostError());
        return;
    }
  }

  /**
   * A new leader: commands sent to another one won't be answered. That one
   * went away without `leaving` (or it would have answered them), so they
   * may have been applied.
   */
  private follow(leader: string): void {
    this.leaderId = leader;
    for (const [id, p] of this.runs) {
      if (p.leader !== leader) {
        this.runs.delete(id);
        p.reject(new LeaderLostError());
      }
    }
  }

  private rejectSwitches(error: Error): void {
    for (const p of this.switches.values()) p.reject(error);
    this.switches.clear();
    for (const p of this.keeps.values()) p.reject(error);
    this.keeps.clear();
    for (const p of this.unsents.values()) p.reject(error);
    this.unsents.clear();
  }

  private post(msg: Msg): void {
    // Closing, a leader still answers the commands it ran, then leaves.
    if (this.closed && msg.t !== "leaving" && msg.t !== "outcome") return;
    try {
      this.channel.postMessage(msg);
    } catch {
      // The channel closed under us: the tab is going away.
    }
  }

  private publish(patch: Partial<TabSnapshot>): void {
    this.current = { ...this.current, ...patch };
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // A screen's listener never breaks the store.
      }
    }
  }
}
