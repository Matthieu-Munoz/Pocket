"use client";
// The browser's local store for the screens (plan, Task WS1, Step 2). The
// provider starts this tab's `TabStore` after mount (IndexedDB, Web Locks and
// BroadcastChannel exist only in the browser), so the server render and the
// first browser render read `opening`: screens show their skeletons until
// the phase is `ready`.
//
//   const store = useStore();          // phase, run, unlock, syncNow, retry…
//   const home = useBundle((s) => homeBundle(s, { today }), [today]);
import {
  type CommandInput,
  type CommandOutcome,
  type CommandType,
  type Id,
  type IsoDate,
  type LocalState,
  POCKET_TIME_ZONE,
  type ResultOf,
  todayIn,
} from "@pocket/shared";
import {
  createContext,
  type DependencyList,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { api } from "@/lib/api";
import type { DataKey } from "./key";
import { NoLeaderError, type TabSnapshot, TabStore } from "./tabs";
import { unsentInBrowser, wipeBrowserStore } from "./wipe";

/** What `useStore()` gives: the tab's snapshot and its actions. */
export type LocalStoreHandle = TabSnapshot & {
  /** Runs a command in the leader tab's store; rejects with `NoLeaderError` when not applied (no leader, not ready), `LeaderLostError` when the leader went away without answering (maybe applied). */
  run<T extends CommandType>(
    command: Extract<CommandInput, { type: T }>,
  ): Promise<CommandOutcome<ResultOf<T>>>;
  /** Unlocks with the data key, remembered on this browser or not. */
  unlock(key: DataKey, options: { remember: boolean }): Promise<void>;
  /** A sync now (pull to refresh, _Réessayer_). */
  syncNow(): void;
  /** After `failed`: tries to open the store again. */
  retry(): void;
  /** Sign-out and deletion: closes this tab's store, then deletes this browser's copy of the Pocket and its key. */
  wipe(): Promise<void>;
};

const OPENING: TabSnapshot = {
  phase: "opening",
  role: "follower",
  state: null,
  version: 0,
  sync: null,
  notes: [],
  error: null,
};

/** A session that has no device yet: nothing to open until keys-ux registers one. */
const LOCKED: TabSnapshot = { ...OPENING, phase: "locked" };

const noSubscription = () => () => {};

type ContextValue = {
  tab: TabStore | null;
  pocketId?: Id | null;
  deviceId?: Id | null;
  pinnedToday?: IsoDate | null;
};

const Context = createContext<ContextValue | null>(null);

export type LocalStoreProviderProps = {
  /** The session's Pocket; null while the session is still on its way (`opening`). */
  pocketId: Id | null;
  /** The session's device; null before it has registered one (the store stays `locked`). */
  deviceId: Id | null;
  /** `pageDevKey()` (server): POCKET_DEV_KEY outside production, else null. */
  devKey?: string | null;
  /** `todayOverride()` (server): the E2E suite's pinned today, else null. */
  pinnedToday?: IsoDate | null;
  children: ReactNode;
};

export function LocalStoreProvider({
  pocketId,
  deviceId,
  devKey = null,
  pinnedToday = null,
  children,
}: LocalStoreProviderProps) {
  const [tab, setTab] = useState<TabStore | null>(null);
  useEffect(() => {
    if (pocketId === null || deviceId === null) return;
    const started = TabStore.start({
      pocketId,
      deviceId,
      devKey,
      pinnedToday,
      client: api,
    });
    setTab(started);
    return () => {
      setTab(null);
      void started.close();
    };
  }, [pocketId, deviceId, devKey, pinnedToday]);
  const value = useMemo(
    () => ({ tab, pocketId, deviceId, pinnedToday }),
    [tab, pocketId, deviceId, pinnedToday],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/**
 * Who the host opens the store for, the session's Pocket and device, with
 * the server's per-request values (read at request time, never baked into
 * the prerendered shell).
 */
type Identity = {
  pocketId: Id;
  deviceId: Id | null;
  devKey?: string | null;
  pinnedToday?: IsoDate | null;
};

const SetIdentity = createContext<((identity: Identity) => void) | null>(null);

/**
 * The app layout's provider (plan, Task WT1): above the page and Add's
 * dialog alike, rendered at once (the shell waits for nothing). The
 * session's Pocket and device arrive later, from inside the page's Suspense
 * (`LocalStoreIdentity`); until then the store reads `opening`. One provider,
 * so one `TabStore` per tab, and Add's dialog stays outside the page's
 * Suspense: inside it, a soft navigation to /add waits on that boundary and
 * holds back every update meanwhile.
 */
export function LocalStoreHost({ children }: { children: ReactNode }) {
  const [identity, setIdentity] = useState<Identity | null>(null);
  const set = useMemo(
    () => (next: Identity) =>
      setIdentity((now) =>
        now?.pocketId === next.pocketId &&
        now.deviceId === next.deviceId &&
        (now.devKey ?? null) === (next.devKey ?? null) &&
        (now.pinnedToday ?? null) === (next.pinnedToday ?? null)
          ? now
          : next,
      ),
    [],
  );
  return (
    <SetIdentity.Provider value={set}>
      <LocalStoreProvider
        pocketId={identity?.pocketId ?? null}
        deviceId={identity?.deviceId ?? null}
        devKey={identity?.devKey ?? null}
        pinnedToday={identity?.pinnedToday ?? null}
      >
        {children}
      </LocalStoreProvider>
    </SetIdentity.Provider>
  );
}

/** Hands the session's Pocket and device to the `LocalStoreHost` above; renders nothing. */
export function LocalStoreIdentity({
  pocketId,
  deviceId,
  devKey = null,
  pinnedToday = null,
}: Identity) {
  const set = useContext(SetIdentity);
  if (!set) {
    throw new Error("LocalStoreIdentity: render inside a LocalStoreHost");
  }
  useEffect(
    () => set({ pocketId, deviceId, devKey, pinnedToday }),
    [set, pocketId, deviceId, devKey, pinnedToday],
  );
  return null;
}

/** This tab's store. Throws outside a `LocalStoreProvider`. */
export function useStore(): LocalStoreHandle {
  const context = useContext(Context);
  if (!context) {
    throw new Error("useStore: render inside a LocalStoreProvider");
  }
  const { tab, pocketId } = context;
  const idle =
    context.pocketId != null && context.deviceId === null ? LOCKED : OPENING;
  const snapshot = useSyncExternalStore(
    tab ? (listener) => tab.subscribe(listener) : noSubscription,
    () => tab?.snapshot ?? idle,
    () => idle,
  );
  return useMemo(
    () => ({
      ...snapshot,
      run: <T extends CommandType>(
        command: Extract<CommandInput, { type: T }>,
      ): Promise<CommandOutcome<ResultOf<T>>> =>
        tab ? tab.run(command) : Promise.reject(new NoLeaderError()),
      unlock: (key: DataKey, options: { remember: boolean }) =>
        tab ? tab.unlock(key, options) : Promise.reject(new NoLeaderError()),
      syncNow: () => tab?.syncNow(),
      retry: () => tab?.retry(),
      wipe: async () => {
        await tab?.close();
        if (pocketId) await wipeBrowserStore(pocketId);
      },
    }),
    [snapshot, tab, pocketId],
  );
}

/**
 * Today for the screens and their bundles: the server's pinned today (E2E),
 * else today in Paris, as the store's commands read it.
 */
export function useToday(): IsoDate {
  const context = useContext(Context);
  return (
    context?.pinnedToday ?? todayIn(POCKET_TIME_ZONE, new Date(Date.now()))
  );
}

/**
 * A view over the store (`views/*Bundle`), recomputed when the records
 * change or a value in `deps` does; null until the store is ready.
 */
export function useBundle<T>(
  bundle: (state: LocalState) => T,
  deps: DependencyList = [],
): T | null {
  const { state, version } = useStore();
  // `bundle` is a new closure each render: `deps` names what it reads.
  // biome-ignore lint/correctness/useExhaustiveDependencies: version and deps stand for bundle's inputs
  return useMemo(
    () => (state ? bundle(state) : null),
    [state, version, ...deps],
  );
}

/**
 * `wipe()` of this tab's store, or nothing outside a provider (a dialog
 * rendered on its own): sign-out and deletion call it either way.
 */
export function useLocalWipe(): () => Promise<void> {
  const context = useContext(Context);
  const tab = context?.tab ?? null;
  const pocketId = context?.pocketId;
  return useMemo(
    () => async () => {
      await tab?.close();
      if (pocketId) await wipeBrowserStore(pocketId);
    },
    [tab, pocketId],
  );
}

/**
 * How many changes this browser hasn't sent (its store's outbox), read
 * fresh each call; 0 outside a provider or before the session's Pocket is
 * known (nothing to wipe either). The sign-out dialog asks before losing them.
 */
export function useLocalUnsent(): () => Promise<number> {
  const context = useContext(Context);
  const pocketId = context?.pocketId;
  return useMemo(
    () => async () => (pocketId ? unsentInBrowser(pocketId) : 0),
    [pocketId],
  );
}
