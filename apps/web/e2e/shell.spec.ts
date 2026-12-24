// The app's shell on the example world, the clock pinned to 10 December 2026:
// what waits to be sent opens from every place that says it, the month's
// heading takes its dates and its swipe whole, the sidebar and the rail answer
// a press on where one already is, an object's page has its own title.
import type { Page } from "@playwright/test";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { expect, expectAccessible, shotsDir, test } from "./fixtures";
import { unsent } from "./store";

test.use({ seed: exampleWorld });

const COMPACT = { width: 390, height: 844 };
const WIDE = { width: 1280, height: 900 };

const shots = shotsDir("shell");
const shoot = async (page: Page, name: string) => {
  if (shots) await page.screenshot({ path: `${shots}/${name}.png` });
};

/** The relay refuses this browser's changes until told otherwise. */
async function refusing(page: Page) {
  const relay = { refuses: true, posts: 0 };
  await page.route("**/api/sync/changes", (route) => {
    if (route.request().method() !== "POST") return route.continue();
    relay.posts++;
    return relay.refuses
      ? route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({ error: { code: "invalid", message: "" } }),
        })
      : route.continue();
  });
  return relay;
}

async function spend(page: Page, amount: string) {
  await page
    .getByRole("link", { name: "Ajouter une dépense" })
    .or(page.getByRole("button", { name: "Ajouter une dépense" }))
    .filter({ visible: true })
    .first()
    .click();
  const add = page.getByRole("dialog", { name: "Nouvelle dépense" });
  await expect(add.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
  await page.keyboard.type(amount);
  await add
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Sans nom, hors plan/ })
    .click();
  await expect(add).toBeHidden();
}

test("a change the relay refuses: every status opens what waits, and Réessayer sends it (TD-10, TD-54, SY-06, SY-59)", async ({
  page,
  account,
}) => {
  const relay = await refusing(page);
  await page.setViewportSize(WIDE);
  await page.goto("/");
  await spend(page, "4,44");
  const sheet = page.getByRole("dialog", { name: "Pas encore envoyées" });
  const line = /^\d modifications? n’(a|ont) pas pu être envoyées?\.$/;
  const close = async () => {
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  };

  // The sidebar.
  await page
    .getByRole("navigation", { name: "Navigation principale" })
    .getByRole("button", { name: /^Synchronisation, / })
    .click();
  await expect(sheet.getByText(line)).toBeVisible();
  await expectAccessible(page, "what waits to be sent");
  await shoot(page, "waits-1280");
  await close();

  // The range line, its dates still opening the months.
  const header = page.locator("header.month-header");
  await header.getByRole("button", { name: /^\d+ non envoyée/ }).click();
  await expect(sheet).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "Choisir un mois" }),
  ).toBeHidden();
  await close();

  // Home's slip, on a phone too.
  await page.setViewportSize(COMPACT);
  await shoot(page, "home-390");
  const slip = page.getByRole("button", { name: /modifications? pas envoyée/ });
  await slip.first().click();
  await expect(sheet).toBeVisible();
  await shoot(page, "waits-390");
  await page.emulateMedia({ colorScheme: "dark" });
  await shoot(page, "waits-390-dark");
  await page.emulateMedia({ colorScheme: "light" });

  // Sent: it closes by itself, and nothing says it any more.
  relay.refuses = false;
  await sheet.getByRole("button", { name: "Réessayer" }).click();
  await expect(sheet).toBeHidden();
  await expect(slip).toHaveCount(0);
  await expect.poll(() => unsent(page, account.pocketId)).toBe(0);
});

test("Réglages has a row for what waits, and Home's Réessayer sends it", async ({
  page,
  account,
}) => {
  const relay = await refusing(page);
  await page.setViewportSize(WIDE);
  await page.goto("/");
  await spend(page, "5,55");
  await page.setViewportSize(COMPACT);
  const slip = page.getByRole("button", { name: /modifications? pas envoyée/ });
  await expect(slip.first()).toBeVisible();
  await page.getByRole("link", { name: "Réglages" }).first().click();
  const row = page.getByRole("button", { name: /^Pas encore envoyées/ });
  await row.click();
  await expect(
    page.getByRole("dialog", { name: "Pas encore envoyées" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await row.scrollIntoViewIfNeeded();
  await shoot(page, "settings-row-390");
  await page.goBack();
  // The press asks the relay, which still refuses: the slip stays.
  const retry = page.getByRole("button", { name: "Réessayer" }).first();
  await expect(retry).toBeVisible();
  const asked = relay.posts;
  await retry.click();
  await expect.poll(() => relay.posts).toBeGreaterThan(asked);
  await expect(slip.first()).toBeVisible();
  // It answers again. Pocket also tries on its own, so the slip may leave
  // before a second press.
  relay.refuses = false;
  await expect(async () => {
    if (await retry.isVisible()) await retry.click({ timeout: 1_000 });
    await expect(slip).toHaveCount(0, { timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
  await expect.poll(() => unsent(page, account.pocketId)).toBe(0);
});

test("the month's dates open the months, the whole heading takes the swipe, and the list is dragged down (TD-50, WB-25, TD-74)", async ({
  page,
}) => {
  await page.setViewportSize(COMPACT);
  await page.goto("/");
  const header = page.locator("header.month-header");
  const dates = header.getByText("5 déc. → 4 janv.", { exact: true }).first();
  await dates.click();
  const months = page.getByRole("dialog", { name: "Choisir un mois" });
  await expect(months).toBeVisible();

  const title = months.getByRole("heading", { name: "Choisir un mois" });
  const drag = async (by: number) => {
    await page.evaluate(() =>
      Promise.all(document.getAnimations().map((a) => a.finished)),
    );
    const at = await title.boundingBox();
    if (!at) throw new Error("no title");
    const [x, y] = [at.x + 20, at.y + 10];
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y + by / 2, { steps: 5 });
    await page.mouse.move(x, y + by, { steps: 5 });
    // It follows the finger.
    const now = await title.boundingBox();
    expect(Math.round((now?.y ?? 0) - at.y)).toBe(by);
    await page.waitForTimeout(150);
    await page.mouse.up();
  };
  await drag(40);
  await expect(months).toBeVisible();
  await expect
    .poll(async () => months.evaluate((d) => d.style.cssText))
    .not.toContain("translate");
  await drag(300);
  await expect(months).toBeHidden();

  // A swipe that starts beside the name, on the dates' line.
  const at = await dates.boundingBox();
  if (!at) throw new Error("no dates");
  await page.mouse.move(at.x + at.width - 4, at.y + 6);
  await page.mouse.down();
  await page.mouse.move(at.x + at.width - 70, at.y + 8, { steps: 6 });
  await page.mouse.up();
  await expect(page).toHaveURL(/month=2027-01/);
  await expect(months).toBeHidden();
});

test("the sidebar: hidden for good, home from its name, and a second press on where one is (TD-57, TD-59, TD-60)", async ({
  page,
}) => {
  await page.setViewportSize(WIDE);
  await page.goto("/activity");
  const sidebar = page.locator("#barre-laterale");
  await expect(
    page.getByRole("region", { name: "Liste" }).getByRole("option").first(),
  ).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 600));
  await sidebar.getByRole("link", { name: "Activité" }).click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await expect(page).toHaveURL(/\/activity$/);

  await sidebar.getByRole("link", { name: "Pocket", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);

  await page.getByRole("button", { name: "Masquer la barre latérale" }).click();
  const show = page.getByRole("button", { name: "Afficher la barre latérale" });
  await expect(show).toBeFocused();
  await page.reload();
  await expect(show).toBeVisible();
  await expect(show).not.toBeFocused();
  expect(await sidebar.evaluate((el) => el.getBoundingClientRect().width)).toBe(
    0,
  );
  await show.click();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Masquer la barre latérale" }),
  ).toBeVisible();
});

test("an account's page has its name for a title, and gives Comptes its own back (SY-70)", async ({
  page,
}) => {
  await page.goto("/accounts");
  await expect(page).toHaveTitle("Comptes – Pocket");
  await page
    .getByRole("main")
    .getByRole("link", { name: /^Compte courant,/ })
    .click();
  await expect(page).toHaveTitle("Compte courant – Pocket");
  await page.goBack();
  await expect(page).toHaveTitle("Comptes – Pocket");
  await page.goto(`/accounts/pots/${exampleIds.pots.voyage}`);
  await expect(page).toHaveTitle("Voyage – Pocket");
  await page
    .getByRole("link", { name: "Plan", exact: true })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page).toHaveTitle("Plan – Pocket");
});

test("Pocket installs from the browser: its manifest and its pictures, signed out too (SY-67)", async ({
  page,
  playwright,
  baseURL,
}) => {
  await page.goto("/");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  const visitor = await playwright.request.newContext({ baseURL });
  const manifest = await (await visitor.get(href ?? "")).json();
  expect(manifest).toMatchObject({
    name: "Pocket",
    lang: "fr",
    start_url: "/",
    display: "standalone",
  });
  for (const icon of manifest.icons as { src: string; type: string }[]) {
    const picture = await visitor.get(icon.src);
    expect(picture.headers()["content-type"]).toBe(icon.type);
  }
  await visitor.dispose();
});
