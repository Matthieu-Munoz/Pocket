// The JavaScript a page asks for before anything is clicked (ledger F3-2):
// every script its HTML names, gzipped. A page over its budget has usually
// pulled in all of @pocket/shared again: its package.json's `sideEffects` is
// what lets the build leave out the modules a page doesn't read.
import { gzipSync } from "node:zlib";
import { expect, test } from "./fixtures";

// In kB, a few over what each page weighed on 16 December 2026, with the new Home (its
// font face, its tokens and the parts every page shares added 1 to 3 kB). Signed out
// pages first: they read next to nothing of the shared package.
const BUDGETS = [
  { route: "/connexion", kB: 308, signedIn: false },
  { route: "/confidentialite", kB: 302, signedIn: false },
  { route: "/unlock", kB: 367, signedIn: true },
  { route: "/subscriptions", kB: 393, signedIn: true },
  { route: "/reports", kB: 394, signedIn: true },
  { route: "/settings", kB: 392, signedIn: true },
  // 453 kB with both panes, the reader and the local editors. After the
  // page loads, opening a form must work even if the device goes offline.
  { route: "/accounts", kB: 455, signedIn: true },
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
