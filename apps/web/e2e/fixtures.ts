// Shared E2E fixtures. `loggedIn` signs in through the login page, so every
// test that uses it starts on /plan with a real session cookie, or on
// Premiers pas while the account has no setup yet (setup.md § Entry points).
import { test as base, expect, type Page } from "@playwright/test";

export const E2E_PASSWORD = process.env.E2E_PASSWORD ?? "e2e-mot-de-passe";

export async function logIn(page: Page, path = "/login"): Promise<void> {
  await page.goto(path);
  await page.getByLabel("Mot de passe", { exact: true }).fill(E2E_PASSWORD);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

export const test = base.extend<{ loggedIn: Page }>({
  loggedIn: async ({ page }, use) => {
    await logIn(page, "/login?next=%2Fplan");
    await expect(page).toHaveURL(/\/(plan|setup\/start-day)$/);
    await use(page);
  },
});

export { expect };
