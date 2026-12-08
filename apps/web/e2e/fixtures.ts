// Shared E2E fixtures. `app` opens the app (no login: it opens straight
// into its screens), so every test that uses it starts on /plan, or on
// Premiers pas while the account has no setup yet (setup.md § Entry points).
import { test as base, expect, type Page } from "@playwright/test";

export const test = base.extend<{ app: Page }>({
  app: async ({ page }, use) => {
    await page.goto("/plan");
    await expect(page).toHaveURL(/\/(plan|setup\/start-day)$/);
    await use(page);
  },
});

export { expect };
