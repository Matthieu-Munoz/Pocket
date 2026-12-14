// Launch: the local store and the session meet (local-first, wave LB). The
// root layout imports this module once. It binds the store to the auth
// (`bindLocalData`: unsent count, push, mode, wipe) and the session's token
// to the relay (`setLocalSession`), and lets the outbox go again after a new
// sign-in. Nothing opens here: the controller is created and opened on
// first use (a screen, or the account section asking what a sign-out would
// lose).
//
// The old cache (`pocket.db`) is bound too while it is on the phone: its
// queue's unsent operations count for the sign-out, and the wipe empties
// it (old-cache.ts). The launch deletes the file once the owner's migration
// no longer needs it (`retireOldCache`: the migration done, or none begun
// and nothing of Phase 6 in it); never before.
import { File } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import {
  defaultDatabaseDirectory,
  deleteDatabaseAsync,
  openDatabaseAsync,
} from "expo-sqlite";
import { createMigrationProgress } from "@/keys/migration-progress";
import {
  auth,
  bindLocalData,
  getSessionToken,
  onUnauthorized,
  type SessionState,
} from "../auth";
import { localDataPortOf, type OldCachePort } from "./data-port";
import { localController, setLocalSession } from "./device";
import {
  clearOldCache,
  OLD_CACHE_DB_NAME,
  oldCacheHolds,
  oldCacheUnsent,
  retireOldCache,
} from "./old-cache";

/** Its own connection to the old cache, closed once the work is done. */
async function withOldCache<T>(
  task: (db: Awaited<ReturnType<typeof openDatabaseAsync>>) => Promise<T>,
): Promise<T> {
  const db = await openDatabaseAsync(OLD_CACHE_DB_NAME);
  try {
    return await task(db);
  } finally {
    await db.closeAsync().catch(() => {});
  }
}

/** Whether `pocket.db` is on the phone (opening it would create it). */
function oldCacheExists(): boolean {
  const dir = String(defaultDatabaseDirectory);
  const uri = dir.startsWith("file://") ? dir : `file://${dir}`;
  return new File(`${uri}/${OLD_CACHE_DB_NAME}`).exists;
}

/** Unknown (the check failed) counts as there: never skipped silently. */
const oldCacheMayExist = () => {
  try {
    return oldCacheExists();
  } catch {
    return true;
  }
};

const oldCache: OldCachePort = {
  unsent: async () => (oldCacheMayExist() ? withOldCache(oldCacheUnsent) : 0),
  clear: async () => {
    if (oldCacheMayExist()) await withOldCache(clearOldCache);
  },
};

const migration = createMigrationProgress(SecureStore);

/** The old cache's fate at this launch (`kept` until the migration is past it). */
export const oldCacheRetired = retireOldCache({
  exists: async () => oldCacheExists(),
  migration: async () => {
    const saved = await migration.load();
    return saved === "done" ? "done" : saved === null ? null : "begun";
  },
  holds: () => withOldCache(oldCacheHolds),
  remove: () => deleteDatabaseAsync(OLD_CACHE_DB_NAME),
}).then((fate) => {
  if (fate === "removed") console.log("POCKET_OLD_CACHE removed");
  return fate;
});

const session = { getToken: getSessionToken, onUnauthorized };

bindLocalData(localDataPortOf(localController, oldCache));
setLocalSession(session);

let last: SessionState["status"] = auth.getState().status;
auth.subscribe((state) => {
  // Signed in again after an expiry or a sign-out: the outbox goes.
  if (state.status === "signedIn" && last !== "signedIn") {
    setLocalSession(session);
  }
  last = state.status;
});
