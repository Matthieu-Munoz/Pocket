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
import {
  test as base,
  expect,
  type Locator,
  type Page,
} from "@playwright/test";
import type { ExampleWorld } from "@pocket/shared/fixtures/example-world";
import {
  createE2eAccount,
  type E2eAccount,
  sessionState,
  worldAccount,
} from "./session";
import { notePocket, unlockStore, waitForPush } from "./store";
import {
  E2E_DATA_KEY,
  type FileServer,
  fileServer,
  putFirstEnvelope,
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

/**
 * The budget in the browser's local store (local-first): `seed` puts this
 * world's records in the relay for the test's Pocket and opens its browser's
 * store with the test key, so the screens on the store read it. Null (the
 * default): nothing in the relay, the store stays locked.
 *
 * `pocket`: `"test"` (the default), each test its own account and Pocket;
 * `"world"`, one account and Pocket per database, so per spec file
 * (`worldAccount`), seeded once by the test that makes it, its store opened
 * in every test, and every test ends once its browser has sent what it
 * wrote (the next test's browser pulls it). The `plan` and `on-plan`
 * projects take `"world"`: what plan.spec.ts enters stays in that Pocket for
 * its next test and, through the `plan` world's copies, for every on-plan
 * spec; so do the months' specs (store-world.ts), whose tests chain.
 */
export type StoreOptions = {
  seed: ExampleWorld | null;
  pocket: "test" | "world";
  /**
   * Home's first-use tips: `"seen"` (the default) in every browser, so they
   * don't wait in front of what a spec looks for; `"first"`, as on a new one.
   */
  tips: "seen" | "first";
  /**
   * The first-run tour (`DISCOVERY_STORAGE_KEY`): `"seen"` (the default), so
   * an empty Pocket opens Premiers pas at once; `"first"`, as on a new one.
   */
  tour: "seen" | "first";
  /**
   * The discovery slips: `"seen"` (the default), all of them put away, so a
   * Pocket a spec sets up itself (its first 30 days are now) has none in
   * front of what it looks for; `"first"`, as on a new browser. A seeded
   * world is older than the slips and has none either way.
   */
  slips: "seen" | "first";
};

/**
 * In the page: the tour was seen in this browser, and the discovery slips
 * unless `first`, whatever else it keeps.
 */
export function seeTour(first = false): void {
  try {
    localStorage.getItem("pocket.discovery") ??
      localStorage.setItem(
        "pocket.discovery",
        JSON.stringify({
          tour: true,
          away: first
            ? []
            : [
                "expense",
                "colour",
                "month",
                "pot",
                "day",
                "project",
                "compare",
              ],
        }),
      );
  } catch {}
}

/** Activité's search, kept with the history entry and out of the address. */
export async function expectSearched(page: Page, text: string): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(
        () => (history.state as { pocketSearch?: string }).pocketSearch ?? "",
      ),
    )
    .toBe(text);
  expect(new URL(page.url()).searchParams.has("q")).toBe(false);
}

export const test = base.extend<
  {
    app: Page;
    server: FileServer;
    account: E2eAccount & { created: boolean };
  } & StoreOptions,
  WorldOptions & { stopServers: undefined }
>({
  world: ["empty", { option: true, scope: "worker" }],
  today: [undefined, { option: true, scope: "worker" }],
  seed: [null, { option: true }],
  pocket: ["test", { option: true }],
  tips: ["seen", { option: true }],
  tour: ["seen", { option: true }],
  slips: ["seen", { option: true }],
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
  // The test's account: its own Pocket (or the world's), its browser
  // registered as a device. The test that makes the Pocket seeds its relay,
  // whether it opens a page or not.
  account: async ({ server: _, pocket, seed }, use) => {
    const account =
      pocket === "world"
        ? await worldAccount()
        : { ...(await createE2eAccount()), created: true };
    if (seed && account.created) {
      await seedEncrypted(account.pocketId, E2E_DATA_KEY, seed);
    } else if (pocket === "world" && account.created) {
      await putFirstEnvelope(account.pocketId);
    }
    await use(account);
  },
  // Pages need a live session (the proxy sends anyone else to /connexion).
  storageState: async ({ server, account }, use) => {
    await use(sessionState(server.url, account.token));
  },
  page: async (
    { page, server, seed, account, pocket, tips, tour, slips },
    use,
  ) => {
    if (tour === "seen") await page.addInitScript(seeTour, slips === "first");
    if (tips === "seen")
      await page.addInitScript(() => {
        try {
          localStorage.setItem("pocket.home.tips", "figure colour purchase");
        } catch {}
      });
    // A spec's goto loads the page anew, on another record of it too: the
    // browser would only change the fragment.
    const goto = page.goto.bind(page);
    page.goto = async (url, options) => {
      const from = new URL(page.url());
      const to = new URL(url, server.url);
      const answer = await goto(url, options);
      return to.hash &&
        from.origin + from.pathname + from.search ===
          to.origin + to.pathname + to.search
        ? page.reload(options)
        : answer;
    };
    notePocket(page, account.pocketId);
    if (seed || pocket === "world") await unlockStore(page, account.pocketId);
    await use(page);
    // A shared Pocket: what this test wrote reaches the relay before the
    // browser closes, or the next test's pull would miss it.
    if (pocket === "world") await waitForPush(page, account.pocketId);
  },
  app: async ({ page }, use) => {
    await page.goto("/plan");
    await expect(page).toHaveURL(/\/(plan|setup\/start-day)$/);
    await use(page);
  },
});

/**
 * Réglages with its Budget rows in. They come with the first sync: they push
 * _Compte Google_ down, so a click aimed before then can miss its button,
 * and fade the page in, which axe reads as a faded dialog.
 */
export async function openSettings(page: Page): Promise<void> {
  await page.goto("/settings");
  await expect(
    page.getByRole("combobox", { name: "Compte par défaut" }),
  ).toBeVisible();
}

type SignWatch = { moved: boolean; observer: MutationObserver };
type SignWindow = Window & { syncSignWatch?: SignWatch };

/**
 * Waits for the sync sign (the sidebar's or the rail's _Synchronisation_, the
 * month's _envoi…_) to end its own fade, 2 s at most; at once with no sign.
 * From then on the page notes whether it comes, changes or goes
 * (`syncSignMoved`).
 */
async function syncSignSettled(page: Page) {
  await page.evaluate(async () => {
    const signs = () =>
      [...document.querySelectorAll(".m-fade")].filter(
        (el) =>
          el.querySelector('[aria-label^="Synchronisation"]') ||
          (el.parentElement?.matches("span[aria-hidden]") &&
            /hors ligne|envoi…|non envoyée/.test(el.textContent ?? "")),
      );
    const running = signs()
      .flatMap((el) => el.getAnimations({ subtree: true }))
      // Not the icon that turns for as long as it sends.
      .filter((a) => a.effect?.getTiming().iterations !== Infinity);
    if (running.length > 0)
      await Promise.race([
        Promise.allSettled(running.map((a) => a.finished)),
        new Promise((resolve) => setTimeout(resolve, 2000)),
      ]);

    const w = window as SignWindow;
    w.syncSignWatch?.observer.disconnect();
    const ids = new Map<Element, number>();
    const look = () =>
      signs()
        .map((el) => {
          if (!ids.has(el)) ids.set(el, ids.size);
          const label = el.querySelector("[aria-label]");
          return `${ids.get(el)} ${el.hasAttribute("data-out")} ${label?.getAttribute("aria-label")} ${el.textContent}`;
        })
        .join("|");
    const was = look();
    const watch: SignWatch = {
      moved: false,
      observer: new MutationObserver(() => {
        watch.moved ||= look() !== was;
      }),
    };
    watch.observer.observe(document, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["aria-label", "data-out"],
    });
    w.syncSignWatch = watch;
  });
}

/** Whether the sync sign came, changed or went since `syncSignSettled`. */
const syncSignMoved = (page: Page) =>
  page.evaluate(() => {
    const watch = (window as SignWindow).syncSignWatch;
    watch?.observer.disconnect();
    return watch?.moved ?? false;
  });

/**
 * R38: the page as it stands passes axe's WCAG 2.1 A and AA rules. Next's
 * dev overlay is not part of the app. `label` names the state in the
 * failure message.
 */
export async function expectAccessible(page: Page, label: string) {
  // After a client navigation Next.js writes the new page's <title> from its
  // streamed metadata, a moment after the content shows: under load axe can
  // run in between and report an empty title. Every page has one, so wait.
  await expect
    .poll(() => page.title(), { message: `a <title> on ${label}` })
    .not.toBe("");
  // A dialog or field still fading in blends its colours with the page, and
  // axe would measure the blend: wait for every running animation and
  // transition to finish first (reduced motion keeps the fades). Something
  // that mounts after hydration (Home's tips read what was seen from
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
  const read = () =>
    new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .exclude("nextjs-portal")
      .analyze();
  // The sync sign has its own clock (300 ms into a sync): it can come, change
  // or go while axe reads. That read is void; the last one always counts.
  await syncSignSettled(page);
  let results = await read();
  for (let again = 0; again < 2 && (await syncSignMoved(page)); again++) {
    await syncSignSettled(page);
    results = await read();
  }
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

/**
 * Keyboard only (10-accessibility, WA1): Tab until `target` has the focus,
 * never a click (nothing to press when it has it already, a dialog's
 * first field); fails after `max` presses.
 */
export async function tabTo(page: Page, target: Locator, max = 150) {
  await expect(target).toBeVisible();
  if (await target.evaluate((el) => el === document.activeElement)) return;
  for (let i = 0; i < max; i++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error(`tabTo: ${target} never took the focus`);
}

/**
 * Keyboard only (WS-A7): `key` until `target` has the focus (a listbox's or
 * a menu's arrows, Shift+Tab back to a control); fails after `max` presses.
 */
export async function pressTo(
  page: Page,
  target: Locator,
  key = "ArrowDown",
  max = 40,
) {
  for (let i = 0; ; i++) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    if (i === max) throw new Error(`pressTo: ${target} never took the focus`);
    await page.keyboard.press(key);
  }
}

/**
 * Keyboard only (WS-A7): into `group`'s radios (`tab`, Tab or Shift+Tab, to
 * the checked one, or the first), then `key` until `radio` is checked.
 */
export async function checkByKeys(
  page: Page,
  group: Locator,
  radio: Locator,
  key = "ArrowDown",
  tab: "Tab" | "Shift+Tab" = "Tab",
) {
  const checked = group.getByRole("radio", { checked: true });
  await pressTo(
    page,
    (await checked.count()) > 0 ? checked : group.getByRole("radio").first(),
    tab,
  );
  for (let i = 0; i < 10 && !(await radio.isChecked()); i++) {
    await page.keyboard.press(key);
  }
  await expect(radio).toBeChecked();
}

/** Home's pocket (home.md); `label` is what its figure is called (_Reste à dépenser_, _Il restait_). */
export function homePocket(page: Page, label?: string): Locator {
  const pocket = page.locator(".obj-pocket");
  return label
    ? pocket.filter({
        has: page.getByRole("heading", { name: label, exact: true }),
      })
    : pocket;
}

/** This month's figure, the button that opens _D’où vient ton reste_. */
export function homeForecast(page: Page): Locator {
  return page.getByRole("button", { name: /Voir le calcul\.$/ });
}

/** The slip in front of Home's pocket: its text, and its one button. */
export const frontSlip = (page: Page): Locator =>
  page.locator("[data-slip-front]");

/** Brings the slip named `title` to the front (it may be there already). */
export async function slipInFront(page: Page, title: string): Promise<Locator> {
  await expect(homePocket(page)).toContainText(title);
  const front = frontSlip(page);
  if (!(await front.textContent())?.includes(title)) {
    // Only its edge shows above the one before it.
    await homePocket(page)
      .getByRole("button", { name: title, exact: true })
      .click({ position: { x: 40, y: 12 } });
  }
  await expect(front).toContainText(title);
  return front;
}

/**
 * The browser's Back where the page may keep it (a dialog closes instead):
 * `goBack` waits for a navigation that never comes.
 */
export async function browserBack(page: Page): Promise<void> {
  await page.goBack({ timeout: 1000 }).catch(() => null);
}
