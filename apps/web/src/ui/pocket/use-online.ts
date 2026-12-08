"use client";

import { useSyncExternalStore } from "react";
import { type ApiOutcome, createApiHealth, createOnlineStore } from "./online";

const browser = typeof window !== "undefined";

/** The API's answers, shared by every client component (one per tab). */
const health = createApiHealth({
  // While the API is silent: a light request to see whether it answers again.
  ping: async () => {
    try {
      const res = await fetch("/api/health", { cache: "no-store" });
      return answered(res.status);
    } catch {
      return false;
    }
  },
});

const store = createOnlineStore(browser ? window : undefined, health);

/** A gateway that can't reach the API answers for it: that is not the API answering. */
export function answered(status: number): boolean {
  return status !== 502 && status !== 503 && status !== 504;
}

/**
 * The API client calls this as each request leaves (lib/api's trackedFetch);
 * the returned function takes how it ended. Silence over 10 s turns useOnline
 * false.
 */
export function reportApiRequest(): (outcome: ApiOutcome) => void {
  return browser ? health.track() : () => {};
}

/**
 * True while the browser is online and the API answers (always true on the
 * server). The one offline hook of the web app: writes, the offline banner
 * and the sync status read it.
 */
export function useOnline(): boolean {
  return useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
}
