// Rebrand gate screenshots (rebrand plan, Task W6): /kit and /plan at
// 390 and 1440 px, light and dark, and /kit at 200% zoom, taken with
// E2E_SHOTS set (fixtures.ts, shotsDir); without it, only the checks run.
// Runs on what plan.spec.ts leaves, so Plan shows the example world for
// décembre 2026.
import type { Page } from "@playwright/test";
import { expect, shotsDir, skipShots, test } from "./fixtures";
import { quietWorld, worldTransaction } from "./store";

async function settle(page: Page) {
  // Arrival motion shows its end state (the month name's highlighter drawn in full).
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Next's dev badge is not part of the app.
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

async function shoot(page: Page, name: string) {
  const dir = shotsDir("rb-web");
  if (!dir) return skipShots(page, { width: 1440, height: 900 });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await settle(page);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${scheme}.png`,
        fullPage: true,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test("plan and kit", async ({ app: page }) => {
  await page.goto("/plan?month=2026-12");
  await expect(page.locator(".month-header h1")).toHaveAccessibleName(
    /^Décembre, .*en cours\. Choisir un mois\.$/,
  );
  await shoot(page, "plan");
  await page.goto("/kit");
  await expect(
    page.getByRole("heading", { name: "Reste à dépenser" }).first(),
  ).toBeVisible();
  await shoot(page, "kit");
});

test("kit at 200% zoom", async ({ browser, baseURL }) => {
  // A 1440 px window at 200% zoom lays out 720 CSS px at 2 device pixels each.
  const zoomed = await browser.newContext({
    baseURL,
    viewport: { width: 720, height: 900 },
    deviceScaleFactor: 2,
    locale: "fr-FR",
  });
  const page = await zoomed.newPage();
  await page.goto("/kit");
  await expect(
    page.getByRole("heading", { name: "Reste à dépenser" }).first(),
  ).toBeVisible();
  const dir = shotsDir("rb-web");
  for (const scheme of dir ? (["light", "dark"] as const) : []) {
    await page.emulateMedia({ colorScheme: scheme });
    await settle(page);
    await page.screenshot({
      path: `${dir}/kit-zoom200-${scheme}.png`,
      fullPage: true,
    });
  }
  await zoomed.close();
});

// Phase 2 gate screenshots (hardening plan, Task W6): Add and Activity,
// compact and expanded, light and dark.
async function snap(page: Page, name: string) {
  const dir = shotsDir("p2-web");
  if (!dir) return skipShots(page);
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await settle(page);
    await page.screenshot({ path: `${dir}/${name}-${scheme}.png` });
  }
  await page.emulateMedia({ colorScheme: "light" });
}

/** Today in Paris: the three expenses the shots show are today's. */
const TODAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
}).format(new Date());
const SHOT_ROWS = [
  [1290, "Marché"],
  [740, "Pharmacie"],
  [4500, "Plein"],
] as const;
const ids = SHOT_ROWS.map(
  (_, i) => `0000e2e7-0000-4000-8000-00000000000${i + 1}`,
);

test.describe("on the browser's store", () => {
  // Activity and Add read the browser's store (local-first, Task WT1): the
  // example world with today's three expenses, in this test's own Pocket.
  test.use({
    pocket: "test",
    seed: quietWorld(
      SHOT_ROWS.map(([amount, description], i) =>
        worldTransaction({
          id: ids[i] as string,
          amount,
          date: TODAY,
          description,
        }),
      ),
    ),
  });

  test("add and activity", async ({ app: page }) => {
    for (const [size, width, height] of [
      ["compact", 390, 844],
      ["expanded", 1440, 900],
    ] as const) {
      await page.setViewportSize({ width, height });
      await page.goto("/activity");
      await expect(page.getByRole("region", { name: "Liste" })).toBeVisible();
      await snap(page, `activity-${size}`);
      await page.locator(`[id="operation-${ids[0]}"]`).click();
      await expect(page).toHaveURL(/[?&]tx=/);
      await snap(page, `activity-detail-${size}`);

      await page.goto("/activity");
      await page.getByRole("link", { name: "Ajouter une dépense" }).click();
      const dialog = page.getByRole("dialog", { name: "Nouvelle dépense" });
      await expect(
        dialog.getByRole("textbox", { name: /^Montant/ }),
      ).toBeFocused();
      await page.keyboard.type("12,90");
      await snap(page, `add-${size}`);
    }
  });
});
