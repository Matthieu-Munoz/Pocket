// Where the phone keeps what it knows between launches (patterns.md § Offline
// and sync): the last `GET bootstrap` (the cache) and the operations not yet
// on the server (the queue). The session token is not here: it stays in
// secure-store (auth.ts).
import type { BootstrapResponse } from "@pocket/shared";
import type { QueueState } from "./queue";

export interface Storage {
  /** The last bootstrap saved, or null (first launch, logged out, older app version). */
  loadCache(): Promise<BootstrapResponse | null>;
  saveCache(bootstrap: BootstrapResponse): Promise<void>;
  loadQueue(): Promise<QueueState>;
  /** Replaces the whole stored queue with this one. */
  saveQueue(queue: QueueState): Promise<void>;
  /** Logout: forget the cache and the queue. */
  clear(): Promise<void>;
}

export function emptyQueue(): QueueState {
  return { pending: [], sent: [], parked: null };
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
    async clear() {
      cache = null;
      queue = emptyQueue();
    },
  };
}
