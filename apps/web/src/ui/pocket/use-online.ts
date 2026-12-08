"use client";

import { useSyncExternalStore } from "react";
import { createOnlineStore } from "./online";

const store = createOnlineStore(
  typeof window === "undefined" ? undefined : window,
);

/** True while the browser is online (always true on the server). */
export function useOnline(): boolean {
  return useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
}
