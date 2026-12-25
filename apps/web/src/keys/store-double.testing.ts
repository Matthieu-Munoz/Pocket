// The tab's store in the browser harness: it holds what the test says with
// `window.store(snapshot)`, `unlock` opens it on `window.pulling`, and its key
// is `window.heldKey`; `window.otherCopy`: what it holds is under another key,
// that many changes unsent. `window.synced`: what a sync asked for does.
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
  export class LeaderSilentError extends Error {}
  export class OtherStoreKeyError extends Error {
    constructor(unsent) { super(); this.unsent = unsent; }
  }
  export const tellSignedOut = () => {};
  export const TabStore = {
    start: () => ({
      tabId: "tab",
      get snapshot() { return snapshot; },
      subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
      unlock: async (key, options) => {
        (window.unlocks ??= []).push(options);
        if (window.otherCopy !== undefined && !options.startAgain) throw new OtherStoreKeyError(window.otherCopy);
        window.store({ phase: "ready", sync: window.pulling });
      },
      run: async () => ({ result: null }), pushNow: async () => {},
      signOut() {}, end() {}, quarantined: async () => [],
      heldKey: async () => window.heldKey ?? null,
      syncNow() { window.synced?.(); }, retry() {}, close: async () => {},
    }),
  };`;

/** `@/local/tabs`, for a page of the harness (its `before`). */
export const storeDouble = (page: Page) =>
  page.route(/\/src\/local\/tabs\.ts/, (route) =>
    route.fulfill({ contentType: "text/javascript", body: TABS }),
  );
