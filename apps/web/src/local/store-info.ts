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

/** A Pocket's store as this browser holds it, read without its key. */
export type StoredKey = {
  /** The mark of the key it is under, null from before stores were marked. */
  mark: string | null;
  /** That key's epoch: unmarked, its last row's. 0: it holds nothing yet. */
  epoch: number;
  /** Its changes no relay has, the rows of an older key it keeps aside included. */
  unsent: number;
};

/**
 * What only this browser has: its outbox, and the rows it can't read of an
 * older key than its own (the relay dropped them when the key changed).
 */
export async function unsentIn(tx: IDBTransaction): Promise<number> {
  const [outbox, aside] = await Promise.all([
    requestResult(tx.objectStore("outbox").count()),
    asideIn(tx),
  ]);
  return outbox + aside;
}

export async function asideIn(tx: IDBTransaction): Promise<number> {
  const [rows, meta] = await Promise.all([
    requestResult<{ epoch: number }[]>(tx.objectStore("quarantine").getAll()),
    requestResult<StoreMeta | undefined>(tx.objectStore(STATE).get("meta")),
  ]);
  return rows.filter((row) => row.epoch < (meta?.epoch ?? 0)).length;
}

export async function storedKeyMark(
  pocketId: Id,
  idb: IDBFactory = defaultIndexedDb(),
): Promise<StoredKey | "none"> {
  const db = await openExisting(idb, storeDatabaseName(pocketId));
  if (!db) return "none";
  try {
    const names = db.objectStoreNames;
    if (!names.contains(STATE)) return { mark: null, epoch: 0, unsent: 0 };
    const tx = db.transaction([...names], "readonly");
    const state = tx.objectStore(STATE);
    const last = tx
      .objectStore("journal")
      .index("seq")
      .openCursor(null, "prev");
    const [mark, meta, snapshot, row, unsent] = await Promise.all([
      requestResult(state.get(KEY_MARK)),
      requestResult(state.get("meta")),
      requestResult(tx.objectStore("snapshot").get("snapshot")),
      requestResult(last),
      unsentIn(tx),
    ]);
    const own = (meta as StoreMeta | undefined)?.epoch ?? 0;
    return {
      mark: (mark as string | undefined) ?? null,
      epoch: mark ? own : (row?.value.row.epoch ?? snapshot?.epoch ?? own),
      unsent,
    };
  } finally {
    db.close();
  }
}
