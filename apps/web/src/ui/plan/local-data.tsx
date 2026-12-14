"use client";
// Plan, setup and Comptes on the browser's local store (local-first plan,
// Task WP1): the screens read bundles over the store's records and write
// through `store.run`; a write shows at once, since the store's state
// changes, so no screen asks the server again (`router.refresh()` is gone).
//
//   const today = useLocalToday();
//   const plan = useLoadedBundle((s) => planBundle(s, { today, month }), [today, month]);
//   const run = useRun();
//   await run({ type: "group.archive", id });   // throws ApiError on a refusal
//
// `LocalDataRoot` (server: `local-root.tsx`) starts the tab's store for the
// session's Pocket and device; inside another one it adds nothing.
import {
  ApiError,
  type CommandInput,
  type CommandOutcome,
  type CommandType,
  type Id,
  type IsoDate,
  type LocalState,
  POCKET_TIME_ZONE,
  RECORD_KINDS,
  type ResultOf,
  todayIn,
} from "@pocket/shared";
import {
  createContext,
  type DependencyList,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
} from "react";
import {
  type LocalStoreHandle,
  LocalStoreProvider,
  NoLeaderError,
  type SyncState,
  useStore,
} from "@/local";

/**
 * Whether the screens can read the store: open, and either holding records
 * or past the first pull. A new browser opens an empty store and fills it
 * from the relay: until then it would read as an empty Pocket (Premiers
 * pas, an empty Plan), so the skeletons stay. When no pull can come
 * (offline, sync off, failed), the store is read as it is.
 */
export function hasLoaded(
  snapshot: Pick<LocalStoreHandle, "phase" | "state" | "sync">,
): boolean {
  const { phase, state, sync } = snapshot;
  if (phase !== "ready" || state === null) return false;
  if (RECORD_KINDS.some((kind) => state.records(kind).length > 0)) return true;
  if (!sync) return false;
  if (sync.lastSyncedAt !== null) return true;
  const noPull: readonly SyncState[] = [
    "offline",
    "off",
    "signedOut",
    "failed",
  ];
  return noPull.includes(sync.state);
}

const STATUS: Record<"invalid" | "not_found" | "conflict", number> = {
  invalid: 400,
  not_found: 404,
  conflict: 409,
};

/**
 * A command's result; a refusal thrown as the API's error (its status and
 * French message), so the screens' `apiErrorMessage` reads it as before.
 */
export function commandResult<R>(outcome: CommandOutcome<R>): R {
  if ("error" in outcome) {
    throw new ApiError(STATUS[outcome.error], outcome.error, outcome.message);
  }
  return outcome.result;
}

/** Runs a command in the store; resolves to its result, throws on a refusal. */
export type Run = <T extends CommandType>(
  command: Extract<CommandInput, { type: T }>,
) => Promise<ResultOf<T>>;

export function useRun(): Run {
  const run = useOptionalStore()?.run ?? null;
  return useCallback(
    async <T extends CommandType>(
      command: Extract<CommandInput, { type: T }>,
    ): Promise<ResultOf<T>> => {
      if (!run) throw new NoLeaderError();
      return commandResult(await run(command));
    },
    [run],
  ) as Run;
}

/**
 * The store, or null outside a provider: a write action rendered where no
 * store is (a component test, a screen not on the store yet) is refused
 * when used rather than failing to render. Whether a provider is there
 * never changes between two renders of a component, so the hooks inside
 * `useStore` keep their order.
 */
function useOptionalStore(): LocalStoreHandle | null {
  try {
    return useStore();
  } catch {
    return null;
  }
}

/**
 * The store's commands and its records as they are now (`state()` reads the
 * latest, after the writes a save made): what a multi-command save takes.
 */
export function useStoreWriter(): {
  run: Run;
  state: () => LocalState;
} {
  const run = useRun();
  const state = useOptionalStore()?.state ?? null;
  const latest = useRef(state);
  latest.current = state;
  return useMemo(
    () => ({
      run,
      state: () => {
        if (!latest.current) throw new NoLeaderError();
        return latest.current;
      },
    }),
    [run],
  );
}

/** The records once the store can be read (`hasLoaded`), else null. */
export function useLoadedState(): LocalState | null {
  const store = useStore();
  return hasLoaded(store) ? store.state : null;
}

/**
 * A view over the store, recomputed when the records change or a value in
 * `deps` does; null (the skeleton) until the store can be read.
 */
export function useLoadedBundle<T>(
  bundle: (state: LocalState) => T,
  deps: DependencyList = [],
): T | null {
  const store = useStore();
  const loaded = hasLoaded(store);
  const { state, version } = store;
  // biome-ignore lint/correctness/useExhaustiveDependencies: version and deps stand for bundle's inputs
  return useMemo(
    () => (loaded && state ? bundle(state) : null),
    [loaded, state, version, ...deps],
  );
}

const TodayContext = createContext<IsoDate | null>(null);

/** Before the browser renders: nothing reads the store on the server. */
const SERVER_TODAY = "1970-01-01" as IsoDate;

/**
 * Today in Paris, or the server's pinned today (E2E). The server render
 * reads no store (the screens show their skeletons), so it takes no clock.
 */
export function useLocalToday(): IsoDate {
  const pinned = useContext(TodayContext);
  if (pinned) return pinned;
  if (typeof window === "undefined") return SERVER_TODAY;
  return todayIn(POCKET_TIME_ZONE, new Date());
}

const Inside = createContext(false);

/**
 * The tab's store for the session's Pocket and device. Without a device
 * (this browser hasn't registered one yet: keys-ux), nothing reads yet and
 * the page waits; inside another root it adds nothing.
 */
export function LocalDataProvider({
  pocketId,
  deviceId,
  devKey,
  pinnedToday,
  children,
}: {
  pocketId: Id | null;
  deviceId: Id | null;
  devKey: string | null;
  pinnedToday: IsoDate | null;
  children: ReactNode;
}) {
  const inside = useContext(Inside);
  if (inside) return children;
  if (!pocketId || !deviceId) {
    return <div hidden data-skeleton="" />;
  }
  return (
    <Inside.Provider value={true}>
      <TodayContext.Provider value={pinnedToday}>
        <LocalStoreProvider
          pocketId={pocketId}
          deviceId={deviceId}
          devKey={devKey}
          pinnedToday={pinnedToday}
        >
          {children}
        </LocalStoreProvider>
      </TodayContext.Provider>
    </Inside.Provider>
  );
}
