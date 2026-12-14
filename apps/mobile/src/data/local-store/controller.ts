// The phone's local store as the app sees it (local-first Tasks MS1, MS2):
// opened once at launch, then the sync runner over it. Pure of React and of
// native modules (device.ts binds those), so it is tested in Node.
//
// Phases: `opening`, then `ready` (the store and its sync), `noKey`
// (nothing here yet: the first run, pairing or the migration calls
// `startWithKey`), `keyMissing` (the store was moved aside: the restore
// screen), or `failed` (the database couldn't open; tried again by `open`).
import type {
  CryptoProvider,
  Id,
  IsoDate,
  LocalStore,
  SyncMode,
} from "@pocket/shared";
import type { DataKeyEntry, KeyStore } from "./key-store";
import { type LocalOpen, openLocal, openWithKey } from "./open-local";
import type { SqliteAdapter } from "./sqlite-adapter";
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
  today: () => IsoDate;
  newId: () => Id;
  perfNow?: () => number;
  /** `POCKET_COLD {ms}` and the like; never a key or a record. */
  log?: (line: string) => void;
  /** The civil date at a corrected wall-clock time (the sync's wipe). */
  todayAt?: SyncRunnerDeps["todayAt"];
  lastServerDate?: SyncRunnerDeps["lastServerDate"];
  onSyncOff?: SyncRunnerDeps["onSyncOff"];
  onUnauthorized?: SyncRunnerDeps["onUnauthorized"];
  timers?: SyncRunnerDeps["timers"];
};

/** The prefs key of the last known sync mode. */
export const SYNC_MODE_PREF = "syncMode";

const IDLE_STATUS: RelaySyncStatus = {
  state: "idle",
  outbox: 0,
  quarantine: 0,
  lastSyncedAt: null,
  error: null,
};

export type LocalController = {
  /** Opens the store (once; again after `failed`). */
  open(): Promise<LocalPhase>;
  /** Saves a new key (first run, pairing, the migration) and opens its store. */
  startWithKey(entry: DataKeyEntry): Promise<LocalStore>;
  getPhase(): LocalPhase;
  /** Bumped on every change to the state: the hooks' snapshot. */
  getVersion(): number;
  getSyncStatus(): RelaySyncStatus;
  subscribe(listener: () => void): () => void;
  sync(): SyncRunner | null;
  setOnline(online: boolean): void;
  /** The app comes back: a sync. */
  onForeground(): void;
  /** The app goes to the background: the snapshot is rewritten. */
  onBackground(): Promise<void>;
  /** The mode changed (`GET me`, local-only): kept for the next launch. */
  setSyncMode(mode: SyncMode): Promise<void>;
};

export function createLocalController(deps: ControllerDeps): LocalController {
  let phase: LocalPhase = { phase: "opening" };
  let opening: Promise<LocalPhase> | null = null;
  let version = 0;
  let online = true;
  let runner: SyncRunner | null = null;
  let adapter: SqliteAdapter | null = null;
  const listeners = new Set<() => void>();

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
    const saved = await a.readPref(SYNC_MODE_PREF).catch(() => null);
    const mode: SyncMode = saved === "local" ? "local" : "cloud";
    runner?.stop();
    runner = createSyncRunner({
      store,
      relay: deps.relay,
      outboxCount: () => a.outboxCount(),
      syncMode: () => mode,
      todayAt: deps.todayAt,
      now: deps.wallMs,
      lastServerDate: deps.lastServerDate,
      onSyncOff: deps.onSyncOff,
      onUnauthorized: deps.onUnauthorized,
      timers: deps.timers,
    });
    runner.subscribe(emit);
    store.subscribe(emit);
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
      keys: deps.keys,
      provider: deps.provider,
      wallMs: deps.wallMs,
      today: deps.today,
      newId: deps.newId,
      perfNow: deps.perfNow,
    };
  }

  return {
    open() {
      if (phase.phase === "ready") return Promise.resolve(phase);
      opening ??= (async () => {
        try {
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
          if (opened.status === "keyMissing") {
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
      })();
      return opening;
    },

    async startWithKey(entry) {
      adapter ??= await deps.adapter();
      await deps.keys.save(entry);
      if (phase.phase === "ready") {
        runner?.stop();
        phase.store.close();
      }
      const opened = await openWithKey(openDeps(adapter), entry);
      await ready(opened, adapter);
      return opened.store;
    },

    getPhase: () => phase,
    getVersion: () => version,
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

    async setSyncMode(mode) {
      await adapter?.writePref(SYNC_MODE_PREF, mode);
      runner?.setSyncMode(mode);
    },
  };
}
