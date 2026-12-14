// Launch: the local store and the session meet (local-first, wave LB). The
// root layout imports this module once. It binds the store to the auth
// (`bindLocalData`: unsent count, push, mode, wipe) and the session's token
// to the relay (`setLocalSession`), and lets the outbox go again after a new
// sign-in. Nothing opens here: the controller is created and opened on
// first use (a screen, or the account section asking what a sign-out would
// lose).
//
// The old cache (`pocket.db`) is bound too: its queue's unsent operations
// count for the sign-out, and the wipe empties it (old-cache.ts).
import { openDatabaseAsync } from "expo-sqlite";
import {
  auth,
  bindLocalData,
  getSessionToken,
  onUnauthorized,
  type SessionState,
} from "../auth";
import { localDataPortOf, type OldCachePort } from "./data-port";
import { localController, setLocalSession } from "./device";
import { clearOldCache, OLD_CACHE_DB_NAME, oldCacheUnsent } from "./old-cache";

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

const oldCache: OldCachePort = {
  unsent: () => withOldCache(oldCacheUnsent),
  clear: () => withOldCache(clearOldCache),
};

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
