// Shared E2E fixtures. Every spec file runs on its own database, a fresh
// copy of its project's world (world.ts), and its own server, both made for
// the file's first test or hook and dropped when the worker moves on to
// another file or ends. Every test's browser is signed in, as a fresh account
// (session.ts; auth.spec.ts covers signing in and out). `app` opens the app,
// so every test that uses it starts on /plan, or on Premiers pas while the
// budget has no setup yet (setup.md § Entry points).
import { mkdirSync } from "node:fs";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { test as base, expect, type Page } from "@playwright/test";
import { createWorldSession, rememberKey, waitForPush } from "./local-store";
import { sessionState } from "./session";
import {
  type FileServer,
  fileServer,
  seedEncrypted,
  stopFileServer,
  type WorldName,
} from "./world";

export type WorldOptions = {
  /** The world the project's spec files each get a copy of. */
  world: WorldName;
  /** POCKET_TODAY for the project's servers, when the clock is pinned. */
  today: string | undefined;
};

export const test = base.extend<
  { app: Page; server: FileServer },
  WorldOptions & { stopServers: undefined }
>({
  world: ["empty", { option: true, scope: "worker" }],
  today: [undefined, { option: true, scope: "worker" }],
  // The last file's server and database go when the worker ends.
  stopServers: [
    // biome-ignore lint/correctness/noEmptyPattern: Playwright reads a fixture's dependencies from this pattern.
    async ({}, use) => {
      await use(undefined);
      await stopFileServer();
    },
    { scope: "worker", auto: true },
  ],
  // `next dev` compiles on its first start: give it time.
  server: [
    async ({ world, today }, use, testInfo) => {
      await use(await fileServer(testInfo.file, world, today));
    },
    { timeout: 180_000 },
  ],
  baseURL: async ({ server }, use) => {
    await use(server.url);
  },
  // Pages need a live session (the proxy sends anyone else to /connexion):
  // a new device of the world's Pocket (local-store.ts), made with the
  // file's first test, the seeded world's records put in its relay then.
  storageState: async ({ server, world }, use) => {
    const session = await createWorldSession();
    if (session.created && world === "seeded") {
      await seedEncrypted(session.pocketId);
    }
    await use(sessionState(server.url, session.token));
  },
  // The browser remembers the test key before the app opens its store, and
  // what the test wrote reaches the relay before its browser goes.
  page: async ({ page }, use) => {
    await page.goto("/api/health");
    await rememberKey(page);
    await use(page);
    if (!page.isClosed()) await waitForPush(page);
  },
  app: async ({ page }, use) => {
    await page.goto("/plan");
    await expect(page).toHaveURL(/\/(plan|setup\/start-day)$/);
    await use(page);
  },
});

/**
 * R38: the page as it stands passes axe's WCAG 2.1 A and AA rules. Next's
 * dev overlay is not part of the app. `label` names the state in the
 * failure message.
 */
export async function expectAccessible(page: Page, label: string) {
  // A dialog or field still fading in blends its colours with the page, and
  // axe would measure the blend: wait for every running animation and
  // transition to finish first (reduced motion keeps the fades). Something
  // that mounts after hydration (Home's banner reads its dismissal from
  // localStorage) starts its fade later: wait until two frames in a row
  // start nothing new.
  await page.evaluate(async () => {
    const frame = () =>
      new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    for (let quiet = 0; quiet < 2; ) {
      await frame();
      await frame();
      const running = document
        .getAnimations()
        .filter(
          (a) =>
            a.effect?.getTiming().iterations !== Infinity &&
            a.playState !== "finished",
        );
      if (running.length === 0) quiet++;
      else {
        quiet = 0;
        await Promise.all(running.map((a) => a.finished.catch(() => null)));
      }
    }
  });
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude("nextjs-portal")
    .analyze();
  const found = results.violations.map(
    (v) =>
      `${v.id} (${v.impact}): ${v.help}\n${v.nodes
        .slice(0, 5)
        .map((n) => `    ${n.target.join(" ")}: ${n.failureSummary ?? ""}`)
        .join("\n")}`,
  );
  expect(found, `axe on ${label}`).toEqual([]);
}

/**
 * The page at a compact width (390 by default) is no wider than the window:
 * nothing, not even something hidden such as a tooltip, sticks out past its
 * edge and makes a phone's page drag sideways (audit S5). Puts the viewport
 * back as it was.
 */
export async function expectNoSidewaysScroll(
  page: Page,
  label: string,
  width = 390,
): Promise<void> {
  const size = page.viewportSize();
  await page.setViewportSize({ width, height: 844 });
  // Measured once the page has re-rendered for the new width (a few frames:
  // some layouts switch on a media query in React).
  const scrollWidth = await page.evaluate(async () => {
    for (let i = 0; i < 3; i++) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    return document.documentElement.scrollWidth;
  });
  expect(
    scrollWidth,
    `${label} at ${width}px scrolls sideways`,
  ).toBeLessThanOrEqual(width);
  if (size) await page.setViewportSize(size);
}

/**
 * Where a spec puts its screenshots, or null: they are taken only when
 * E2E_SHOTS is set, since they cost time and nothing checks them.
 * E2E_SHOTS=1 puts them in /private/tmp/pocket-shots/<folder> (the folders
 * the phase plans name); a path puts them in <path>/<folder>.
 */
export function shotsDir(folder: string): string | null {
  const root = process.env.E2E_SHOTS;
  if (!root) return null;
  const dir = path.join(
    root === "1" ? "/private/tmp/pocket-shots" : root,
    folder,
  );
  mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * A spec's `shoot` with no screenshots to take: the page left as the shots
 * leave it (reduced motion, the light scheme, the viewport they end on), so
 * the tests run the same either way.
 */
export async function skipShots(
  page: Page,
  viewport?: { width: number; height: number },
): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });
  if (viewport) await page.setViewportSize(viewport);
}

export { expect };
