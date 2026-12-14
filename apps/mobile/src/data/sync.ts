// The old cache's queue (Phase 6), sent through the legacy sync. Only the
// owner's first-run migration uses it (keys/services.ts: the Phase 6 queue
// goes before the export is read); every screen syncs the local store
// through the relay (`@/data/local-store`).
import { dataStore } from "./device";

/** Sends the old queue now. Failed ops stay failed. */
export function syncNow(): Promise<void> {
  return dataStore().syncNow();
}
