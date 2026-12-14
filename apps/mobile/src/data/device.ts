// The old cache's store (Phase 6), wired to the device: SQLite (`pocket.db`),
// the network (expo-network) and the app coming back to the foreground
// (AppState). Only the owner's first-run migration reads it (keys/services.ts,
// sync.ts); the screens read the local store. The launch deletes `pocket.db`
// once the migration no longer needs it (local-store/startup.ts).
import {
  createApiClient,
  type FetchLike,
  type ResponseLike,
} from "@pocket/shared";
import * as Network from "expo-network";
import { openDatabaseAsync } from "expo-sqlite";
import { AppState } from "react-native";
import { API_URL } from "./api";
import { onOldStoreRelease } from "./local-store/old-store-release";
import { isOnline } from "./network";
import { createSqliteStorage } from "./sqlite-storage";
import { createMemoryStorage, deferredStorage, type Storage } from "./storage";
import { createDataStore, type DataStore, type StoreApi } from "./store";

const DB_NAME = "pocket.db";
/** A sync or bootstrap with no answer after this counts as a network failure (the batch is resent). */
const REQUEST_TIMEOUT_MS = 30_000;

/** SQLite once it opens; memory if it can't (the app still works, the queue just isn't kept). */
function deviceStorage(): Storage {
  const ready: Promise<Storage> = openDatabaseAsync(DB_NAME).then(
    (db) => createSqliteStorage(db),
    () => createMemoryStorage(),
  );
  return deferredStorage(ready);
}

const fetchWithTimeout: FetchLike = async (url, init) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res: ResponseLike = await fetch(url, {
      ...init,
      signal: controller.signal,
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
};

/** The store's calls (sync, bootstrap, the online plan writes, the month fetch), with a timeout. */
const syncApi: StoreApi = createApiClient({
  baseUrl: API_URL,
  fetch: fetchWithTimeout,
});

let store: DataStore | null = null;
/** Unhooks the store made by `dataStore()` from the network and the app's state. */
let unhook: (() => void) | null = null;

/** The store, created and wired on first use. */
export function dataStore(): DataStore {
  if (store) return store;
  const created = createDataStore({
    storage: deviceStorage(),
    api: syncApi,
  });
  store = created;

  void created.start();
  Network.getNetworkStateAsync().then(
    (state) => created.setOnline(isOnline(state)),
    () => {},
  );
  const network = Network.addNetworkStateListener((state) =>
    created.setOnline(isOnline(state)),
  );
  const foreground = AppState.addEventListener("change", (state) => {
    if (state === "active") void created.onForeground();
  });
  unhook = () => {
    network.remove();
    foreground.remove();
  };
  onOldStoreRelease(releaseDataStore);
  created.refresh().catch(() => {});

  return created;
}

/**
 * The sign-out's wipe (local-store/startup.ts, through
 * `releaseOldStore`), before it empties `pocket.db`: the store a migration
 * opened in memory this session lets go now, not at the next launch. Offline from here (it sends nothing more),
 * unhooked from the network and the foreground, its timers stopped; the
 * next `dataStore()` would read the emptied file afresh.
 */
export function releaseDataStore(): void {
  if (!store) return;
  store.setOnline(false);
  store.dispose();
  unhook?.();
  unhook = null;
  store = null;
}
