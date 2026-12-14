// The months' specs on the browser's local store (local-first plan, Task
// WM1; design §12), on the shared fixture (fixtures.ts) with one Pocket per
// spec file (`pocket: "world"`): its tests chain, each a new browser on
// that Pocket, holding the test key as _Se souvenir de ce navigateur_
// leaves it, and each ends once its browser has sent what it wrote. The
// example world (or `storeWorld`) is sealed into the relay by the file's
// first test.
//
//   import { expect, test } from "./store-world";
//   test.use({ storeWorld: worldWithout(...) });   // optional
import type { Page } from "@playwright/test";
import type { Id } from "@pocket/shared";
import {
  type ExampleWorld,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { test as base } from "./fixtures";

export {
  expect,
  expectAccessible,
  expectNoSidewaysScroll,
  shotsDir,
  skipShots,
} from "./fixtures";
export { relayState, runOnRelay, unlockStore } from "./store";

export type StoreAccount = {
  userId: Id;
  pocketId: Id;
  /** The session cookie's value. */
  token: string;
};

/**
 * Waits until a complete sync ended at or after `since` (epoch ms; by
 * default any): take `Date.now()` before a write to know it reached the
 * relay, since every write asks for a sync. Reads the store's marker the
 * root layout keeps on every page.
 */
export async function synced(
  page: Page,
  since = 0,
  timeout = 15_000,
): Promise<void> {
  await page.waitForFunction(
    (since) => {
      const el = document.querySelector("[data-local-store]");
      const at = el?.getAttribute("data-local-synced-at");
      return (
        el?.getAttribute("data-local-sync") === "idle" &&
        Boolean(at) &&
        Date.parse(at ?? "") >= since
      );
    },
    since,
    { timeout },
  );
}

export const test = base.extend<{
  storeWorld: ExampleWorld;
  store: StoreAccount;
}>({
  storeWorld: [exampleWorld, { option: true }],
  seed: async ({ storeWorld }, use) => {
    await use(storeWorld);
  },
  pocket: "world",
  store: async ({ account }, use) => {
    await use({
      userId: account.userId as Id,
      pocketId: account.pocketId as Id,
      token: account.token,
    });
  },
});
