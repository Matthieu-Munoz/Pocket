// Information also used before the leader opens the local database.
import type { Id, StoreMeta } from "@pocket/shared";
import { defaultIndexedDb, openExisting, requestResult } from "./idb";
import type { SyncStatus } from "./sync";

/** The store's object store of its own values (adapter.ts). */
export const STATE = "state";
/** The verifier of the key the store is under (`keyVerifier`: it opens and proves nothing). */
export const KEY_MARK = "key";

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

/**
 * What this browser holds of a Pocket's store: `none`, or the mark of the key
 * it is under (null: from before stores were marked) and that key's epoch.
 */
export async function storedKeyMark(
  pocketId: Id,
  idb: IDBFactory = defaultIndexedDb(),
): Promise<{ mark: string | null; epoch: number } | "none"> {
  const db = await openExisting(idb, storeDatabaseName(pocketId));
  if (!db) return "none";
  try {
    if (!db.objectStoreNames.contains(STATE)) return { mark: null, epoch: 0 };
    const state = db.transaction([STATE], "readonly").objectStore(STATE);
    const [mark, meta] = await Promise.all([
      requestResult(state.get(KEY_MARK)),
      requestResult(state.get("meta")),
    ]);
    return {
      mark: (mark as string | undefined) ?? null,
      epoch: (meta as StoreMeta | undefined)?.epoch ?? 0,
    };
  } finally {
    db.close();
  }
}
