// Rebrand gate screenshots (rebrand plan, Task W6): /kit, /login and /plan at
// 390 and 1440 px, light and dark, and /kit at 200% zoom. Runs after
// plan.spec.ts, so Plan shows the example world for décembre 2026.
import { mkdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";

const SHOTS = "/private/tmp/pocket-shots/rb-web";

async function settle(page: Page) {
  // Arrival motion shows its end state (the title swipe drawn in full).
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Next's dev badge is not part of the app.
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

async function shoot(page: Page, name: string) {
  mkdirSync(SHOTS, { recursive: true });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await settle(page);
      await page.screenshot({
        path: `${SHOTS}/${name}-${width}-${scheme}.png`,
        fullPage: true,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test("login", async ({ page }) => {
  await page.goto("/login");
  await expect(
    page.getByRole("button", { name: "Se connecter" }),
  ).toBeVisible();
  await shoot(page, "login");
});

test("plan and kit", async ({ loggedIn: page }) => {
  await page.goto("/plan?month=2026-12");
  await expect(page.getByRole("heading", { name: "Plan" })).toBeVisible();
  await shoot(page, "plan");
  await page.goto("/kit");
  await expect(page.getByText("Reste à dépenser")).toBeVisible();
  await shoot(page, "kit");
});

test("kit at 200% zoom", async ({ browser, baseURL, loggedIn }) => {
  const cookies = await loggedIn.context().cookies();
  // A 1440 px window at 200% zoom lays out 720 CSS px at 2 device pixels each.
  const zoomed = await browser.newContext({
    baseURL,
    viewport: { width: 720, height: 900 },
    deviceScaleFactor: 2,
    locale: "fr-FR",
  });
  await zoomed.addCookies(cookies);
  const page = await zoomed.newPage();
  await page.goto("/kit");
  await expect(page.getByText("Reste à dépenser")).toBeVisible();
  mkdirSync(SHOTS, { recursive: true });
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await settle(page);
    await page.screenshot({
      path: `${SHOTS}/kit-zoom200-${scheme}.png`,
      fullPage: true,
    });
  }
  await zoomed.close();
});
