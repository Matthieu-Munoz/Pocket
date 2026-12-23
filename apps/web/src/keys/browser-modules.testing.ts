// Modules answered to every page the browser harness opens, in place of the
// app's: Next's router (the harness has no Next), a store the test drives.
import { chromium } from "@playwright/test";
import { vi } from "vitest";

const ROUTER = `const router = { push() {}, replace() {}, refresh() {} };
  export const useRouter = () => router;
  export const usePathname = () => "/settings";
  export const useSearchParams = () => new URLSearchParams();
  export const useSelectedLayoutSegments = () => [];`;

// `@/local/tabs`: a tab whose store holds what `window.store(snapshot)`
// says; `unlock` opens it on `window.pulling`.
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
  export const TabStore = {
    start: () => ({
      tabId: "tab",
      get snapshot() { return snapshot; },
      subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
      unlock: async () => window.store({ phase: "ready", sync: window.pulling }),
      run: async () => ({ result: null }), pushNow: async () => {},
      syncNow() {}, retry() {}, close: async () => {},
    }),
  };`;

const ANSWERS = [
  [/\/next\/navigation\.js/, ROUTER],
  [/\/src\/local\/tabs\.ts/, TABS],
] as const;

/** Before `browserHarness`; undone by `vi.restoreAllMocks()`. */
export function answerModules() {
  const launch = chromium.launch.bind(chromium);
  vi.spyOn(chromium, "launch").mockImplementation(async (options) => {
    const browser = await launch(options);
    const newPage = browser.newPage.bind(browser);
    browser.newPage = async (settings) => {
      const page = await newPage(settings);
      for (const [url, body] of ANSWERS) {
        await page.route(url, (route) =>
          route.fulfill({ contentType: "text/javascript", body }),
        );
      }
      return page;
    };
    return browser;
  });
}
