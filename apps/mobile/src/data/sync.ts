// Sending the queue and refreshing the cache, and the Sync status data
// (patterns.md § Sync status, pocket-components § Sync status).
import { useSyncExternalStore } from "react";
import { dataStore } from "./device";
import type { SyncStatus } from "./store";

export type { SyncState, SyncStatus } from "./store";

/** Send the queue now (it also goes by itself after each save, when the network returns and on foreground). */
export function syncNow(): Promise<void> {
  return dataStore().syncNow();
}

/**
 * Pull to refresh: send the queue, then fetch the bootstrap into the cache.
 * Rejects with the `ApiError` when the fetch fails (show _Le serveur ne répond
 * pas. Réessaie dans un moment._); the cache stays on screen.
 */
export function refresh(): Promise<void> {
  return dataStore().refresh();
}

/**
 * `idle`: nothing to show. `offline`: no connection (or the server can't be
 * reached), `queued` ops waiting. `sending`: a sync is in progress.
 * `failed`: `failed` ops were rejected (they wait for _Réessayer_).
 */
export function useSyncStatus(): SyncStatus {
  const store = dataStore();
  return useSyncExternalStore(
    store.subscribe,
    store.getStatus,
    store.getStatus,
  );
}
