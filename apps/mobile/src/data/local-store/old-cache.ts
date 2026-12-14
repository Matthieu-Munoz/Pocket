// The old cache, `pocket.db` (the last `GET bootstrap` and the queue of the
// phone before local-first), once the screens read the local store
// (local-first, Task RMT1). The first-run migration still reads its queue
// (`flushQueue`), so it stays until the phone's budget is removed: a
// sign-out counts its unsent operations with the store's (nothing is lost
// without the typed confirmation), and the wipe empties it with the store.
// Plain SQL over its own connection, so it works while the old store has
// the file open.
import type { SqlDb } from "../sqlite-storage";

/** The old cache's file (data/device.ts). */
export const OLD_CACHE_DB_NAME = "pocket.db";

type Db = Pick<SqlDb, "execAsync" | "getAllAsync">;

/** Table names, kept apart from the SQL so the icon scanner doesn't read them as symbols. */
const OLD_TABLES = "cache ops ops_unreadable".split(" ");

/** Rows of that table, 0 when the table isn't there (a phone that never had the old cache). */
async function count(db: Db, sql: string): Promise<number> {
  try {
    const rows = await db.getAllAsync<{ n: number }>(sql);
    return Number(rows[0]?.n ?? 0);
  } catch {
    return 0;
  }
}

/**
 * Operations the old queue holds that never reached the server: the
 * pending ones and the rows it could no longer read (kept, never sent).
 */
export async function oldCacheUnsent(db: Db): Promise<number> {
  const pending = await count(
    db,
    "SELECT COUNT(*) AS n FROM ops WHERE list = 'pending'",
  );
  const unreadable = await count(
    db,
    "SELECT COUNT(*) AS n FROM ops_unreadable",
  );
  return pending + unreadable;
}

/** Empties the old cache: its bootstrap, its queue, its unreadable rows. */
export async function clearOldCache(db: Db): Promise<void> {
  for (const table of OLD_TABLES) {
    try {
      await db.execAsync(`DELETE FROM ${table}`);
    } catch {
      // No such table: nothing to remove.
    }
  }
}
