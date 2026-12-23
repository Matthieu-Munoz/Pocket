// What Point de la semaine opens (weekly-check-in.md § As locked), on the
// example world, Sunday 13 December 2026: its purchases, its weekly lines and
// next week's payments; a line made for a purchase none fits; and the page
// left with its last answer still to undo. A Pocket of its own: the week ends
// done.
import type { Id } from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { homePocket } from "./fixtures";
import {
  expect,
  expectAccessible,
  relayState,
  runOnRelay,
  shotsDir,
  test,
} from "./store-world";

test.describe.configure({ mode: "serial" });

const TODAY = "2026-12-13";
let prepared: Promise<unknown> | null = null;
test.beforeEach(async ({ store }) => {
  // Due from the start of the Sunday (check-in.spec.ts says why).
  prepared ??= runOnRelay(
    store.pocketId,
    {
      type: "settings.patch",
      body: { reminders: { weeklyDay: 7, weeklyTime: "00:00" } },
    },
    TODAY as never,
  );
  await prepared;
});

type Page = import("@playwright/test").Page;
const front = (page: Page) => page.locator(".cl-pk [data-slip-front]");
const snackbar = (page: Page) =>
  page.getByRole("status").filter({ hasText: /\S/ }).last();
const reader = (page: Page) => page.getByRole("slider", { name: "Jour" });

async function shoot(page: Page, name: string) {
  const dir = shotsDir("act-today-web");
  if (!dir) return;
  for (const width of [390, 1440])
    for (const colorScheme of ["light", "dark"] as const) {
      await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.waitForTimeout(300);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${colorScheme}.png`,
        fullPage: (await page.locator("dialog[open]").count()) === 0,
      });
    }
  await page.emulateMedia({
    colorScheme: "light",
    reducedMotion: "no-preference",
  });
  await page.setViewportSize({ width: 1280, height: 900 });
}

test("Plus tard on Home's slip can be taken back", async ({ page }) => {
  await page.goto("/");
  const slip = homePocket(page).getByRole("button", {
    name: "Point de la semaine",
    exact: true,
  });
  await slip.first().click({ position: { x: 40, y: 12 } });
  const sheet = page.getByRole("dialog", { name: "Point de la semaine" });
  if (!(await sheet.isVisible().catch(() => false)))
    await front(page)
      .or(homePocket(page).locator("[data-slip-front]"))
      .getByRole("button")
      .first()
      .click();
  await sheet.getByRole("button", { name: "Plus tard" }).click();
  await expect(snackbar(page)).toContainText("Plus tard");
  await expect(homePocket(page)).not.toContainText("Point de la semaine");
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(homePocket(page)).toContainText("Point de la semaine");
});

test("a purchase opens its operation, Back finds the day read; its menu; Escape from anywhere", async ({
  page,
}) => {
  await page.goto("/check-in");
  await reader(page).focus();
  for (const key of ["Home", "ArrowRight", "ArrowRight"])
    await page.keyboard.press(key);
  const list = page.locator("section", { hasText: "Mercredi 9 décembre" });
  const row = list.getByRole("link", { name: /^Pharmacie/ });
  await row.click();
  await expect(page).toHaveURL(new RegExp(`tx=${X.transactions.pharmacie}`));
  await page.goBack();
  await expect(reader(page)).toHaveAttribute("aria-valuenow", "2");

  await row.click({ button: "right" });
  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expectAccessible(page, "Point, a purchase's menu");
  await shoot(page, "point-menu");
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
  // The menu's own Escape: the day stays.
  await expect(reader(page)).toHaveAttribute("aria-valuenow", "2");
  await row.focus();
  await page.keyboard.press("Escape");
  await expect(reader(page)).toHaveAttribute("aria-valuenow", "7");
  await expect(reader(page)).toBeFocused();
});

test("a weekly line opens its operations, a payment its line, the slip its operation", async ({
  page,
}) => {
  await page.goto("/check-in");
  const bar = page.locator(`[data-bar="${X.lines.courses}"]`);
  await bar.getByRole("button", { name: /^Courses/ }).click();
  await shoot(page, "point-bar-open");
  await bar.getByRole("button", { name: "Opérations" }).click();
  await expect(page).toHaveURL(
    new RegExp(`month=2026-12&focus=${X.lines.courses}`),
  );
  await page.goBack();
  await page.locator("[data-ticket]").first().click();
  await expect(page).toHaveURL(/\/plan\?.*line=/);
  await page.goBack();
  await front(page).getByRole("link", { name: "Pharmacie" }).click();
  await expect(page).toHaveURL(new RegExp(`tx=${X.transactions.pharmacie}`));
});

test("Nouvelle ligne: cancelled, the question stays; saved, the purchase goes in it", async ({
  page,
  store,
}) => {
  await page.goto("/check-in");
  await shoot(page, "point-new-line");
  const tile = front(page).getByRole("button", { name: "Nouvelle ligne" });
  await tile.click();
  const dialog = page.locator("dialog[open]");
  await expect(dialog.getByLabel("Nom")).toBeVisible();
  await shoot(page, "point-new-line-form");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(front(page)).toContainText("Pharmacie");
  await tile.click();
  await dialog.getByLabel("Nom").fill("Santé");
  await dialog.getByLabel(/^Montant/).fill("30");
  await dialog.locator("button[type=submit]").click();
  await expect(snackbar(page)).toContainText("Pharmacie dans Santé");
  await expect(front(page)).toContainText("Ta banque affiche ce solde");
  await expect
    .poll(async () => {
      const state = await relayState(store.pocketId);
      const tx = state.get("transaction", X.transactions.pharmacie as Id);
      return state.all("line").find((l) => l.id === tx?.lineId)?.name;
    })
    .toBe("Santé");
});

test("left with the last answer still to undo: the week is done, and Annuler gone", async ({
  page,
  store,
}) => {
  const doneAt = async () =>
    (await relayState(store.pocketId))
      .all("checkIn")
      .find((c) => c.week === "2026-12-07")?.doneAt ?? null;
  await page.goto("/check-in");
  await front(page).getByRole("button", { name: "Oui" }).click();
  const undo = snackbar(page).getByRole("button", { name: "Annuler" });
  await expect(undo).toBeVisible();
  expect(await doneAt()).toBeNull();
  await page.getByRole("link", { name: /^Pharmacie/ }).click();
  await expect(page).toHaveURL(/tx=/);
  await expect(page.getByRole("button", { name: "Annuler" })).toHaveCount(0);
  await expect.poll(doneAt).not.toBeNull();
  await page.goBack();
  await expect(page.locator(".cl-pk")).toHaveAttribute("data-shut", /./);
  await expect(front(page)).toHaveCount(0);
});
