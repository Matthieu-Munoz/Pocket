// The browser's local store (local-first plan, Task WS1): IndexedDB adapter,
// one leader tab (Web Locks, BroadcastChannel), the key remembered or in
// memory, the sync runner, and the hooks screens read it with. Client-safe
// only: the server side is `@/local/dev-key` (POCKET_DEV_KEY) and
// `@/local/root` (the provider with the server's values).
export { IndexedDbAdapter, storeDatabaseName } from "./adapter";
export { type DataKey, KeyStore, keyDatabaseName, parseDevKey } from "./key";
export {
  type LocalStoreHandle,
  LocalStoreProvider,
  type LocalStoreProviderProps,
  useBundle,
  useStore,
} from "./react";
export {
  BACKOFF_MS,
  firstPullDone,
  SyncRunner,
  type SyncState,
  type SyncStatus,
} from "./sync";
export {
  LeaderLostError,
  NoLeaderError,
  NotPulledError,
  type TabPhase,
  type TabRole,
  type TabSnapshot,
  TabStore,
} from "./tabs";
