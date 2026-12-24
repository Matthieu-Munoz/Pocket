// The tab's store in the browser harness: it holds what the test says with
// `window.store(snapshot)`, and `unlock` opens it on `window.pulling`.
import type { Page } from "@playwright/test";

const TABS = `
  const base = { role: "leader", state: null, version: 0, notes: [], error: null, clockOffsetMs: 0 };
  const listeners = new Set();
  let snapshot = { ...base, phase: "locked", sync: null };
  window.store = (next) => {
    snapshot = { ...base, ...next };
    for (const listener of listeners) listener();
  };
  export class NoLeaderError extends Error {}
  export class LeaderLostError extends Error {}
  export class NotPulledError extends Error {}
  export const tellSignedOut = () => {};
  export const TabStore = {
    start: () => ({
      tabId: "tab",
      get snapshot() { return snapshot; },
      subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
      unlock: async () => window.store({ phase: "ready", sync: window.pulling }),
      run: async () => ({ result: null }), pushNow: async () => {},
      signOut() {}, end() {}, quarantined: async () => [],
      syncNow() {}, retry() {}, close: async () => {},
    }),
  };`;

/** `@/local/tabs`, for a page of the harness (its `before`). */
export const storeDouble = (page: Page) =>
  page.route(/\/src\/local\/tabs\.ts/, (route) =>
    route.fulfill({ contentType: "text/javascript", body: TABS }),
  );
