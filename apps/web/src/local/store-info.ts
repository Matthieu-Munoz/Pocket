// Information also used before the leader opens the local database.
import type { Id } from "@pocket/shared";
import type { SyncStatus } from "./sync";

/** The IndexedDB database of a Pocket's store. */
export const storeDatabaseName = (pocketId: Id) => `pocket-store-${pocketId}`;

/**
 * Whether this copy can be read as the Pocket: it has pulled to the end
 * once (kept by the store, so a reload offline still counts), or Cloud
 * Sync is off (local only: the copy is the Pocket). Until then what it
 * lacks may only not have arrived yet: no screen reads it as an empty or
 * new budget, and nothing writes the settings record from defaults
 * (design §7.4).
 */
export function firstPullDone(sync: SyncStatus | null | undefined): boolean {
  if (!sync) return false;
  return sync.state === "off" || sync.pulled || sync.lastPulledAt !== null;
}
