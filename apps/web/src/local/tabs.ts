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
  type CarriedRows,
  type CommandInput,
  type CommandOutcome,
  type CommandType,
  type CryptoProvider,
  deriveKeys,
  type HeldKey,
  type Id,
  type IsoDate,
  keyVerifier,
  type LocalRecord,
  type LocalState,
  type LocalStore,
  type Note,
  POCKET_TIME_ZONE,
  type PocketKeys,
  type QuarantinedRow,
  RECORD_KINDS,
  type ResultOf,
  refuseOlderKey,
  relayTime,
  type StoreSeed,
  storeRevision,
  todayIn,
  webCryptoProvider,
} from "@pocket/shared";
import { rotationCommitted, rotationKeyId } from "@/keys/rotation-key";
import { CLOSE_SYNC_TEXT } from "@/ui/close/close-copy";
import { closeGate } from "@/ui/close/local-run";
import type { IndexedDbAdapter } from "./adapter";
import { type BrowserSession, pageSession } from "./browser-session";
import { defaultIndexedDb, deleteDatabase } from "./idb";
import { type DataKey, KeyStore, parseDevKey } from "./key";
import { MirrorState } from "./mirror";
import {
  firstPullDone,
  type StoredKey,
  storeDatabaseName,
  storedKeyMark,
} from "./store-info";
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
 * The leader can't be asked: it is a tab opened before this version, or it
 * doesn't answer (the browser put it to sleep). Nothing is known to have
 * changed; closing that tab lets this one do it.
 */
export class LeaderSilentError extends Error {
  constructor() {
    super("local store: the leader tab doesn't answer");
    this.name = "LeaderSilentError";
  }
}

/**
 * The key that came is the Pocket's, but this browser's store is under
 * another one that nothing here holds any more: opened, it would look empty.
 * Nothing changed. `startAgain` replaces it, its `unsent` changes with it.
 */
export class OtherStoreKeyError extends Error {
  constructor(readonly unsent: number) {
    super("local store: under another key");
    this.name = "OtherStoreKeyError";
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
 * Why this tab's store closed under its screens: this browser signed out of
 * the Pocket, or its session is now another Pocket's or device's.
 */
export type TabEnd = "signedOut" | "wrongPocket";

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
  /** This tab's store closed for good (`TabEnd`): the page leaves the budget. */
  onEnd?: (why: TabEnd) => void;
  /** The browser's session as this page opened (a test's tabs each have one). */
  session?: BrowserSession;
};

/** What a tab asks of the leader's store, answered by `told`. */
type Ask =
  | { what: "keep"; pulledSeq: number }
  | { what: "push" }
  | { what: "unsent" }
  | { what: "carried" }
  | { what: "quarantined" }
  | { what: "confirmDate" }
  | { what: "startAgain"; keys: PocketKeys }
  | {
      what: "switch";
      keys: PocketKeys;
      expected: string;
      seed: StoreSeed;
    };

/**
 * What a tab opened before this version asks of the leader, one message for
 * each, and `EARLIER_ANSWER`, the message it waits for.
 */
type EarlierAsk = { from: string; to: string; id: number } & (
  | { t: "keep"; pulledSeq: number }
  | { t: "push" | "unsent" | "switch" }
);
const EARLIER_ANSWER = {
  keep: "kept",
  push: "kept",
  unsent: "unsentList",
  switch: "switched",
} as const;

type Msg =
  | EarlierAsk
  | {
      t: (typeof EARLIER_ANSWER)[EarlierAsk["t"]];
      to: string;
      id: number;
      size?: unknown;
      records?: unknown;
      failed?: string;
    }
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
  | { t: "ask"; from: string; to: string; id: number; ask: Ask }
  | { t: "told"; to: string; id: number; value?: unknown; failed?: string }
  | { t: "signedOut" }
  | { t: "leaving"; from: string };

/** A closed tab's snapshot: the screens go back to their skeletons. */
const OPENING_AGAIN = {
  phase: "opening",
  role: "follower",
  state: null,
  sync: null,
  notes: [],
  error: null,
} as const satisfies Partial<TabSnapshot>;

/** How long a tab waits for the leader's answer. */
const ANSWER_MS = 60_000;

const markOf = (keys: PocketKeys): string => keyVerifier(keys.proof);

/**
 * The handles another tab sent, or null from one opened before this version:
 * they carry no proof, and nothing can tell which key they are. This browser's
 * own key gives them again.
 */
const proven = (keys: PocketKeys): PocketKeys | null =>
  keys.proof ? keys : null;

/** Whether `keys` can't be the ones the store is under. */
const underAnother = (stored: StoredKey | "none", keys: PocketKeys): boolean =>
  stored !== "none" &&
  (stored.mark !== null
    ? stored.mark !== markOf(keys)
    : stored.epoch !== 0 && stored.epoch !== keys.epoch);

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export type UnlockOptions = { remember: boolean; startAgain?: boolean };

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

type Pending<T> = {
  leader: string;
  resolve: (value: T) => void;
  reject: (e: Error) => void;
};

const channelName = (pocketId: Id) => `pocket-store-${pocketId}`;

/** `TabStore.signOut` from a page that has no store of its own open. */
export function tellSignedOut(pocketId: Id): void {
  const channel = new BroadcastChannel(channelName(pocketId));
  channel.postMessage({ t: "signedOut" } satisfies Msg);
  channel.close();
}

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
  /** The leader was opened before this version: it knows no `ask`. */
  private earlierLeader = false;
  private mirror = new MirrorState();
  private runs = new Map<number, Pending<CommandOutcome<unknown>>>();
  private nextRun = 0;
  /** Questions sent to the leader, by id (`ask`). */
  private asks = new Map<number, Pending<unknown>>();
  /** The key a switch from this tab is moving the store to, until it is done. */
  private nextKeys: PocketKeys | null = null;
  private readonly session: BrowserSession;

  private constructor(options: TabStoreOptions) {
    this.o = options;
    this.tabId = options.tabId ?? uuidV7();
    this.provider = options.provider ?? webCryptoProvider(globalThis.crypto);
    this.ownsKeyStore = !options.keyStore;
    this.session = options.session ?? pageSession;
    this.keyStore =
      options.keyStore ??
      new KeyStore({ indexedDB: options.indexedDB, session: this.session });
    // Before anything is kept: a sign-out from now on ends this tab's writes.
    void this.keyStore.begin(options.pocketId).catch(() => undefined);
    this.channel = (options.channel ?? ((n) => new BroadcastChannel(n)))(
      channelName(options.pocketId),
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
    return this.waitFor(
      this.runs as Map<number, Pending<CommandOutcome<ResultOf<T>>>>,
      leader,
      (id) => ({ t: "run", from: this.tabId, to: leader, id, command }),
      // It may have run.
      () => new LeaderLostError(),
    );
  }

  /** Sends the leader a message and waits for its answer, `ANSWER_MS` at most. */
  private waitFor<T>(
    waiting: Map<number, Pending<T>>,
    leader: string,
    message: (id: number) => Msg,
    late: () => Error,
  ): Promise<T> {
    const id = ++this.nextRun;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(late());
      }, ANSWER_MS);
      waiting.set(id, {
        leader,
        resolve: (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        reject: (error) => {
          clearTimeout(timer);
          reject(error);
        },
      });
      this.post(message(id));
    });
  }

  /**
   * Unlocks with the data key (pairing, the phrase, the dev key): kept as
   * the person chose (_Se souvenir de ce navigateur_), then the leader's
   * store opens. A key older than the one this browser's copy is under is
   * refused, nothing changed (`OlderKeyError`); so is one that doesn't open
   * the copy (`OtherStoreKeyError`), unless the person chose to `startAgain`:
   * the copy goes, and the new one pulls.
   */
  async unlock(
    key: DataKey,
    { remember, startAgain = false }: UnlockOptions,
  ): Promise<void> {
    // A store that can't be read says nothing: opening it does (`failed`).
    const stored = await storedKeyMark(this.o.pocketId, this.o.indexedDB).catch(
      () => "none" as const,
    );
    if (stored !== "none") refuseOlderKey(stored, key);
    refuseOlderKey(this.keys ?? (await this.recallKeys()), key);
    const keys = await deriveKeys(this.provider, key.dataKey, key.epoch);
    const other = stored !== "none" && underAnother(stored, keys);
    if (other && !startAgain) throw new OtherStoreKeyError(stored.unsent);
    await this.keyStore.keep(this.o.pocketId, key, { remember });
    if (other) {
      await this.ask<void>({ what: "startAgain", keys });
      this.keys = keys;
      return;
    }
    this.keys = keys;
    if (this.releaseLock) {
      if (!this.store) await this.openWith(keys);
    } else {
      this.post({ t: "unlock", keys });
    }
  }

  /**
   * The key rotation's switch (devices.md § Key rotation): the leader's store
   * starts again under the new key, holding `seed`, in the step that removes
   * what it held (`IndexedDbAdapter.replace`); every tab follows, no reload.
   * The new key is kept beside the old one first and in its place after, so
   * a browser stopped at any point still holds the key its store is under.
   * `seed` null: the old store is already gone, or already under this key.
   * Throws with the old store open when it can't be done. From any tab.
   */
  async switchKey(
    key: DataKey,
    seed: StoreSeed | null,
    { remember }: { remember: boolean },
  ): Promise<void> {
    const expected = storeRevision(this.current.state);
    const keys = await deriveKeys(this.provider, key.dataKey, key.epoch);
    if (seed === null) {
      const held = await storedKeyMark(this.o.pocketId, this.o.indexedDB);
      if (this.current.state || (held !== "none" && held.mark !== markOf(keys)))
        throw new Error("rotation: open the existing store before switching");
      await this.unlock(key, { remember });
      return;
    }
    if (remember) await this.keyStore.keepNext(this.o.pocketId, key);
    this.session.check(this.o.pocketId);
    this.nextKeys = keys;
    try {
      await this.ask<void>({ what: "switch", keys, expected, seed });
    } catch (error) {
      // No answer says nothing: the store's own mark does.
      const now = await storedKeyMark(this.o.pocketId, this.o.indexedDB);
      if (now === "none" || now.mark !== markOf(keys)) throw error;
    }
    this.keys = keys;
    this.nextKeys = null;
    await this.keyStore.keep(this.o.pocketId, key, { remember });
  }

  /** The key this tab holds, as the relay knows it (a rotation begins with it), or null. */
  async heldKey(): Promise<HeldKey | null> {
    const keys = this.keys ?? (await this.recallKeys());
    return keys && { epoch: keys.epoch, proof: keys.proof };
  }

  /** The data key as this browser keeps it (remembered, or in this tab), or null. */
  async dataKey(): Promise<DataKey | null> {
    return (
      (await this.keyStore.recall(this.o.pocketId).catch(() => null)) ??
      parseDevKey(this.o.devKey)
    );
  }

  /**
   * All the leader's store holds, for a new key (`LocalStore.carried`): its
   * records as they were sealed, the rows it can't read and its own clock,
   * which the other tabs' copies don't have.
   */
  carried(): Promise<CarriedRows> {
    return this.ask({ what: "carried" });
  }

  /** The rows this browser can't read, as they are (`LocalStore.quarantined`). */
  quarantined(): Promise<QuarantinedRow[]> {
    return this.ask({ what: "quarantined" });
  }

  /** The relay's date is right (`SyncStatus.doubtedDate`): the store's clock follows it. */
  async confirmDate(): Promise<void> {
    await this.ask({ what: "confirmDate" });
  }

  /**
   * This browser's own changes the relay took past the home's pull position
   * back among the unsent ones (`LocalStore.keepOwnUnsent`), in the
   * leader's store: Cloud Sync turned off from here, the home a phone that
   * may not have pulled them (local-only). Every tab's count follows.
   * Resolves with the outbox's size.
   */
  keepOwnUnsent({ pulledSeq }: { pulledSeq: number }): Promise<number> {
    return this.ask({ what: "keep", pulledSeq });
  }

  /**
   * A sync now, waited for, in the leader's store: resolves with the
   * changes still unsent once it ends (sent, or what the relay or the
   * network kept back). Signing out sends first (design §8.5).
   */
  pushNow(): Promise<number> {
    return this.ask({ what: "push" });
  }

  /**
   * The records the leader's outbox holds (`LocalStore.unsentRecords`): the
   * plain export of the changes no relay has (_Exporter ces modifications_).
   */
  unsentRecords(): Promise<LocalRecord[]> {
    return this.ask({ what: "unsent" });
  }

  /** Asks the leader's store: this tab's own, or over the channel. */
  private async ask<T>(ask: Ask): Promise<T> {
    if (this.releaseLock) return (await this.answer(ask)) as T;
    const leader = this.leaderId;
    if (!leader) throw new NoLeaderError();
    if (this.earlierLeader) throw new LeaderSilentError();
    return this.waitFor(
      this.asks as Map<number, Pending<T>>,
      leader,
      (id) => ({ t: "ask", from: this.tabId, to: leader, id, ask }),
      () => new LeaderSilentError(),
    );
  }

  /** The leader's side of `ask`. */
  private async answer(ask: Ask): Promise<unknown> {
    await this.opening?.catch(() => undefined);
    const store = this.store;
    if (ask.what === "startAgain") return this.startAgain(ask.keys);
    if (!store) throw new NoLeaderError();
    switch (ask.what) {
      case "keep": {
        const size = await store.keepOwnUnsent({ pulledSeq: ask.pulledSeq });
        this.runner?.refresh();
        return size;
      }
      case "push":
        if (!this.runner) throw new NoLeaderError();
        await this.runner.syncNow();
        return store.outboxCount;
      case "unsent":
        return store.unsentRecords();
      case "carried":
        return store.carried();
      case "quarantined":
        return store.quarantined();
      case "confirmDate":
        if (await store.confirmDate()) this.runner?.request();
        this.runner?.refresh();
        return;
      case "switch":
        return this.switchHere(ask);
    }
  }

  /** The leader's side of `unlock`'s `startAgain`: the person confirmed it. */
  private async startAgain(keys: PocketKeys): Promise<void> {
    // Opened meanwhile, by its own key: nothing to replace.
    if (this.store) throw new NoLeaderError();
    this.session.check(this.o.pocketId);
    await deleteDatabase(
      this.o.indexedDB ?? defaultIndexedDb(),
      storeDatabaseName(this.o.pocketId),
    );
    await this.openWith(keys);
  }

  /** A question from a tab opened before this version, answered in its words. */
  private async answerEarlier(msg: EarlierAsk): Promise<void> {
    const answer = { t: EARLIER_ANSWER[msg.t], to: msg.from, id: msg.id };
    try {
      // Its switch starts an empty store: its rotation goes on from here
      // once that tab is gone.
      if (msg.t === "switch") throw new LeaderSilentError();
      const value = await this.answer(
        msg.t === "keep"
          ? { what: "keep", pulledSeq: msg.pulledSeq }
          : { what: msg.t },
      );
      this.post({
        ...answer,
        ...(msg.t === "unsent" ? { records: value } : { size: value }),
      });
    } catch (error) {
      this.post({ ...answer, failed: messageOf(error) });
    }
  }

  /** The leader's side of `switchKey`. */
  private async switchHere({
    keys,
    expected,
    seed,
  }: Extract<Ask, { what: "switch" }>): Promise<void> {
    const store = this.store;
    if (!store) throw new NoLeaderError();
    await store.withWritesPaused(async () => {
      const { adapter } = this;
      if (
        !adapter ||
        store !== this.store ||
        storeRevision(store.state) !== expected ||
        store.quarantineCount !== seed.quarantine.length
      )
        throw new Error("rotation: store changed before switch");
      this.session.check(this.o.pocketId);
      await adapter.replace(seed, markOf(keys));
      // From here the browser holds the new store only.
      await this.reopen(keys);
    });
  }

  private async reopen(keys: PocketKeys): Promise<void> {
    this.stopTriggers?.();
    this.stopTriggers = null;
    this.runner?.stop();
    this.runner = null;
    this.store?.close();
    this.store = null;
    this.adapter?.close();
    this.adapter = null;
    this.sent = new Map();
    await this.openWith(keys);
    if (this.current.phase !== "ready") {
      throw new Error(this.current.error ?? "local store: the switch failed");
    }
  }

  /**
   * This browser signs out: every other tab closes its store and leaves the
   * budget (`end`), and this one keeps nothing more. Before the wipe.
   */
  signOut(): void {
    this.post({ t: "signedOut" });
    this.session.end(this.o.pocketId);
  }

  /**
   * Closes this tab's store under its screens, at once: no figure stays, no
   * sync runs and nothing more is written. What the store holds stays on the
   * browser, its unsent changes included; after a sign-out, the tab that
   * asked for it deletes them.
   */
  end(why: TabEnd): void {
    if (this.closed) return;
    this.closed = true;
    this.abort.abort();
    if (why === "signedOut") this.session.end(this.o.pocketId);
    this.stopTriggers?.();
    this.runner?.stop();
    this.keys = null;
    this.nextKeys = null;
    this.mirror = new MirrorState();
    this.publish({ ...OPENING_AGAIN, version: this.current.version + 1 });
    this.rejectAll(new NoLeaderError());
    const { store, adapter, releaseLock } = this;
    this.store = null;
    void (async () => {
      await this.opening?.catch(() => undefined);
      // A write already taken still lands: it may be the only copy.
      await store?.settled().catch(() => undefined);
      store?.close();
      adapter?.close();
      this.post({ t: "leaving", from: this.tabId });
      releaseLock?.();
      this.channel.close();
      if (this.ownsKeyStore) this.keyStore.close();
    })();
    this.o.onEnd?.(why);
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
    this.rejectAll(new NoLeaderError());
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
    const keys = await this.keysOfStore();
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

  /**
   * The key the store on this browser is under: the one held, else the one a
   * switch was moving it to when it stopped (its tab closed). Null with
   * neither: opened with another key, every row would be put aside.
   */
  private async keysOfStore(): Promise<PocketKeys | null> {
    const held = this.keys ?? (await this.recallKeys());
    const stored = await storedKeyMark(this.o.pocketId, this.o.indexedDB).catch(
      () => "none" as const,
    );
    if (held && !underAnother(stored, held)) return held;
    if (this.nextKeys && !underAnother(stored, this.nextKeys))
      return this.nextKeys;
    if (stored === "none") return null;
    const { pocketId } = this.o;
    const next = await this.keyStore.recallNext(pocketId).catch(() => null);
    const moved = next && (await this.keysIfOf(stored, next));
    if (moved) {
      await this.keyStore.keep(pocketId, next, { remember: true });
      return moved;
    }
    // Under the key an unfinished rotation keeps.
    const rotation = await this.keyStore
      .recall(rotationKeyId(pocketId))
      .catch(() => null);
    return rotation && this.keysIfOf(stored, rotation);
  }

  /** `key`'s handles when the store is under it, else null. */
  private async keysIfOf(
    stored: StoredKey,
    key: DataKey,
  ): Promise<PocketKeys | null> {
    const keys = await deriveKeys(this.provider, key.dataKey, key.epoch);
    return underAnother(stored, keys) ? null : keys;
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
        this.adapter.close();
        return;
      }
      await this.adapter.markKey(markOf(keys));
      if (this.closed) {
        store.close();
        this.adapter.close();
        return;
      }
      this.store = store;
      this.sent = new Map();
      this.changedRecords();
      store.subscribe((notes) => this.leaderChanged(notes));
      this.runner = new SyncRunner(store, {
        client: this.o.client,
        keyEpoch: keys.epoch,
        wallMs,
        today,
        lastServerDate: this.o.lastServerDate,
        monoNow: this.o.monoNow,
        timers: this.o.timers,
        holdPush: this.o.holdPush,
        holdKey: () => rotationCommitted(this.o.pocketId),
        onWrongPocket: () => this.end("wrongPocket"),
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
    const message = messageOf(error);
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
        failed: messageOf(error),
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
        if (leading && !this.store) {
          const keys = proven(msg.keys);
          // That tab kept its key on this browser first, unless for itself.
          void (keys ? this.openWith(keys) : this.lead());
        } else if (!leading) this.keys ??= proven(msg.keys);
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
      case "ask":
        if (msg.to !== this.tabId || !leading) return;
        this.answer(msg.ask).then(
          (value) => this.post({ t: "told", to: msg.from, id: msg.id, value }),
          (error: unknown) =>
            this.post({
              t: "told",
              to: msg.from,
              id: msg.id,
              failed: messageOf(error),
            }),
        );
        return;
      case "keep":
      case "push":
      case "unsent":
      case "switch":
        if (msg.to === this.tabId && leading) void this.answerEarlier(msg);
        return;
      case "told": {
        if (msg.to !== this.tabId) return;
        const pending = this.asks.get(msg.id);
        if (!pending) return;
        this.asks.delete(msg.id);
        if (msg.failed !== undefined) pending.reject(new Error(msg.failed));
        else pending.resolve(msg.value);
        return;
      }
      case "signedOut":
        this.end("signedOut");
        return;
      case "state":
        if (leading || (msg.to !== EVERYONE && msg.to !== this.tabId)) return;
        this.follow(msg.from);
        this.keys = proven(msg.keys);
        this.earlierLeader = this.keys === null;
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
        this.rejectAll(new NoLeaderError());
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
        for (const p of this.asks.values()) p.reject(new LeaderLostError());
        this.asks.clear();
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
    this.earlierLeader = false;
    for (const waiting of [this.runs, this.asks]) {
      for (const [id, p] of waiting) {
        if (p.leader === leader) continue;
        waiting.delete(id);
        p.reject(new LeaderLostError());
      }
    }
  }

  private rejectAll(error: Error): void {
    for (const waiting of [this.runs, this.asks]) {
      for (const p of waiting.values()) p.reject(error);
      waiting.clear();
    }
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
