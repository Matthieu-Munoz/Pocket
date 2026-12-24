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
// They read the tab's one store (`LocalStoreHost` in the root layout, opened
// by the keys gate for the session's device); outside a provider (a
// component test) they read nothing and a write is refused.
import {
  ApiError,
  type CommandInput,
  type CommandOutcome,
  type CommandType,
  type IsoDate,
  type LocalState,
  type ResultOf,
} from "@pocket/shared";
import { type DependencyList, useCallback, useMemo, useRef } from "react";
import {
  type LocalStoreHandle,
  NoLeaderError,
  firstPullDone as syncPulled,
  useOptionalStoreActions,
  useOptionalStoreSelect,
  usePinnedToday,
} from "@/local";
import { useRecordRevision, useToday } from "@/local/react";
import { ownChange } from "@/ui/pocket/own-change";

/**
 * Whether the screens can read the store: open, and past its first complete
 * pull (kept by the store across launches), or with sync off (local mode:
 * the copy is the Pocket). A new browser opens an empty store and fills it
 * from the relay, page by page; until the last page it may hold accounts
 * and lines but not yet the settings record, and would read as a Pocket
 * before setup (Premiers pas, the defaults). So the skeletons stay until
 * then, also while that pull fails (offline, failed, signed out): an
 * unpulled store never reads as the Pocket (design § 7.4).
 */
export function hasLoaded(
  snapshot: Pick<LocalStoreHandle, "phase" | "state" | "sync">,
): boolean {
  const { phase, state } = snapshot;
  if (phase !== "ready" || state === null) return false;
  return firstPullDone(snapshot);
}

/**
 * Whether this tab's store has pulled to the end once (or never will: sync
 * off), so what it lacks, the Pocket lacks too (`firstPullDone` of the
 * sync status, from the store's `lastPulledAt`).
 */
export function firstPullDone(
  snapshot: Pick<LocalStoreHandle, "sync">,
): boolean {
  return syncPulled(snapshot.sync);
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
  return commandDone(outcome).result;
}

/** The same with what the command wrote, for its _Annuler_ (`undoably`). */
export function commandDone<R>(outcome: CommandOutcome<R>): Done<R> {
  if ("error" in outcome) {
    throw new ApiError(STATUS[outcome.error], outcome.error, outcome.message);
  }
  return outcome;
}

type Done<R> = Exclude<CommandOutcome<R>, { error: unknown }>;

/** Runs a command in the store; resolves to its result, throws on a refusal. */
export type Run = <T extends CommandType>(
  command: Extract<CommandInput, { type: T }>,
) => Promise<ResultOf<T>>;

/** `Run`, answering what was written too. */
export type Send = <T extends CommandType>(
  command: Extract<CommandInput, { type: T }>,
) => Promise<Done<ResultOf<T>>>;

function useSend(): Send {
  const revision = useRecordRevision();
  const run = useOptionalStoreActions()?.run ?? null;
  return useCallback(
    async <T extends CommandType>(
      command: Extract<CommandInput, { type: T }>,
    ): Promise<Done<ResultOf<T>>> => {
      if (!run) throw new NoLeaderError();
      return ownChange(async () => commandDone(await run(command)), revision);
    },
    [run, revision],
  ) as Send;
}

const runOf = (send: Send): Run =>
  (async (command) => (await send(command)).result) as Run;

export function useRun(): Run {
  const send = useSend();
  return useMemo(() => runOf(send), [send]);
}

/**
 * The store's commands and its records as they are now (`state()` reads the
 * latest, after the writes a save made): what a multi-command save takes.
 */
export function useStoreWriter(): {
  run: Run;
  send: Send;
  state: () => LocalState;
} {
  const send = useSend();
  const state = useOptionalStoreSelect((s) => s?.state ?? null);
  const latest = useRef(state);
  latest.current = state;
  return useMemo(
    () => ({
      run: runOf(send),
      send,
      state: () => {
        if (!latest.current) throw new NoLeaderError();
        return latest.current;
      },
    }),
    [send],
  );
}

/** Whether the tab's store has pulled once (`firstPullDone`); false without one. */
export function useFirstPullDone(): boolean {
  return useOptionalStoreSelect((s) => s !== null && firstPullDone(s));
}

/** The records once the store can be read (`hasLoaded`), else null. */
export function useLoadedState(): LocalState | null {
  return useOptionalStoreSelect((s) => (s && hasLoaded(s) ? s.state : null));
}

/**
 * A view over the store, recomputed when the records change or a value in
 * `deps` does; null (the skeleton) until the store can be read.
 */
export function useLoadedBundle<T>(
  bundle: (state: LocalState) => T,
  deps: DependencyList = [],
): T | null {
  const loaded = useOptionalStoreSelect((s) => s !== null && hasLoaded(s));
  const state = useOptionalStoreSelect((s) => s?.state ?? null);
  const version = useOptionalStoreSelect((s) => s?.version ?? 0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: version and deps stand for bundle's inputs
  return useMemo(
    () => (loaded && state ? bundle(state) : null),
    [loaded, state, version, ...deps],
  );
}

/** Before the browser renders: nothing reads the store on the server. */
const SERVER_TODAY = "1970-01-01" as IsoDate;

/**
 * Today in Paris at the store's corrected clock (`useToday`: a browser set
 * to 2030 reads the relay's day, R4), or the server's pinned today (E2E).
 * The server render reads no store (the screens show their skeletons), so
 * it takes no clock.
 */
export function useLocalToday(): IsoDate {
  const pinned = usePinnedToday();
  const today = useToday();
  if (pinned) return pinned;
  if (typeof window === "undefined") return SERVER_TODAY;
  return today;
}
