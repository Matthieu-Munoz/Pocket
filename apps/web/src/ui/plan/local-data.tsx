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
  useStore,
} from "@/local";

/**
 * Whether the screens can read the store: open, and either holding records
 * or past the first pull. A new browser opens an empty store and fills it
 * from the relay: until then it would read as an empty Pocket (Premiers
 * pas, an empty Plan), so the skeletons stay, also while that pull fails
 * (offline, failed, signed out): an unpulled store never reads as an empty
 * Pocket (design § 7.4). Only with sync off (local mode) is the store read
 * as it is.
 */
export function hasLoaded(
  snapshot: Pick<LocalStoreHandle, "phase" | "state" | "sync">,
): boolean {
  const { phase, state } = snapshot;
  if (phase !== "ready" || state === null) return false;
  if (RECORD_KINDS.some((kind) => state.records(kind).length > 0)) return true;
  return firstPullDone(snapshot);
}

/**
 * Whether this tab's store has pulled to the end once (or never will: sync
 * off), so what it lacks, the Pocket lacks too.
 */
export function firstPullDone(
  snapshot: Pick<LocalStoreHandle, "sync">,
): boolean {
  const { sync } = snapshot;
  if (!sync) return false;
  return sync.lastSyncedAt !== null || sync.state === "off";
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

/**
 * The tab's store, as `LocalDataProvider` hands it down; null outside one
 * (a component test, a screen not on the store yet): a write is then
 * refused when used rather than the screen failing to render.
 */
const Handle = createContext<LocalStoreHandle | null>(null);

function StoreHandle({ children }: { children: ReactNode }) {
  const store = useStore();
  return <Handle.Provider value={store}>{children}</Handle.Provider>;
}

export function useRun(): Run {
  const run = useContext(Handle)?.run ?? null;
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
 * The store's commands and its records as they are now (`state()` reads the
 * latest, after the writes a save made): what a multi-command save takes.
 */
export function useStoreWriter(): {
  run: Run;
  state: () => LocalState;
} {
  const run = useRun();
  const state = useContext(Handle)?.state ?? null;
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

/** Whether the tab's store has pulled once (`firstPullDone`); false without one. */
export function useFirstPullDone(): boolean {
  const store = useContext(Handle);
  return store !== null && firstPullDone(store);
}

/** The records once the store can be read (`hasLoaded`), else null. */
export function useLoadedState(): LocalState | null {
  const store = useContext(Handle);
  return store && hasLoaded(store) ? store.state : null;
}

/**
 * A view over the store, recomputed when the records change or a value in
 * `deps` does; null (the skeleton) until the store can be read.
 */
export function useLoadedBundle<T>(
  bundle: (state: LocalState) => T,
  deps: DependencyList = [],
): T | null {
  const store = useContext(Handle);
  const loaded = store !== null && hasLoaded(store);
  const state = store?.state ?? null;
  const version = store?.version ?? 0;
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

/**
 * The tab's store for the session's Pocket and device. Without a device
 * (this browser hasn't registered one yet: keys-ux's phrase and pairing
 * pages do it) the pages render with no store: those that read it show
 * their skeletons, and their writes are refused. Inside another root it
 * adds nothing.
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
  const inside = useContext(Handle) !== null;
  if (inside) return children;
  if (!pocketId || !deviceId) {
    return (
      <TodayContext.Provider value={pinnedToday}>
        {children}
      </TodayContext.Provider>
    );
  }
  return (
    <TodayContext.Provider value={pinnedToday}>
      <LocalStoreProvider
        pocketId={pocketId}
        deviceId={deviceId}
        devKey={devKey}
        pinnedToday={pinnedToday}
      >
        <StoreHandle>{children}</StoreHandle>
      </LocalStoreProvider>
    </TodayContext.Provider>
  );
}
