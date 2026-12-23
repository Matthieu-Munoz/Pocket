// The old cache, `pocket.db` (the last `GET bootstrap` and the queue of the
// phone before local-first). The screens read the local store (local-first,
// Task RMT1); only the owner's first-run migration still reads it (its
// queue goes through the legacy sync, keys/services.ts). Until the file
// goes, a sign-out counts its unsent operations with the store's (nothing
// is lost without the typed confirmation) and the wipe empties it with the
// store. The launch removes the file once the migration no longer needs it
// (`retireOldCache`). Plain SQL over its own connection, so it works while
// the old store has the file open.
import type { SqlDb } from "../sqlite-storage";

/** The old cache's file (data/device.ts). */
export const OLD_CACHE_DB_NAME = "pocket.db";

type Db = Pick<SqlDb, "execAsync" | "getAllAsync">;

/** Table names, kept apart from the SQL so the icon scanner doesn't read them as symbols. */
const OLD_TABLES = "cache ops ops_unreadable".split(" ");

/**
 * Rows of that table, 0 when the table isn't there (a phone that never had
 * the old cache). Any other failure (the file locked, unreadable) throws:
 * unknown is never read as nothing.
 */
async function count(db: Db, sql: string): Promise<number> {
  try {
    const rows = await db.getAllAsync<{ n: number }>(sql);
    return Number(rows[0]?.n ?? 0);
  } catch (error) {
    if (/no such table/i.test(String(error))) return 0;
    throw error;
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

/**
 * Whether the old cache holds anything of Phase 6: its bootstrap, an
 * operation (pending or sent), an unreadable row. Throws when unreadable.
 */
export async function oldCacheHolds(db: Db): Promise<boolean> {
  for (const table of OLD_TABLES) {
    if ((await count(db, `SELECT COUNT(*) AS n FROM ${table}`)) > 0) {
      return true;
    }
  }
  return false;
}

/** The launch's view of the old file and the migration (keys' progress). */
export type OldCacheRetirement = {
  /** Whether `pocket.db` is on the phone. */
  exists(): Promise<boolean>;
  /** The owner's migration on this phone: `done`, a step (`begun`), or null (none yet). */
  migration(): Promise<"done" | "begun" | null>;
  /** Whether the file holds Phase 6 data or a queue (`oldCacheHolds`). */
  holds(): Promise<boolean>;
  /** Pending (including failed) and quarantined operations on disk. */
  unsent(): Promise<number>;
  /** Deletes the file (refused while a connection has it open). */
  remove(): Promise<void>;
};

/**
 * Removes `pocket.db` once the migration no longer needs it: the migration
 * is done and the queue is empty, or none has begun and the phone holds
 * no Phase 6 data. A non-owner can also finish by skipping the migration.
 * That does not authorize discarding unsent changes. Never throws.
 */
export async function retireOldCache(
  deps: OldCacheRetirement,
): Promise<"absent" | "removed" | "kept"> {
  try {
    if (!(await deps.exists())) return "absent";
    const migration = await deps.migration();
    if (migration === "begun") return "kept";
    if (migration === "done" ? (await deps.unsent()) !== 0 : await deps.holds())
      return "kept";
    await deps.remove();
    return "removed";
  } catch {
    return "kept";
  }
}

/** A failed wipe must leave cleanup retryable, with the old owner retained. */
export async function clearOldCache(
  db: Db & Pick<SqlDb, "withTransactionAsync">,
): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const table of OLD_TABLES) {
      // An older schema can lack a table. Only skip tables with no rows;
      // DELETE errors (including those from triggers) must reach sign-out.
      if ((await count(db, `SELECT COUNT(*) AS n FROM ${table}`)) > 0) {
        await db.execAsync(`DELETE FROM ${table}`);
      }
    }
    if (await oldCacheHolds(db))
      throw new Error("old cache not empty after wipe");
  });
}
