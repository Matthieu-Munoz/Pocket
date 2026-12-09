// Pocket has no login: `/` opens straight into the app, and the API answers
// without credentials.
import { expect, test } from "./fixtures";

test("/ opens the app with no login", async ({ page, request }) => {
  await page.goto("/");
  // A fresh database opens Premiers pas; once set up, Home.
  await expect(page).toHaveURL(/:\d+\/(setup\/start-day)?$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const settings = await request.get("/api/settings");
  expect(settings.status()).toBe(200);
});
