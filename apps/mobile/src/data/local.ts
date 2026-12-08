// What screens read: the cached bootstrap with the queue applied on top
// (view.ts), from the app's data store (device.ts).
//
// With a cache, the data is there at once (no spinner) and a refresh runs in
// the background when signed in; on the first launch `loading` is true until
// the bootstrap arrives (or `error` says why it didn't). A failed refresh with
// a cache keeps `data` and sets `error`.
import { useEffect, useSyncExternalStore } from "react";
import { dataStore } from "./device";
import type { LocalSnapshot } from "./store";

export type { Delivery, LocalData } from "./view";

export function useLocalData(): LocalSnapshot {
  const store = dataStore();
  useEffect(() => {
    void store.start();
  }, [store]);
  return useSyncExternalStore(store.subscribe, store.getLocal, store.getLocal);
}
