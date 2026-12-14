// Plan's, setup's and Comptes' data and writes on the phone's local store
// (local-first plan, Task RMP1): `usePocketData` in place of the old
// cache's `useLocalData` (same shape: the one `localDataOf`, ui/home/
// local-data.ts, over the store's state, built once per change and shared
// with Home's screens), `usePocketAccounts` in place of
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
import { useBundle, useLocalPhase } from "@/data/local-store";
import { localController } from "@/data/local-store/device";
import type { LocalData } from "@/data/view";
import { cachedLocalData } from "../home/store-data";
import { createLocalApi } from "./local-api";

/** A view of the store's state, rebuilt after every change to it (`useBundle`). */
export function useStoreView<T>(build: (state: LocalState) => T): T | null {
  return useBundle(build);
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
  /**
   * The store isn't open yet (opening, or the first run hasn't given it a
   * key). Never for ever: with no key or the key gone, the keys redirect
   * (keys/launch-hook.ts) sends the phone to the first run or the restore,
   * wherever it opened (launch-hook.test.ts).
   */
  loading: boolean;
  /** The store couldn't be opened: _Réessayer_ opens it again (`retryOpen`). */
  failed: boolean;
};

/** The phone's data from the local store; null until it is open. */
export function usePocketData(today: IsoDate): PocketData {
  const build = useCallback(
    (state: LocalState) => cachedLocalData(state, today),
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
