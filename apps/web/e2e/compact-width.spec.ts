// Every screen at 390 px is no wider than the window (audit S5, 2026-12-11):
// the hidden tooltips of the pencil buttons once stuck out past the right
// edge, so Plan and Premiers pas dragged sideways on a phone. Premiers pas is
// checked step by step in plan.spec.ts; this file sweeps the rest on the
// example world, the clock pinned to Thursday 10 December 2026 (the seeded
// project). Read-only. The months' screens (Ahead, the year, Rapports,
// Réglages, the close) read the browser's store (local-first plan, Task
// WM1): they are swept on the store world, a session with a device and the
// example world in the relay (e2e/store-world.ts).
import type { Page } from "@playwright/test";
import { expect, expectNoSidewaysScroll, test } from "./fixtures";
import { test as storeTest } from "./store-world";

test.use({ viewport: { width: 390, height: 844 } });

async function settled(page: Page, url: string) {
  await page.goto(url);
  // The screens stream: wait for the content, not the skeleton.
  await expect(page.getByText("Chargement…")).toHaveCount(0);
  await expect(page.locator("main").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

const ROUTES = [
  "/",
  "/?month=2026-11",
  "/plan",
  "/plan?month=2027-01",
  "/accounts",
  "/activity",
  "/add",
  "/subscriptions",
  "/kit",
];

/** On the browser's store: their skeletons wait for it to open and pull. */
const STORE_ROUTES = [
  "/ahead",
  "/ahead/year",
  "/reports",
  "/settings",
  "/close/2026-11",
];

test("no screen scrolls sideways at 390 px", async ({ page }) => {
  for (const url of ROUTES) {
    await settled(page, url);
    await expectNoSidewaysScroll(page, url);
  }
});

storeTest.describe("on the browser's store", () => {
  storeTest.use({ viewport: { width: 390, height: 844 } });

  storeTest(
    "no months' screen scrolls sideways at 390 px",
    async ({ page }) => {
      for (const url of STORE_ROUTES) {
        await settled(page, url);
        await expectNoSidewaysScroll(page, url);
      }
    },
  );
});

test("no account, pot or loan detail scrolls sideways at 390 px", async ({
  page,
}) => {
  await settled(page, "/accounts");
  const details = await page
    .locator('main a[href^="/accounts/"]')
    .evaluateAll((links) => [
      ...new Set(links.map((a) => a.getAttribute("href") ?? "")),
    ]);
  // Accounts, pots and loans all have a page.
  expect(details.some((href) => href.startsWith("/accounts/pots/"))).toBe(true);
  expect(details.some((href) => href.startsWith("/accounts/loans/"))).toBe(
    true,
  );
  for (const url of details) {
    await settled(page, url);
    await expectNoSidewaysScroll(page, url);
  }
});

test("a hidden tooltip takes no room, and still shows on hover and focus", async ({
  page,
}) => {
  await settled(page, "/plan");
  const tip = page.locator("main [data-tooltip]").first();
  const trigger = tip.locator(
    "xpath=ancestor::*[contains(concat(' ', @class, ' '), ' group/tooltip ')][1]",
  );
  await expect(tip).toBeHidden();
  await trigger.hover();
  await expect(tip).toBeVisible();
  await expect(tip).toHaveCSS("opacity", "1");
  await page.mouse.move(0, 0);
  await expect(tip).toBeHidden();
  // Keyboard focus shows it at once.
  await trigger.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(trigger).toBeFocused();
  await expect(tip).toBeVisible();
  await expect(tip).toHaveCSS("opacity", "1");
});
