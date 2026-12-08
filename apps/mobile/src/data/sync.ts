// Sending the queue and refreshing the cache, and the Sync status data
// (patterns.md § Sync status, pocket-components § Sync status).
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { dataStore } from "./device";
import {
  SENDING_SHOWN_AFTER_MS,
  type SyncStatus,
  shownSyncStatus,
} from "./store";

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
  // When the current send started, and what was shown before it.
  const since = useRef<number | null>(null);
  const before = useRef<SyncStatus>(status);
  const [, setTick] = useState(0);
  if (sending && since.current === null) since.current = Date.now();
  if (!sending) since.current = null;
  useEffect(() => {
    if (!sending) return;
    // Re-render once the threshold passes, to show `sending` then.
    const timer = setTimeout(
      () => setTick((n) => n + 1),
      SENDING_SHOWN_AFTER_MS,
    );
    return () => clearTimeout(timer);
  }, [sending]);
  const sendingFor = since.current === null ? 0 : Date.now() - since.current;
  const shown = shownSyncStatus(status, before.current, sendingFor);
  useEffect(() => {
    before.current = shown;
  });
  return shown;
}
