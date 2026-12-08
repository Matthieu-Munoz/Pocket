// The app's one data store, wired to the device: SQLite (`pocket.db`), the
// network (expo-network) and the app coming back to the foreground
// (AppState). Screens don't import this file: they use local.ts, mutations.ts
// and sync.ts.
import {
  type ApiClient,
  createApiClient,
  type FetchLike,
  type ResponseLike,
} from "@pocket/shared";
import * as Network from "expo-network";
import { openDatabaseAsync } from "expo-sqlite";
import { AppState } from "react-native";
import { API_URL } from "./api";
import { createSqliteStorage } from "./sqlite-storage";
import { createMemoryStorage, type Storage } from "./storage";
import { createDataStore, type DataStore } from "./store";

const DB_NAME = "pocket.db";
/** A sync or bootstrap with no answer after this counts as a network failure (the batch is resent). */
const REQUEST_TIMEOUT_MS = 30_000;

/** SQLite once it opens; memory if it can't (the app still works, the queue just isn't kept). */
function deviceStorage(): Storage {
  const ready: Promise<Storage> = openDatabaseAsync(DB_NAME).then(
    (db) => createSqliteStorage(db),
    () => createMemoryStorage(),
  );
  return {
    loadCache: () => ready.then((s) => s.loadCache()),
    saveCache: (bootstrap) => ready.then((s) => s.saveCache(bootstrap)),
    loadQueue: () => ready.then((s) => s.loadQueue()),
    saveQueue: (queue) => ready.then((s) => s.saveQueue(queue)),
  };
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

/** Sync and bootstrap calls, with a timeout. */
const syncApi: Pick<ApiClient, "sync" | "bootstrap"> = createApiClient({
  baseUrl: API_URL,
  fetch: fetchWithTimeout,
});

function isOnline(state: Network.NetworkState): boolean {
  return state.isConnected !== false && state.isInternetReachable !== false;
}

let store: DataStore | null = null;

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
  Network.addNetworkStateListener((state) =>
    created.setOnline(isOnline(state)),
  );
  AppState.addEventListener("change", (state) => {
    if (state === "active") void created.onForeground();
  });
  created.refresh().catch(() => {});

  return created;
}
