// The phone's local store as the app sees it (local-first Tasks MS1, MS2):
// opened once at launch, then the sync runner over it. Pure of React and of
// native modules (device.ts binds those), so it is tested in Node.
//
// Phases: `opening`, then `ready` (the store and its sync), `noKey`
// (nothing here yet: the first run, pairing or the migration calls
// `startWithKey`), `keyMissing` (the store was moved aside: the restore
// screen), or `failed` (the database couldn't open; tried again by `open`).
// `wipe` (sign-out) removes this phone's whole budget and goes back to
// `noKey`.
import {
  type BootClock,
  type CryptoProvider,
  compareAge,
  deriveKeys,
  type Id,
  type IsoDate,
  type LocalRecord,
  type LocalStore,
  openRecord,
  type PocketKeys,
  parseRecord,
  RECORD_KINDS,
  relayTime,
  type SealedRow,
  type StoreSeed,
  type SyncMode,
  sealRecord,
  sealSeed,
  seedCommit,
  slotOf,
  storeRevision,
} from "@pocket/shared";
import type { DataKeyEntry, KeyStore } from "./key-store";
import {
  checkSwitchTarget,
  type LocalOpen,
  openLocal,
  opensAside,
  openWithKey,
  switchTarget,
} from "./open-local";
import { REMOVED_PREF, type SqliteAdapter } from "./sqlite-adapter";
import {
  createSyncRunner,
  type RelayApi,
  type RelaySyncStatus,
  type SyncRunner,
  type SyncRunnerDeps,
} from "./sync-runner";

export type LocalPhase =
  | { phase: "opening" }
  | { phase: "ready"; store: LocalStore }
  | { phase: "noKey" }
  | { phase: "keyMissing" }
  | { phase: "failed" };

export type ControllerDeps = {
  adapter: () => Promise<SqliteAdapter>;
  keys: KeyStore;
  provider: CryptoProvider;
  relay: RelayApi;
  wallMs: () => number;
  /** The phone's since-boot clock (`StoreContext.bootClock`, G-5). */
  bootClock?: () => BootClock | null;
  /** Today in Paris at the store's corrected clock (`StoreContext.today`, R4). */
  today: (correctedWallMs: number) => IsoDate;
  newId: () => Id;
  perfNow?: () => number;
  /** `POCKET_COLD {ms}` and the like; never a key or a record. */
  log?: (line: string) => void;
  /** The civil date at a corrected wall-clock time (the sync's wipe). */
  todayAt?: SyncRunnerDeps["todayAt"];
  lastServerDate?: SyncRunnerDeps["lastServerDate"];
  /** The clock `lastServerDate`'s `receivedAtMs` is on (monotonic, deep sleep counted). */
  monoNow?: SyncRunnerDeps["monoNow"];
  beforeSync?: SyncRunnerDeps["beforeSync"];
  onSyncOff?: SyncRunnerDeps["onSyncOff"];
  onUnauthorized?: SyncRunnerDeps["onUnauthorized"];
  timers?: SyncRunnerDeps["timers"];
};

/**
 * The prefs key of a Pocket's last known sync mode: keyed by Pocket, so a
 * store moved aside or restored never carries another Pocket's mode.
 */
export const syncModePref = (pocketId: Id): string => `syncMode:${pocketId}`;

/**
 * `pocketPref`'s mark of a phone stopped when Cloud Sync went off elsewhere
 * (local-only), "1" when set. It keeps `local` too, so its runner leaves the relay alone, without being the home.
 */
export const SYNC_STOPPED_PREF = "syncStopped";

/** `pocketPref`'s last home elsewhere this phone saw (named once sync is back on). */
export const HOME_LABEL_PREF = "homeLabel";

/** A requested turn-off waiting for the server or recovery of our own rows. */
export const SYNC_OFF_PENDING_PREF = "syncOffPending";

/** `pocketPref`'s mark of a store started for a backup file, until its rows are in: the restore goes on (sync-mode/services.ts). */
export const RESTORING_PREF = "restoring";

/**
 * Local-only's marks belong to the copy they were set on, not to the
 * Pocket: a new store for the Pocket (the phone pairs anew) starts without
 * them, and a stopped copy moved aside is never resumed (`openWithKey`).
 * The wipe removes them with every pref.
 */
const STORE_MARKS = [SYNC_STOPPED_PREF, HOME_LABEL_PREF, SYNC_OFF_PENDING_PREF];

const markKey = (name: string, pocketId: Id): string => `${name}:${pocketId}`;

/**
 * A new Pocket's first envelope (the 12 words' `recovery` envelope):
 * `pending` until the relay takes it, `refused` when another device made
 * the Pocket's key meanwhile (409 `conflict`: this phone pairs, and what it
 * holds moves under the key it gets). Either way the push waits: rows
 * sealed with this phone's own key must never reach the relay.
 */
export type FirstEnvelope = "pending" | "refused";

/** The prefs key of a Pocket's first envelope state (empty: none). */
export const firstEnvelopePref = (pocketId: Id): string =>
  `firstEnvelope:${pocketId}`;

/** `adoptEpoch`'s reads of a store that keeps changing before giving up. */
const MAX_ADOPT_PASSES = 5;

const IDLE_STATUS: RelaySyncStatus = {
  state: "idle",
  outbox: 0,
  quarantine: 0,
  lastSyncedAt: null,
  error: null,
};

/** A key change asked before the sign-out that has since begun or ended: nothing was changed. */
export class KeyJobStoppedError extends Error {
  constructor() {
    super("store: this key change has stopped");
    this.name = "KeyJobStoppedError";
  }
}

const sameKey = (a: DataKeyEntry, b: DataKeyEntry): boolean =>
  a.dataKey.length === b.dataKey.length &&
  a.dataKey.every((byte, i) => byte === b.dataKey[i]);

export type LocalController = {
  /**
   * Which life of this phone's budget it is: a key change (a pairing, a
   * first run, a rotation, a restore) reads it when it starts and passes it
   * on (`at`). One left from before a sign-out changes nothing any more.
   */
  generation(): number;
  /** False while `closeKeys` holds. */
  keysOpen(): boolean;
  /**
   * Once no `closeKeys` holds: what the screens start as the budget goes
   * (the first run, a pairing) waits for the removal to end.
   */
  whenKeysOpen(): Promise<void>;
  /**
   * The Pocket and device this phone's calls are for (`getIdentity`), or
   * null while no store is open.
   */
  identity(): { pocketId: Id; deviceId: Id } | null;
  /** The session's device is another one (signed in again): kept with the key. */
  setDevice(deviceId: Id, at?: number): Promise<void>;
  /** The relay's answer for `key` (`LocalStore.setRepairsAllowed`): the open store's, while it is under that key. */
  setRepairsAllowed(key: DataKeyEntry, allowed: boolean): void;
  /**
   * No key change starts or lands until the returned function runs, and none
   * asked before ever does: the sign-out holds it from before it removes the
   * budget until the session has gone.
   */
  closeKeys(): () => void;
  /** Opens the store (once; again after `failed`). */
  open(): Promise<LocalPhase>;
  /** Saves a new key (first run, pairing, the migration) and opens its store; `restoring`: for a backup file's rows (`RESTORING_PREF`). */
  startWithKey(
    entry: DataKeyEntry,
    initialMode?: "local",
    at?: number,
    restoring?: boolean,
  ): Promise<LocalStore>;
  /**
   * A stopped copy (sync went off with another home) when the phone pairs
   * anew: the store moves aside as `stopped` (never resumed; its unsent
   * changes kept, counted and exportable), its Pocket's mode and first
   * envelope hold go with it, then the new key is saved and its store
   * opens empty, in cloud: the relay refills it. Nothing of the old copy
   * is ever pushed.
   */
  setAside(entry: DataKeyEntry, at?: number): Promise<LocalStore>;
  /**
   * The key moved (a rotation, a handover to a newer epoch): the store and
   * its prefs go and `seed`, the same records under the new key, takes their
   * place in one transaction, what isn't on the relay in its outbox; then the
   * new key is saved and its store opens, in cloud. `seed` is null only when
   * the old store had already gone. Every waiting aside
   * stays, and a stopped copy's unsent changes the old key opens are sealed
   * again under the new one, so they stay counted and exportable; a change
   * the old key can't open stays as it was (counted, logged). Not the
   * sign-out (`wipe`), which removes the asides too.
   */
  switchKey(
    entry: DataKeyEntry,
    seed: StoreSeed | null,
    at?: number,
  ): Promise<LocalStore>;
  /**
   * The Pocket went to another epoch while this phone, its data home, kept
   * the budget: the same data key at that epoch, the store sealed again for
   * it, its unsent changes and its mode kept.
   */
  adoptEpoch(epoch: number, at?: number): Promise<void>;
  getPhase(): LocalPhase;
  /** Bumped on every change (the state, the phase, the sync status): the hooks' snapshot. */
  getVersion(): number;
  /**
   * Bumped only when the state or the phase changes, not the sync status:
   * what views built from the state (`useBundle`) are keyed on. A long
   * pull bumps it once, at its end.
   */
  getStateVersion(): number;
  getSyncStatus(): RelaySyncStatus;
  subscribe(listener: () => void): () => void;
  sync(): SyncRunner | null;
  setOnline(online: boolean): void;
  /** The app comes back: a sync. */
  onForeground(): void;
  /** The app goes to the background: the snapshot is rewritten. */
  onBackground(): Promise<void>;
  /** The mode changed (`GET me`, local-only): kept for the next launch, for this Pocket. */
  setSyncMode(mode: SyncMode): Promise<void>;
  /** The open Pocket's sync mode as last known (`cloud` until one is). */
  syncMode(): Promise<SyncMode>;
  /** The open Pocket's first envelope, while it isn't on the relay (the push waits). */
  firstEnvelope(): FirstEnvelope | null;
  /**
   * Sets it (before the store a new key opens, so nothing goes up before
   * the envelope), kept for the next launch; null: the envelope landed, the
   * push goes.
   */
  setFirstEnvelope(
    pocketId: Id,
    state: FirstEnvelope | null,
    at?: number,
  ): Promise<void>;
  /** Changes not on the relay: the store's outbox and every waiting aside's. */
  unsentCount(): Promise<number>;
  /**
   * Deletes the open store's outbox, only with the typed SUPPRIMER: changes
   * that can never be sent (Cloud Sync turned off elsewhere, local-only's
   * _Les supprimer_). The records stay; the sync status is counted again.
   */
  discardUnsent(confirmation: "SUPPRIMER"): Promise<number>;
  /**
   * Puts this phone's own changes the relay took past the home's pull
   * position back among the unsent ones (`LocalStore.keepOwnUnsent`): sync
   * turned off from here with another phone as the home, which may not
   * have pulled them. Resolves with the outbox's size.
   */
  keepOwnUnsent(home: { pulledSeq: number }): Promise<number>;
  /**
   * The open store's records whose newest version waits in the outbox
   * (tombstones included), and every waiting aside's that open with the
   * phone's key (a stopped copy's, sealed again when it was set aside):
   * _Exporter ces modifications_ exports these alone. Per record, the
   * newest version.
   */
  unsentRecords(): Promise<LocalRecord[]>;
  /** A small value kept for the open Pocket (local-only's marks), null when none; it goes with the wipe. */
  pocketPref(name: string): Promise<string | null>;
  /** Keeps it; null removes it. */
  setPocketPref(name: string, value: string | null): Promise<void>;
  /**
   * With its key missing, or not to be read, no store is open, and `syncMode` says nothing: the
   * mode of the budget this phone still holds, moved aside or not yet, for
   * the sign-out that would remove it (design §8.5). Null in any other phase.
   */
  lockedMode(): Promise<LockedMode | null>;
  /**
   * Unsent changes in copies set aside that the key kept here (or `entry`'s,
   * before it is kept) opens nothing of: they stay, and are told.
   */
  keptUnread(entry?: DataKeyEntry): Promise<number>;
  /** `keptUnread`'s, and a stopped copy's: what no sync sends any more, to be told. */
  leftAside(): Promise<number>;
  /** The store couldn't open because the keystore doesn't give its key. */
  keyUnread(): Promise<boolean>;
  /**
   * Removes this phone's budget (sign-out, after its typed confirmation when
   * something would be lost): the sync stops, the store closes, its tables,
   * the asides, the snapshot, the outbox and the prefs go, then the data
   * key. Back to `noKey`. A failure before the key goes keeps the key, so
   * the store opens again.
   */
  wipe(options?: { keepAsides?: boolean }): Promise<void>;
};

/** As `LocalDataPort.mode`, for a budget whose key is missing. */
export type LockedMode = {
  syncMode: SyncMode;
  dataHome: boolean;
  keptOn?: string;
};

export function createLocalController(deps: ControllerDeps): LocalController {
  let phase: LocalPhase = { phase: "opening" };
  let opening: Promise<LocalPhase> | null = null;
  let version = 0;
  let stateVersion = 0;
  let online = true;
  let runner: SyncRunner | null = null;
  let adapter: SqliteAdapter | null = null;
  let mode: SyncMode = "cloud";
  const firstEnvelopes = new Map<Id, FirstEnvelope>();
  const listeners = new Set<() => void>();
  let generation = 0;
  let keysClosed = 0;
  let keysWaiters: (() => void)[] = [];
  let identity: { pocketId: Id; deviceId: Id } | null = null;
  let repairs: { key: DataKeyEntry; allowed: boolean } | null = null;
  let openKey: DataKeyEntry | null = null;
  const applyRepairs = (store: LocalStore) =>
    store.setRepairsAllowed(
      repairs !== null &&
        openKey !== null &&
        repairs.allowed &&
        repairs.key.epoch === openKey.epoch &&
        sameKey(repairs.key, openKey),
    );
  const checkJob = (at: number) => {
    if (keysClosed > 0 || at !== generation) throw new KeyJobStoppedError();
  };
  // Opening, saving a key and removing the budget run one at a time, in the
  // order asked: an open while a key is saved would find the new store
  // without the key it read and move it aside as `key_missing`, and one
  // during a wipe would open the store under the key being removed (its rows
  // then outlive the key: the next launch's restore screen). A data key is
  // never lost between launches.
  let turn: Promise<unknown> = Promise.resolve();
  const serial = <T>(work: () => Promise<T>): Promise<T> => {
    const run = turn.then(work, work);
    turn = run.catch(() => {});
    return run;
  };

  const emit = () => {
    version++;
    for (const listener of listeners) {
      try {
        listener();
      } catch {
        // A screen's listener never breaks the store.
      }
    }
  };
  const setPhase = (next: LocalPhase) => {
    phase = next;
    stateVersion++;
    emit();
  };

  async function ready(
    opened: LocalOpen & { status: "ready" },
    a: SqliteAdapter,
  ): Promise<LocalPhase> {
    deps.log?.(`POCKET_COLD ${opened.coldMs}`);
    if (opened.aside) deps.log?.(`POCKET_STORE moved aside ${opened.aside}`);
    if (opened.restored) {
      deps.log?.(`POCKET_STORE restored ${opened.restored}`);
    }
    const store = opened.store;
    if (opened.fresh) {
      for (const name of STORE_MARKS) {
        await a
          .writePref(markKey(name, store.meta.pocketId), "")
          .catch(() => {});
      }
    }
    const pocketId = store.meta.pocketId;
    // A read error is not permission to upload this device's budget.
    const [saved, held] = await Promise.all([
      a.readPref(syncModePref(pocketId)),
      a.readPref(firstEnvelopePref(pocketId)),
    ]).catch((error) => {
      store.close();
      throw error;
    });
    mode = saved === "local" ? "local" : "cloud";
    if (held === "pending" || held === "refused") {
      firstEnvelopes.set(pocketId, held);
    } else {
      firstEnvelopes.delete(pocketId);
    }
    openKey = opened.entry;
    identity = { pocketId, deviceId: opened.entry.deviceId };
    applyRepairs(store);
    runner?.stop();
    runner = createSyncRunner({
      beforeSync: deps.beforeSync,
      store,
      relay: deps.relay,
      outboxCount: () => a.outboxCount(),
      syncMode: () => mode,
      todayAt: deps.todayAt,
      now: deps.wallMs,
      lastServerDate: deps.lastServerDate,
      monoNow: deps.monoNow,
      onSyncOff: deps.onSyncOff,
      onUnauthorized: deps.onUnauthorized,
      timers: deps.timers,
      holdPush: () => firstEnvelopes.has(pocketId),
    });
    // A long pull lands page by page: the views are built again once, at its
    // end, not for each page (Y7). Its last page tells; a pull cut before it
    // tells when the sync stops. A write made meanwhile shows at once, with
    // the pages landed by then.
    let pagesHeld = false;
    const changed = () => {
      pagesHeld = false;
      stateVersion++;
      emit();
    };
    const sync = runner;
    sync.subscribe(() => {
      if (pagesHeld && sync.getStatus().state !== "sending") changed();
      else emit();
    });
    store.subscribe((_notes, more) => {
      if (more) pagesHeld = true;
      else changed();
    });
    runner.setOnline(online);
    runner.start();
    const next: LocalPhase = { phase: "ready", store };
    setPhase(next);
    return next;
  }

  function openDeps(a: SqliteAdapter, startedAt?: number) {
    return {
      startedAt,
      adapter: a,
      stopped: async (pocketId: Id) =>
        Boolean(await a.readPref(markKey(SYNC_STOPPED_PREF, pocketId))),
      keys: deps.keys,
      provider: deps.provider,
      wallMs: deps.wallMs,
      bootClock: deps.bootClock,
      relayNow: () =>
        relayTime(deps.lastServerDate?.(), deps.monoNow ?? deps.wallMs),
      today: deps.today,
      newId: deps.newId,
      perfNow: deps.perfNow,
    };
  }

  const getAdapter = async (): Promise<SqliteAdapter> => {
    adapter ??= await deps.adapter();
    return adapter;
  };

  /** Opens the store first when nothing has tried yet (launch). */
  const launched = async () => {
    if (phase.phase === "opening") await controller.open();
  };

  async function sealFor(
    keys: PocketKeys,
    pocketId: Id,
    r: LocalRecord,
  ): Promise<SealedRow> {
    const slot = await slotOf(deps.provider, keys, r.kind, r.id);
    return {
      slot,
      epoch: keys.epoch,
      hlc: r.hlc,
      blob: await sealRecord(
        deps.provider,
        keys,
        { pocketId, slot, hlc: r.hlc },
        r,
      ),
    };
  }

  /** An aside's row as a record, or null when the key doesn't open it (an older key's). */
  async function openFor(
    keys: PocketKeys,
    pocketId: Id,
    row: SealedRow,
  ): Promise<LocalRecord | null> {
    if (row.epoch !== keys.epoch) return null;
    try {
      const raw = await openRecord(
        deps.provider,
        keys,
        { pocketId, slot: row.slot, hlc: row.hlc },
        row.blob,
      );
      const parsed = parseRecord(raw);
      return parsed.ok && parsed.record.hlc === row.hlc ? parsed.record : null;
    } catch {
      return null;
    }
  }

  /** Whether the store failed to open because its key can't be read. */
  const keyUnread = async (): Promise<boolean> =>
    phase.phase === "failed" &&
    deps.keys.read().then(
      () => false,
      () => true,
    );

  /** Unsent changes in copies set aside that `key` opens nothing of; `stopped` copies', whatever opens them, counted or not. */
  async function keptAside(
    key: DataKeyEntry | null,
    stopped: boolean,
  ): Promise<number> {
    const a = await getAdapter();
    let count = 0;
    for (const x of await a.asides()) {
      if (x.restoredAt !== null || !x.outbox) continue;
      if (x.reason === "stopped") {
        if (stopped) count += x.outbox;
        continue;
      }
      const opens =
        key !== null &&
        x.pocketId === key.pocketId &&
        (await opensAside(
          { adapter: a, provider: deps.provider },
          key,
          x.name,
        ));
      if (!opens) count += x.outbox;
    }
    return count;
  }

  /** `switchKey` and `adoptEpoch`: the open store replaced by `seed` under `entry`. */
  function moveStore(
    entry: DataKeyEntry,
    seed: StoreSeed | null,
    at: number,
    keepPrefs: boolean,
  ): Promise<LocalStore> {
    // Capture the last uploaded revision before yielding to the queue.
    const source = phase.phase === "ready" ? phase.store : null;
    const expected = storeRevision(source?.state ?? null);
    return serial(async () => {
      checkJob(at);
      const a = await getAdapter();
      const pending = await checkSwitchTarget(a, entry);
      if (!source) {
        // A switch already committed: what is there is under this key.
        if (phase.phase === "ready" || (!pending && (await a.hasData())))
          throw new Error("rotation: unavailable store");
        return switchKeyNow(entry, null, false, Boolean(pending));
      }
      if (seed === null) throw new Error("rotation: the store is still here");
      return source.withWritesPaused(async () => {
        if (
          phase.phase !== "ready" ||
          phase.store !== source ||
          source.meta.pocketId !== entry.pocketId ||
          source.meta.epoch > entry.epoch ||
          storeRevision(source.state) !== expected
        ) {
          throw new Error("rotation: store changed before switch");
        }
        checkJob(at);
        return switchKeyNow(entry, seed, keepPrefs);
      });
    });
  }

  const controller: LocalController = {
    generation: () => generation,

    keysOpen: () => keysClosed === 0,

    whenKeysOpen: () =>
      keysClosed === 0
        ? Promise.resolve()
        : new Promise((resolve) => {
            keysWaiters.push(resolve);
          }),

    identity: () => identity,

    setDevice(deviceId, at = generation) {
      return serial(async () => {
        checkJob(at);
        const key = await deps.keys.read();
        if (!key || key.deviceId === deviceId) return;
        await deps.keys.save({ ...key, deviceId });
        if (identity) identity = { ...identity, deviceId };
      });
    },

    setRepairsAllowed(key, allowed) {
      repairs = { key, allowed };
      if (phase.phase === "ready") applyRepairs(phase.store);
    },

    closeKeys() {
      generation++;
      keysClosed++;
      let open = false;
      return () => {
        if (open) return;
        open = true;
        keysClosed--;
        if (keysClosed > 0) return;
        const waiters = keysWaiters;
        keysWaiters = [];
        for (const resolve of waiters) resolve();
      };
    },

    open() {
      if (phase.phase === "ready") return Promise.resolve(phase);
      opening ??= serial(async () => {
        // Asked while a key was saved or the budget removed: that work's
        // phase, read once it is done.
        try {
          if (phase.phase === "ready") return phase;
          // The cold start counts from here: the database's open included.
          const startedAt = (deps.perfNow ?? Date.now)();
          // The key's read overlaps the database's open.
          const keyRead = deps.keys.read();
          keyRead.catch(() => {}); // Awaited by openLocal; its failure is the open's.
          adapter ??= await deps.adapter();
          const a = adapter;
          const opened = await openLocal({
            ...openDeps(a, startedAt),
            keyRead,
          });
          if (opened.status === "ready") return await ready(opened, a);
          if (opened.status === "keyMissing" && opened.aside) {
            deps.log?.(`POCKET_STORE key missing ${opened.aside}`);
          }
          const next: LocalPhase = { phase: opened.status };
          setPhase(next);
          return next;
        } catch {
          const next: LocalPhase = { phase: "failed" };
          setPhase(next);
          return next;
        } finally {
          opening = null;
        }
      });
      return opening;
    },

    startWithKey(entry, initialMode, at = generation, restoring = false) {
      return serial(async () => {
        checkJob(at);
        adapter ??= await deps.adapter();
        const pending = await checkSwitchTarget(adapter, entry);
        // This key would open none of the store's rows, and the one that
        // does would be gone: such a store moves (`switchKey`, `setAside`).
        const held = await deps.keys.read();
        if (
          !pending &&
          held?.pocketId === entry.pocketId &&
          !(held.epoch === entry.epoch && sameKey(held, entry)) &&
          (await adapter.readMeta())?.pocketId === entry.pocketId
        )
          throw new Error("store: another key opens this store");
        checkJob(at);
        // A newly restored local Pocket must remain local on the first open,
        // even after a crash between the key save and the first imported row.
        // Never use this path to turn cloud sync on.
        if (initialMode === "local")
          await adapter.writePref(syncModePref(entry.pocketId), initialMode);
        const mark = markKey(RESTORING_PREF, entry.pocketId);
        if (restoring || (await adapter.readPref(mark)))
          await adapter.writePref(mark, restoring ? "1" : "");
        // The budget removed before is no reason to remove this key.
        if (await adapter.readPref(REMOVED_PREF))
          await adapter.removePref(REMOVED_PREF);
        await deps.keys.save(entry);
        const closed = phase.phase === "ready";
        if (phase.phase === "ready") {
          runner?.stop();
          runner = null;
          const store = phase.store;
          store.close();
          phase = { phase: "opening" };
          await store.settled();
        }
        try {
          const opened = await openWithKey(openDeps(adapter), entry);
          await ready(opened, adapter);
          return opened.store;
        } catch (error) {
          // Never `ready` on a closed store (R6): failed, as open() would
          // end, so Home's retry opens the saved key's store.
          // A first key (noKey, keyMissing) keeps its screen and its error.
          if (closed) setPhase({ phase: "failed" });
          throw error;
        }
      });
    },

    setAside(entry, at = generation) {
      return serial(async () => {
        checkJob(at);
        return failedOnError(() => setAsideNow(entry));
      });
    },

    async adoptEpoch(epoch, at = generation) {
      for (let pass = 0; pass < MAX_ADOPT_PASSES; pass++) {
        const key = await deps.keys.read();
        if (phase.phase !== "ready" || !key) throw new Error("store: not open");
        if (key.epoch === epoch) return;
        if (key.epoch > epoch) throw new Error("store: a lower epoch");
        const { store } = phase;
        const carried = await store.carried();
        const seed = await sealSeed(
          deps.provider,
          await deriveKeys(deps.provider, key.dataKey, epoch),
          key.pocketId,
          carried,
          new Set(carried.unsent),
        );
        // Changed while it was sealed: read again.
        const clocks = new Set(
          carried.records.map((r) => `${r.kind}:${r.id}:${r.hlc}`),
        );
        const now = RECORD_KINDS.flatMap((kind) =>
          store.state.records(kind).map((r) => `${kind}:${r.id}:${r.hlc}`),
        );
        if (now.length !== clocks.size || !now.every((r) => clocks.has(r)))
          continue;
        await moveStore({ ...key, epoch }, seed, at, true);
        return;
      }
      throw new Error("store: still changing");
    },

    switchKey: (entry, seed, at = generation) =>
      moveStore(entry, seed, at, false),

    getPhase: () => phase,
    getVersion: () => version,
    getStateVersion: () => stateVersion,
    getSyncStatus: () => runner?.getStatus() ?? IDLE_STATUS,

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    sync: () => runner,

    setOnline(next) {
      online = next;
      runner?.setOnline(next);
    },

    onForeground() {
      void runner?.onForeground();
    },

    async onBackground() {
      if (phase.phase !== "ready") return;
      await phase.store.background().catch(() => {
        // Written again at the next idle or pull.
      });
    },

    async discardUnsent(confirmation) {
      if (phase.phase !== "ready") return 0;
      const gone = await phase.store.discardOutbox(confirmation);
      await runner?.syncNow();
      return gone;
    },

    async keepOwnUnsent(home) {
      if (phase.phase !== "ready") return 0;
      const size = await phase.store.keepOwnUnsent(home);
      await runner?.syncNow();
      return size;
    },

    async unsentRecords() {
      if (phase.phase !== "ready") return [];
      const store = phase.store;
      const a = await getAdapter();
      const newest = new Map<string, LocalRecord>();
      const keep = (r: LocalRecord) => {
        const k = `${r.kind}:${r.id}`;
        const held = newest.get(k);
        if (!held || compareAge(held, r) < 0) newest.set(k, r);
      };
      for (const r of await store.unsentRecords()) keep(r);
      const waiting = (await a.asides()).filter(
        (x) => x.restoredAt === null && x.outbox > 0,
      );
      if (waiting.length > 0) {
        const key = await deps.keys.read();
        if (key) {
          const keys = await deriveKeys(deps.provider, key.dataKey, key.epoch);
          for (const aside of waiting) {
            for (const row of await a.readAsideOutbox(aside.name)) {
              const r = await openFor(keys, store.meta.pocketId, row);
              if (r) keep(r);
            }
          }
        }
      }
      return [...newest.values()];
    },

    async pocketPref(name) {
      await launched();
      if (phase.phase !== "ready") return null;
      const a = await getAdapter();
      const value = await a.readPref(markKey(name, phase.store.meta.pocketId));
      return value ? value : null;
    },

    setPocketPref(name, value) {
      const expected = phase;
      return serial(async () => {
        if (phase !== expected || expected.phase !== "ready") return;
        const a = await getAdapter();
        await a.writePref(
          markKey(name, expected.store.meta.pocketId),
          value ?? "",
        );
      });
    },

    setSyncMode(next) {
      // A late preference write must never change a replacement runner.
      // Keep the write and runner update together, before or after a wipe.
      const expected = phase;
      return serial(async () => {
        if (phase !== expected) return;
        if (expected.phase === "ready") {
          await adapter?.writePref(
            syncModePref(expected.store.meta.pocketId),
            next,
          );
        }
        mode = next;
        runner?.setSyncMode(next);
      });
    },

    async syncMode() {
      await launched();
      return mode;
    },

    firstEnvelope() {
      return phase.phase === "ready"
        ? (firstEnvelopes.get(phase.store.meta.pocketId) ?? null)
        : null;
    },

    setFirstEnvelope(pocketId, state, at = generation) {
      return serial(async () => {
        checkJob(at);
        const a = await getAdapter();
        await a.writePref(firstEnvelopePref(pocketId), state ?? "");
        if (state === null) firstEnvelopes.delete(pocketId);
        else firstEnvelopes.set(pocketId, state);
        emit();
        if (state === null) void runner?.syncNow();
      });
    },

    async lockedMode() {
      await launched();
      if (phase.phase !== "keyMissing" && !(await keyUnread())) return null;
      const a = await getAdapter();
      const held = new Set<Id>();
      for (const x of await a.asides())
        if (
          x.pocketId !== null &&
          x.restoredAt === null &&
          x.reason !== "stopped"
        )
          held.add(x.pocketId);
      const meta = await a.readMeta();
      if (meta) held.add(meta.pocketId);
      let found: LockedMode = { syncMode: "cloud", dataHome: false };
      for (const id of held) {
        if ((await a.readPref(syncModePref(id))) !== "local") continue;
        if (!(await a.readPref(markKey(SYNC_STOPPED_PREF, id))))
          return { syncMode: "local", dataHome: true };
        const keptOn = await a.readPref(markKey(HOME_LABEL_PREF, id));
        found = {
          syncMode: "local",
          dataHome: false,
          ...(keptOn ? { keptOn } : {}),
        };
      }
      return found;
    },

    async keptUnread(entry) {
      await launched();
      return keptAside(entry ?? (await deps.keys.read()), false);
    },

    async leftAside() {
      await launched();
      return keptAside(await deps.keys.read().catch(() => null), true);
    },

    keyUnread,

    async unsentCount() {
      await launched();
      const a = await getAdapter();
      const asides = await a.asides();
      const waiting = asides
        .filter((x) => x.restoredAt === null)
        .reduce((sum, x) => sum + x.outbox, 0);
      return (await a.outboxCount()) + waiting;
    },

    wipe(options) {
      return serial(() => failedOnError(() => wipeNow(options)));
    },
  };

  /**
   * Every waiting stopped aside's unsent rows the saved (old) key opens,
   * sealed again under `entry`'s key (`switchKey`); the rest kept as they
   * were.
   */
  async function resealAsides(a: SqliteAdapter, entry: DataKeyEntry) {
    const outboxes = new Map<string, SealedRow[]>();
    // Stopped copies only: never resumed, their outbox is all that is read
    // (the export). A `key_missing` copy waits whole for its own key's
    // restore: its outbox under another key than its journal would open half.
    const waiting = (await a.asides()).filter(
      (x) => x.reason === "stopped" && x.restoredAt === null && x.outbox > 0,
    );
    if (waiting.length === 0) return outboxes;
    const old = await deps.keys.read();
    const next = await deriveKeys(deps.provider, entry.dataKey, entry.epoch);
    const before = old
      ? {
          keys: await deriveKeys(deps.provider, old.dataKey, old.epoch),
          pocketId: old.pocketId,
        }
      : null;
    for (const aside of waiting) {
      const rows: SealedRow[] = [];
      let kept = 0;
      for (const row of await a.readAsideOutbox(aside.name)) {
        const r = before
          ? await openFor(before.keys, before.pocketId, row)
          : null;
        if (r) {
          rows.push(await sealFor(next, entry.pocketId, r));
        } else {
          rows.push(row);
          kept += 1;
        }
      }
      outboxes.set(aside.name, rows);
      if (kept > 0) {
        deps.log?.(`POCKET_STORE aside ${aside.name} ${kept} not sealed again`);
      }
    }
    return outboxes;
  }

  /**
   * `work`, ending in `failed` (the listeners told) when it throws with no
   * store open (R6): never a silent `opening`, never `ready` on a closed
   * store. Home's failed state asks `open()` again.
   */
  async function failedOnError<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (phase.phase !== "ready") setPhase({ phase: "failed" });
      throw error;
    }
  }

  /** `setAside`'s work, in its turn (`serial`). */
  async function setAsideNow(entry: DataKeyEntry): Promise<LocalStore> {
    const a = await getAdapter();
    await checkSwitchTarget(a, entry);
    let unsent: LocalRecord[] = [];
    runner?.stop();
    runner = null;
    if (phase.phase === "ready") {
      const store = phase.store;
      // The writes already queued land first, then nothing more.
      // Queue the export behind accepted writes and close admission before
      // yielding. A failed export must leave the original copy recoverable.
      const exportRows = store.unsentRecords();
      store.close();
      phase = { phase: "opening" };
      unsent = await exportRows;
      if (unsent.length !== store.outboxCount)
        throw new Error("Unreadable outbox");
    }
    const forget = [
      syncModePref(entry.pocketId),
      firstEnvelopePref(entry.pocketId),
      ...[...STORE_MARKS, RESTORING_PREF].map((name) =>
        markKey(name, entry.pocketId),
      ),
    ];
    if (await a.hasData()) {
      let own: SealedRow[] | null = null;
      try {
        const keys = await deriveKeys(
          deps.provider,
          entry.dataKey,
          entry.epoch,
        );
        own = await Promise.all(
          unsent.map((r) => sealFor(keys, entry.pocketId, r)),
        );
      } catch {
        // Kept as they were: still counted, not exportable.
        deps.log?.("POCKET_STORE aside not sealed again");
      }
      const outboxes = await resealAsides(a, entry);
      // As in `switchKeyNow`: from the commit on, only this key opens here.
      const target = await switchMark(entry);
      await deps.keys.stage(entry);
      await a.moveAside("stopped", { target, outboxes, own, forget });
    } else {
      for (const key of forget) await a.writePref(key, "");
    }
    firstEnvelopes.delete(entry.pocketId);
    mode = "cloud";
    await deps.keys.save(entry);
    const opened = await openWithKey(openDeps(a), entry);
    await deps.keys.unstage().catch(() => {});
    await ready(opened, a);
    return opened.store;
  }

  /** `SWITCH_PREF`'s value for `entry`: at the epoch kept now, the target alone can't tell the two keys apart. */
  async function switchMark(entry: DataKeyEntry): Promise<string> {
    const held = await deps.keys.read();
    const replaced =
      firstEnvelopes.get(entry.pocketId) === "refused" ||
      (held?.epoch === entry.epoch && !sameKey(held, entry));
    return `${replaced ? "confirm:" : ""}${switchTarget(entry)}`;
  }

  /**
   * `switchKey`'s work, in its turn (`serial`). Failing once the old store
   * closed, the store opens again as `wipe` does (`open()`, the listeners
   * told). Until the swap commits the old store is intact. After it, only
   * the target opens: `open()` takes the staged key.
   */
  async function switchKeyNow(
    entry: DataKeyEntry,
    seed: StoreSeed | null,
    keepPrefs: boolean,
    alreadyRemoved = false,
  ): Promise<LocalStore> {
    const a = await getAdapter();
    runner?.stop();
    runner = null;
    if (phase.phase === "ready") {
      const store = phase.store;
      // The writes already queued land first, then nothing more.
      store.close();
      setPhase({ phase: "opening" });
      await store.settled();
    }
    try {
      if (!alreadyRemoved) {
        const outboxes = await resealAsides(a, entry);
        const target = await switchMark(entry);
        // Kept before the old store goes: from the commit on, this is the
        // key of everything here.
        await deps.keys.stage(entry);
        await a.removeStore({
          target,
          outboxes,
          ...(seed ? { seed: seedCommit(seed) } : {}),
          keepPrefs,
        });
      }
      mode = "cloud";
      if (!keepPrefs) firstEnvelopes.clear();
      await deps.keys.save(entry);
      const opened = await openWithKey(openDeps(a), entry);
      await deps.keys.unstage().catch(() => {});
      await ready(opened, a);
      return opened.store;
    } catch (error) {
      // `ready()` sets the phase: read again, not narrowed.
      if (getPhaseNow().phase !== "ready") {
        setPhase({ phase: "opening" });
        void controller.open();
      }
      throw error;
    }
  }

  /** The phase now (`ready()` and the setters move it under an await). */
  function getPhaseNow(): LocalPhase {
    return phase;
  }

  /** `wipe`'s work, in its turn (`serial`). */
  async function wipeNow(options?: { keepAsides?: boolean }): Promise<void> {
    generation++;
    runner?.stop();
    runner = null;
    const a = await getAdapter();
    if (phase.phase === "ready") {
      const store = phase.store;
      // The writes already queued land first, then nothing more.
      store.close();
      phase = { phase: "opening" };
      await store.settled();
    }
    try {
      await a.removeEverything(options);
    } catch (error) {
      // Nothing removed: the store opens again, as it was.
      phase = { phase: "opening" };
      void controller.open();
      throw error;
    }
    await deps.keys.remove();
    await a.removePref(REMOVED_PREF).catch(() => {});
    mode = "cloud";
    firstEnvelopes.clear();
    identity = null;
    openKey = null;
    repairs = null;
    setPhase({ phase: "noKey" });
  }
  return controller;
}
