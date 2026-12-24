// A signed-in person lands straight in the app. The routes from before
// accounts stay closed: reads are the first owner's alone, and nothing is
// written through them (src/server/legacy/read-only.ts).
import { expect, test } from "./fixtures";

test("/ opens the app for a signed-in person", async ({ page }) => {
  await page.goto("/");
  // A fresh database opens Premiers pas; once set up, Home.
  await expect(page).toHaveURL(/:\d+\/(setup\/start-day)?$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("the routes from before accounts stay closed", async ({
  request,
  playwright,
  baseURL,
}) => {
  expect((await request.get("/api/settings")).status()).toBe(403);
  expect((await request.patch("/api/settings", { data: {} })).status()).toBe(
    410,
  );
  const signedOut = await playwright.request.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  expect((await signedOut.get("/api/settings")).status()).toBe(401);
  await signedOut.dispose();
});
