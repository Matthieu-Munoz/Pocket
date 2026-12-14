// The old cache's file on the phone (`pocket.db`), read on its own connection
// and never created: the launch's retirement (startup.ts) and the owner's
// migration (keys/services.ts) check it is there before opening it, since
// expo-sqlite creates a file it opens.
import { File } from "expo-file-system";
import { defaultDatabaseDirectory, openDatabaseAsync } from "expo-sqlite";
import { OLD_CACHE_DB_NAME } from "./old-cache";

/** Whether `pocket.db` is on the phone (opening it would create it). */
export function oldCacheExists(): boolean {
  const dir = String(defaultDatabaseDirectory);
  const uri = dir.startsWith("file://") ? dir : `file://${dir}`;
  return new File(`${uri}/${OLD_CACHE_DB_NAME}`).exists;
}

/** Unknown (the check failed) counts as there: never skipped silently. */
export const oldCacheMayExist = (): boolean => {
  try {
    return oldCacheExists();
  } catch {
    return true;
  }
};

/** Its own connection to the old cache, closed once the work is done. */
export async function withOldCache<T>(
  task: (db: Awaited<ReturnType<typeof openDatabaseAsync>>) => Promise<T>,
): Promise<T> {
  const db = await openDatabaseAsync(OLD_CACHE_DB_NAME);
  try {
    return await task(db);
  } finally {
    await db.closeAsync().catch(() => {});
  }
}
