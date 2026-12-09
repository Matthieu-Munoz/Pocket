// Sending the queue and refreshing the cache, and the Sync status data
// (patterns.md § Sync status, pocket-components § Sync status).
import { useEffect, useState, useSyncExternalStore } from "react";
import { dataStore } from "./device";
import {
  SENDING_SHOWN_AFTER_MS,
  type SyncStatus,
  shownSyncStatus,
} from "./store";

export type { SyncState, SyncStatus } from "./store";

/**
 * Send the queue now (it also goes by itself after each save, when the
 * network returns and on foreground). Failed ops stay failed: only
 * `retrySync` sends them again.
 */
export function syncNow(): Promise<void> {
  return dataStore().syncNow();
}

/**
 * The sync sheet's _Réessayer_: the failed ops on no transaction go again
 * (a skip failed by server errors, which no row shows and no row's
 * `retryFailed` can reach), then the queue is sent.
 */
export function retrySync(): Promise<void> {
  return dataStore().retryUnattached();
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
 * reached), `queued` ops waiting. `sending`: a sync has been in progress for
 * more than 300 ms (`shownSyncStatus`; a quicker one shows nothing new).
 * `failed`: `failed` ops were rejected (they wait for _Réessayer_).
 */
export function useSyncStatus(): SyncStatus {
  const store = dataStore();
  const status = useSyncExternalStore(
    store.subscribe,
    store.getStatus,
    store.getStatus,
  );
  const sending = status.state === "sending";
  // The status shown before the current send, and whether it has lasted.
  const [before, setBefore] = useState<SyncStatus>(status);
  const [lasted, setLasted] = useState(false);
  useEffect(() => {
    if (!sending) setBefore(status);
  }, [sending, status]);
  useEffect(() => {
    setLasted(false);
    if (!sending) return;
    const timer = setTimeout(() => setLasted(true), SENDING_SHOWN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [sending]);
  return shownSyncStatus(status, before, lasted ? SENDING_SHOWN_AFTER_MS : 0);
}
