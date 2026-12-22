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
import { AppState } from "react-native";
import { API_URL } from "./api";
import { withOldCache } from "./local-store/old-cache-file";
import {
  oldStoreInUse,
  onOldStoreRelease,
} from "./local-store/old-store-release";
import { isOnline } from "./network";
import { createSqliteStorage } from "./sqlite-storage";
import { createMemoryStorage, deferredStorage, type Storage } from "./storage";
import { createDataStore, type DataStore, type StoreApi } from "./store";

/** A sync or bootstrap with no answer after this counts as a network failure (the batch is resent). */
const REQUEST_TIMEOUT_MS = 30_000;

/** SQLite once it opens; memory if it can't (the app still works, the queue just isn't kept). */
function deviceStorage() {
  // Keep the connection owned by withOldCache until the last operation
  // settles, including a load that quarantines unreadable rows.
  let finish!: () => void;
  const finished = new Promise<void>((resolve) => {
    finish = resolve;
  });
  let opened!: (storage: Storage) => void;
  const ready = new Promise<Storage>((resolve) => {
    opened = resolve;
  });
  const closed = withOldCache(async (db) => {
    opened(createSqliteStorage(db));
    await finished;
  }).catch(() => opened(createMemoryStorage()));
  return {
    storage: deferredStorage(ready),
    close() {
      finish();
      return closed;
    },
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

/** The store's calls (sync, bootstrap, the online plan writes, the month fetch), with a timeout. */
const syncApi: StoreApi = createApiClient({
  baseUrl: API_URL,
  fetch: fetchWithTimeout,
});

let store: DataStore | null = null;

/** The store, created and wired on first use. */
export function dataStore(): DataStore {
  if (store) return store;
  if (oldStoreInUse()) throw new Error("old cache being released");
  const file = deviceStorage();
  const created = createDataStore({
    storage: file.storage,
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
  onOldStoreRelease(async () => {
    store = null;
    const drained = created.dispose();
    try {
      network.remove();
      foreground.remove();
    } finally {
      await drained;
      await file.close();
    }
  });
  created.refresh().catch(() => {});

  return created;
}

export { releaseOldStore as releaseDataStore } from "./local-store/old-store-release";
