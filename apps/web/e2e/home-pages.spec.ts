// The pocket's two pages on Home (home.md § Accounts in the pocket), on the
// example world, 10 December 2026: its rows, how a page is turned, and the
// first page every time Home opens. Then what Visible à l’accueil changes there.

import type { Page } from "@playwright/test";
import type { IsoDate } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import {
  expect,
  expectAccessible,
  homeForecast,
  homePocket,
  shotsDir,
  test,
} from "./fixtures";
import { relayState, runOnRelay } from "./store";

test.use({ seed: exampleWorld });

/** Only with E2E_SHOTS. */
async function shoot(page: Page, name: string) {
  const dir = shotsDir("home-web");
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

const dot = (page: Page, of: 1 | 2) =>
  homePocket(page).getByRole("button", {
    name: new RegExp(`, page ${of} sur 2$`),
  });

/** The row rests on this page, the only one that can be reached, and its dot says so. */
async function expectPage(page: Page, index: 0 | 1) {
  await expect
    .poll(() =>
      homePocket(page)
        .locator(".obj-pages")
        .evaluate((row) => ({
          at: Math.round((row.scrollLeft / row.clientWidth) * 100) / 100,
          reached: [...row.children].flatMap((el, i) =>
            el.hasAttribute("inert") ? [] : [i],
          ),
        })),
    )
    .toEqual({ at: index, reached: [index] });
  await expect(dot(page, index === 0 ? 1 : 2)).toHaveAttribute(
    "aria-current",
    "true",
  );
}

/** One finger across the pocket in Chromium, without its dots. */
async function swipe(page: Page) {
  const box = await homePocket(page).locator(".obj-pages").boundingBox();
  if (!box) throw new Error("No pocket");
  const session = await page.context().newCDPSession(page);
  try {
    for (let i = 0; i <= 8; i++) {
      await session.send("Input.dispatchTouchEvent", {
        type: i === 0 ? "touchStart" : "touchMove",
        touchPoints: [
          {
            x: box.x + box.width * (0.9 - i / 10),
            y: box.y + box.height * 0.75,
          },
        ],
      });
    }
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  } finally {
    await session.detach();
  }
}

test("the accounts are the second page: the dots, the arrows, a swipe", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(homeForecast(page)).toContainText("507,85 €");
  await expectPage(page, 0);
  const height = async () =>
    Math.round((await homePocket(page).boundingBox())?.height ?? 0);
  const first = await height();
  await dot(page, 2).click();
  await expectPage(page, 1);
  // One height for every page.
  expect(await height()).toBe(first);
  const rows = homePocket(page).locator(".obj-pages li");
  await expect(rows).toHaveCount(3);
  await expect(rows.first()).toContainText("1 482,35 €");
  await expect(rows.first()).toContainText("1 253,60 €");
  await expectAccessible(page, "Home, the pocket's accounts");
  await shoot(page, "pocket-accounts-390");
  await dot(page, 2).press("ArrowLeft");
  await expectPage(page, 0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await swipe(page);
  await expectPage(page, 1);
  await rows.first().getByRole("button").click();
  await expect(
    page.getByRole("dialog", { name: "Compte courant" }),
  ).toBeVisible();
});

test("Home opens on the first page every time: left on the second and back, twice", async ({
  page,
}) => {
  await page.goto("/");
  const tab = (name: string) =>
    page
      .getByRole("navigation", { name: "Navigation principale" })
      .getByRole("link", { name, exact: true })
      .filter({ visible: true });
  for (let round = 0; round < 2; round++) {
    await expectPage(page, 0);
    await dot(page, 2).click();
    await expectPage(page, 1);
    await tab("Plan").click();
    await expect(page).toHaveURL(/\/plan/);
    await tab("Accueil").click();
    await expect(page).toHaveURL("/");
  }
  await expectPage(page, 0);
  await homeForecast(page).click();
  await expect(
    page.getByRole("dialog", { name: "D’où vient ton reste" }),
  ).toBeVisible();
});

const visibility = (page: Page) =>
  page.getByRole("menuitemcheckbox", { name: "Visible à l’accueil" });
const actions = (page: Page, name: string) =>
  page
    .getByRole("region", { name, exact: true })
    .getByRole("button", { name: "Plus d’actions", exact: true });
const livretVisible = async (pocket: string) =>
  (await relayState(pocket)).get("account", exampleIds.accounts.livretA)
    ?.starred;

test("Visible à l’accueil adds Livret A after the main account and shows its card", async ({
  page,
  account,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/accounts");
  // The main account is always present. A loan cannot take its place.
  await actions(page, "Compte courant").click();
  await expect(
    page.getByRole("menu", { name: "Plus d’actions", exact: true }),
  ).toBeVisible();
  await expect(visibility(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Prêt auto,/ }).click();
  await page
    .getByRole("button", { name: "Plus d’actions pour Prêt auto" })
    .click();
  await expect(
    page.getByRole("menu", {
      name: "Plus d’actions pour Prêt auto",
      exact: true,
    }),
  ).toBeVisible();
  await expect(visibility(page)).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: /^Épargne, Livret A,/ }).click();
  await actions(page, "Livret A").click();
  await expect(visibility(page)).toHaveAttribute("aria-checked", "false");
  await visibility(page).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Ajouté à l’accueil" }),
  ).toBeVisible();
  await expect.poll(() => livretVisible(account.pocketId)).toBe(true);
  await page.goto("/");
  await expectPage(page, 0);
  const rows = homePocket(page).locator(".obj-pages li");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(1)).toContainText("Livret A");
  await expect(
    page
      .getByRole("region", { name: "Comptes", exact: true })
      .getByRole("button", { name: /^Livret A/ }),
  ).toBeVisible();
});

test("another month has one page, and no dots", async ({ page }) => {
  await page.goto("/?month=2026-11");
  await expect(homePocket(page, "Il restait")).toBeVisible();
  await expect(homePocket(page).locator(".obj-pages")).toHaveCount(0);
  await expect(homeForecast(page)).toHaveCount(0);
});

test("a remote visibility change is quiet, local changes offer Undo and work with Space", async ({
  page,
  account,
}) => {
  await page.goto(`/accounts#account=${exampleIds.accounts.livretA}`);
  const menu = actions(page, "Livret A");
  const choice = visibility(page);
  await menu.click();
  await expect(choice).toHaveAttribute("aria-checked", "false");
  await runOnRelay(
    account.pocketId,
    {
      type: "account.star",
      id: exampleIds.accounts.livretA,
      body: { starred: true },
    },
    "2026-12-10" as IsoDate,
  );
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(choice).toHaveAttribute("aria-checked", "true");
  const notice = page
    .getByRole("status")
    .filter({ hasText: /(?:Ajouté à|Retiré de) l’accueil/ });
  await expect(notice).toHaveCount(0);
  await choice.click();
  await expect(notice).toContainText("Retiré de l’accueil");
  await expect.poll(() => livretVisible(account.pocketId)).toBe(false);
  await menu.press("Enter");
  await expect(choice).toHaveAttribute("aria-checked", "false");
  await choice.press("Space");
  await expect(notice).toContainText("Ajouté à l’accueil");
  await expect.poll(() => livretVisible(account.pocketId)).toBe(true);
  // The outgoing snackbar remains inert in this status region during its fade.
  await notice
    .locator(":scope > :not([inert])")
    .filter({ hasText: "Ajouté à l’accueil" })
    .getByRole("button", { name: "Annuler" })
    .click();
  await expect.poll(() => livretVisible(account.pocketId)).toBe(false);
  await menu.click();
  await expect(choice).toHaveAttribute("aria-checked", "false");
});
