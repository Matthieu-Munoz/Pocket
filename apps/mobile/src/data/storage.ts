// Where the phone keeps what it knows between launches (patterns.md § Offline
// and sync): the last `GET bootstrap` (the cache) and the operations not yet
// on the server (the queue).
import type { BootstrapResponse } from "@pocket/shared";
import type { QueueState } from "./queue";

export interface Storage {
  /** The last bootstrap saved, or null (first launch, older app version). */
  loadCache(): Promise<BootstrapResponse | null>;
  saveCache(bootstrap: BootstrapResponse): Promise<void>;
  loadQueue(): Promise<QueueState>;
  /** Replaces the whole stored queue with this one. */
  saveQueue(queue: QueueState): Promise<void>;
  /** Stored rows set aside because they no longer read as an operation (kept, never sent). */
  unreadableCount?(): Promise<number>;
}

export function emptyQueue(): QueueState {
  return { pending: [], sent: [], parked: null };
}

/**
 * A storage that waits for `ready` (SQLite opening) on every call. Every
 * method is forwarded, the optional ones included: `unreadableCount` was
 * once left out, so rows set aside never reached the sync status.
 */
export function deferredStorage(ready: Promise<Storage>): Storage {
  return {
    loadCache: () => ready.then((s) => s.loadCache()),
    saveCache: (bootstrap) => ready.then((s) => s.saveCache(bootstrap)),
    loadQueue: () => ready.then((s) => s.loadQueue()),
    saveQueue: (queue) => ready.then((s) => s.saveQueue(queue)),
    unreadableCount: () => ready.then((s) => s.unreadableCount?.() ?? 0),
  };
}

/** A deep copy (JSON data only). */
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** For tests, and a fallback that keeps the app usable if SQLite won't open. */
export function createMemoryStorage(): Storage {
  let cache: BootstrapResponse | null = null;
  let queue: QueueState = emptyQueue();
  return {
    async loadCache() {
      return cache && copy(cache);
    },
    async saveCache(bootstrap) {
      cache = copy(bootstrap);
    },
    async loadQueue() {
      return copy(queue);
    },
    async saveQueue(next) {
      queue = copy(next);
    },
  };
}
