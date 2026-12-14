// Plan's, setup's and Comptes' data and writes on the phone's local store
// (local-first plan, Task RMP1): `usePocketData` in place of the old
// cache's `useLocalData` (same shape: `localDataOf` over the store's state,
// rebuilt after every change), `usePocketAccounts` in place of
// `useAccounts`, `usePlanBundle` for a month as Plan and the line editor
// read it, and `localApi`, the writes as commands.
import {
  type IsoDate,
  type LocalState,
  type MonthKey,
  type PlanBundle,
  planBundle,
} from "@pocket/shared";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { type AccountsData, accountsFrom } from "@/data/accounts-data";
import { type LocalPhase, useLocalPhase } from "@/data/local-store";
import { localController } from "@/data/local-store/device";
import type { LocalData } from "@/data/view";
import { createLocalApi } from "./local-api";
import { localDataOf } from "./local-data";

/**
 * A view of the store's state, rebuilt after every change (`useBundle`'s
 * job). The change count is read inside the build on purpose: the React
 * Compiler memoizes on the values a memo reads, not on its listed deps, and
 * the store's `state` is the same object after a write, so a build that
 * didn't read the count would stay on the state it first saw (the emulator
 * check: Plan kept 60 € after a 70 € override).
 */
export function useStoreView<T>(build: (state: LocalState) => T): T | null {
  const c = localController();
  const phase = useLocalPhase();
  const version = useSyncExternalStore(c.subscribe, c.getVersion, c.getVersion);
  return useMemo(() => viewAt(phase, version, build), [phase, version, build]);
}

function viewAt<T>(
  phase: LocalPhase,
  _version: number,
  build: (state: LocalState) => T,
): T | null {
  return phase.phase === "ready" ? build(phase.store.state) : null;
}

/** The open store as the local API runs commands on it, or null. */
function openStore() {
  const phase = localController().getPhase();
  return phase.phase === "ready" ? phase.store : null;
}

/** Every write of Plan, setup and Comptes: a command on the local store. */
export const localApi = createLocalApi(openStore);

export type PocketData = {
  data: LocalData | null;
  /** The store isn't open yet (opening, or the first run hasn't given it a key). */
  loading: boolean;
  /** The store couldn't be opened: _Réessayer_ opens it again (`retryOpen`). */
  failed: boolean;
};

/**
 * The last `localDataOf`, by the controller's change count: a screen and its
 * parts each read the phone's data, and build it once per change.
 */
let built: {
  version: number;
  state: LocalState;
  today: IsoDate;
  data: LocalData;
} | null = null;

function localDataNow(state: LocalState, today: IsoDate): LocalData {
  const version = localController().getVersion();
  if (
    built?.version === version &&
    built.state === state &&
    built.today === today
  )
    return built.data;
  const data = localDataOf(state, today, new Date().toISOString());
  built = { version, state, today, data };
  return data;
}

/** The phone's data from the local store; null until it is open. */
export function usePocketData(today: IsoDate): PocketData {
  const build = useCallback(
    (state: LocalState) => localDataNow(state, today),
    [today],
  );
  const data = useStoreView(build);
  const { phase } = useLocalPhase();
  return useMemo(
    () => ({
      data,
      loading: data === null && phase !== "failed",
      failed: phase === "failed",
    }),
    [data, phase],
  );
}

/** Opens the store again after a failed open (_Réessayer_). */
export function retryOpen(): void {
  void localController().open();
}

/** Whether the network says the phone is connected (Comptes' `offline` state). */
function useConnected(): boolean {
  const c = localController();
  const status = useSyncExternalStore(
    c.subscribe,
    c.getSyncStatus,
    c.getSyncStatus,
  );
  return status.state !== "offline";
}

/** Comptes' accounts, pots, loans and transfers to make, from the store. */
export function usePocketAccounts(data: LocalData | null): AccountsData {
  const online = useConnected();
  return useMemo(() => accountsFrom(data, online), [data, online]);
}

/** A month as Plan reads it (`planBundle`): the plan, its carries, its close. */
export function usePlanBundle(
  today: IsoDate,
  month: MonthKey,
): PlanBundle | null {
  const build = useCallback(
    (state: LocalState) => planBundle(state, { today, month }),
    [today, month],
  );
  return useStoreView(build);
}
