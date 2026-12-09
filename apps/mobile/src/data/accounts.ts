// Comptes' data for screens (Phase 4 plan, Lane mobile-pots-data): accounts,
// pots with what they can still cover, loans, the transfers to make and the
// _Vérifié le_ dates, from the cache with the queue applied. The writes are
// in mutations.ts.
import { useMemo, useSyncExternalStore } from "react";
import { type AccountsData, accountsFrom } from "./accounts-data";
import { dataStore } from "./device";
import { useLocalData } from "./local";

export type { AccountsData, PotWithAvailable } from "./accounts-data";

/** Comptes' data; it moves at once with every queued write, online or not. */
export function useAccounts(): AccountsData {
  const store = dataStore();
  const { data } = useLocalData();
  const online = useSyncExternalStore(
    store.subscribe,
    store.isOnline,
    store.isOnline,
  );
  return useMemo(() => accountsFrom(data, online), [data, online]);
}
