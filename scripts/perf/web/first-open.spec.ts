// The web's figures with a year (Phase 7, Task F3; Review Focus 4): the
// first open of a browser whose key is remembered (as pairing leaves it)
// pulls and opens the synthetic year: time to the store `ready`, to the
// first sync done, to Home's hero; then a second open (the store's own
// copy); Home's and Activity's LCP and CLS, a tab switch's longest event,
// and each route's JavaScript. Desktop as is, and "mobile": a 390 px
// viewport with the CPU slowed 4× (Lighthouse's mobile throttling).
import { mkdirSync, writeFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, test } from "../../../apps/web/e2e/fixtures";

type Marks = {
  store: Record<string, number>;
  syncedAt: number | null;
  lcp: number;
  cls: number;
  events: number[];
  scripts: number;
};

declare global {
  interface Window {
    __perf: Marks;
  }
}

/** Watches the store marker, LCP, CLS, event timings and script bytes from the page's start. */
function observe() {
  const marks: Marks = {
    store: {},
    syncedAt: null,
    lcp: 0,
    cls: 0,
    events: [],
    scripts: 0,
  };
  window.__perf = marks;
  const read = () => {
    const el = document.querySelector("[data-local-store]");
    if (!el) return;
    const phase = el.getAttribute("data-local-store") ?? "";
    if (!(phase in marks.store)) marks.store[phase] = performance.now();
    if (
      marks.syncedAt === null &&
      (el.getAttribute("data-local-synced-at") ?? "") !== ""
    ) {
      marks.syncedAt = performance.now();
    }
  };
  new MutationObserver(read).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-local-store", "data-local-synced-at"],
  });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) marks.lcp = e.startTime;
  }).observe({ type: "largest-contentful-paint", buffered: true });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as (PerformanceEntry & {
      value: number;
      hadRecentInput: boolean;
    })[]) {
      if (!e.hadRecentInput) marks.cls += e.value;
    }
  }).observe({ type: "layout-shift", buffered: true });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) marks.events.push(e.duration);
  }).observe({ type: "event", buffered: true, durationThreshold: 16 } as never);
  new PerformanceObserver((list) => {
    for (const e of list.getEntries() as PerformanceResourceTiming[]) {
      if (e.initiatorType === "script" || e.name.endsWith(".js")) {
        marks.scripts += e.encodedBodySize;
      }
    }
  }).observe({ type: "resource", buffered: true });
}

const marksOf = (page: Page) => page.evaluate(() => window.__perf);

const results: Record<string, unknown> = {};
function report(name: string, value: unknown) {
  results[name] = value;
  console.log(`F3 ${name} ${JSON.stringify(value)}`);
}

async function slowDown(page: Page, mobile: boolean) {
  if (!mobile) return;
  await page.setViewportSize({ width: 390, height: 844 });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
}

async function settledHome(page: Page) {
  await expect(page).toHaveTitle(/Accueil/, { timeout: 120_000 });
  await expect(page.locator("main")).toContainText("€", { timeout: 120_000 });
}

for (const mobile of [false, true]) {
  const label = mobile ? "mobile" : "desktop";
  test(`first open and first sync with a year, ${label}`, async ({ page }) => {
    await page.addInitScript(observe);
    await slowDown(page, mobile);
    const t0 = Date.now();
    await page.goto("/");
    await expect
      .poll(async () => (await marksOf(page)).syncedAt, { timeout: 180_000 })
      .not.toBeNull();
    await settledHome(page);
    const wall = Date.now() - t0;
    const first = await marksOf(page);
    report(`${label} first-open`, {
      ready: Math.round(first.store.ready ?? -1),
      firstSync: Math.round(first.syncedAt ?? -1),
      homeShownWall: wall,
      lcp: Math.round(first.lcp),
      cls: Number(first.cls.toFixed(3)),
      scriptsKB: Math.round(first.scripts / 1024),
    });

    // The second open: the store's own copy, then a pull with nothing new.
    const t1 = Date.now();
    await page.reload();
    await settledHome(page);
    const wall2 = Date.now() - t1;
    await expect
      .poll(async () => (await marksOf(page)).syncedAt, { timeout: 60_000 })
      .not.toBeNull();
    const again = await marksOf(page);
    report(`${label} second-open`, {
      ready: Math.round(again.store.ready ?? -1),
      sync: Math.round(again.syncedAt ?? -1),
      homeShownWall: wall2,
      lcp: Math.round(again.lcp),
      cls: Number(again.cls.toFixed(3)),
    });

    // A tab switch: Home → Activité, its longest event and the list shown.
    const link = page.getByRole("link", { name: "Activité" }).first();
    const t2 = Date.now();
    await link.click();
    await expect(page).toHaveTitle(/Activité/, { timeout: 60_000 });
    await expect(page.locator("main")).toContainText("€");
    const wall3 = Date.now() - t2;
    const switched = await marksOf(page);
    report(`${label} tab-switch home→activity`, {
      shownWall: wall3,
      longestEvent: Math.round(Math.max(0, ...switched.events)),
    });

    // Activity opened on its own: its LCP and CLS.
    await page.goto("/activity");
    await expect(page.locator("main")).toContainText("€", { timeout: 60_000 });
    await page.waitForTimeout(1000);
    const activity = await marksOf(page);
    report(`${label} activity-open`, {
      lcp: Math.round(activity.lcp),
      cls: Number(activity.cls.toFixed(3)),
      scriptsKB: Math.round(activity.scripts / 1024),
    });
  });
}

test("each route's JavaScript, first load", async ({ page }) => {
  await page.addInitScript(observe);
  const out: Record<string, number> = {};
  for (const route of [
    "/",
    "/activity",
    "/plan",
    "/ahead",
    "/reports",
    "/settings",
  ]) {
    await page.context().clearCookies({ name: "__none__" });
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    out[route] = Math.round((await marksOf(page)).scripts / 1024);
  }
  report("scripts-kB-per-route", out);
});

test.afterAll(() => {
  mkdirSync("/private/tmp/pocket-perf", { recursive: true });
  writeFileSync(
    "/private/tmp/pocket-perf/web.json",
    JSON.stringify(results, null, 2),
  );
});
