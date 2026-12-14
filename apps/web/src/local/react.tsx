"use client";
// The browser's local store for the screens (plan, Task WS1, Step 2). The
// provider starts this tab's `TabStore` after mount (IndexedDB, Web Locks and
// BroadcastChannel exist only in the browser), so the server render and the
// first browser render read `opening`: screens show their skeletons until
// the phase is `ready`.
//
//   const store = useStore();          // phase, run, unlock, syncNow, retry…
//   const home = useBundle((s) => homeBundle(s, { today }), [today]);
import type {
  CommandInput,
  CommandOutcome,
  CommandType,
  Id,
  IsoDate,
  LocalState,
  ResultOf,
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

const noSubscription = () => () => {};

const Context = createContext<{ tab: TabStore | null } | null>(null);

export type LocalStoreProviderProps = {
  pocketId: Id;
  deviceId: Id;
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
  const value = useMemo(() => ({ tab }), [tab]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** This tab's store. Throws outside a `LocalStoreProvider`. */
export function useStore(): LocalStoreHandle {
  const context = useContext(Context);
  if (!context) {
    throw new Error("useStore: render inside a LocalStoreProvider");
  }
  const { tab } = context;
  const snapshot = useSyncExternalStore(
    tab ? (listener) => tab.subscribe(listener) : noSubscription,
    () => tab?.snapshot ?? OPENING,
    () => OPENING,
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
    }),
    [snapshot, tab],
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
