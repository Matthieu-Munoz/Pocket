// The JavaScript a page asks for before anything is clicked (ledger F3-2):
// every script its HTML names, gzipped. A page over its budget has usually
// pulled in all of @pocket/shared again: its package.json's `sideEffects` is
// what lets the build leave out the modules a page doesn't read.
import { gzipSync } from "node:zlib";
import { expect, test } from "./fixtures";

// In kB, a few over what each page weighed on 15 December 2026, with owner round 4's
// first month (its engine and its restart are in the store every page opens). Signed out
// pages first: they read next to nothing of the shared package.
const BUDGETS = [
  { route: "/connexion", kB: 306, signedIn: false },
  { route: "/confidentialite", kB: 300, signedIn: false },
  { route: "/unlock", kB: 367, signedIn: true },
  { route: "/subscriptions", kB: 389, signedIn: true },
  { route: "/reports", kB: 389, signedIn: true },
  { route: "/settings", kB: 389, signedIn: true },
  { route: "/accounts", kB: 419, signedIn: true },
  { route: "/activity", kB: 437, signedIn: true },
];

test.skip(process.env.E2E_DEV === "1", "next dev's scripts are not the app's");

for (const { route, kB, signedIn } of BUDGETS) {
  test(`${route} asks for at most ${kB} kB of JavaScript`, async ({
    playwright,
    server,
    storageState,
  }) => {
    const request = await playwright.request.newContext({
      baseURL: server.url,
      storageState: signedIn ? storageState : { cookies: [], origins: [] },
    });
    const answer = await request.get(route);
    expect(answer.url(), "no redirect").toBe(`${server.url}${route}`);
    const scripts = new Set(
      [...(await answer.text()).matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map(
        (match) => match[1] ?? "",
      ),
    );
    expect(scripts.size).toBeGreaterThan(0);
    let bytes = 0;
    for (const script of scripts) {
      const file = await request.get(script);
      expect(file.ok(), script).toBe(true);
      bytes += gzipSync(await file.body()).length;
    }
    await request.dispose();
    expect(bytes / 1000, "kB, gzipped").toBeLessThanOrEqual(kB);
  });
}
