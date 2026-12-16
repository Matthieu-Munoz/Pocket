// Home's account pages (home.md § Account pages) on the example world, 10
// December 2026: the main account first, the recap last, the star in Comptes.

import type { Page } from "@playwright/test";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { expect, expectAccessible, shotsDir, test } from "./fixtures";

test.use({ seed: exampleWorld });

/** Only with E2E_SHOTS. */
async function shoot(page: Page, name: string) {
  const dir = shotsDir("home-pages");
  if (dir) await page.screenshot({ path: `${dir}/${name}.png` });
}

/**
 * The pager rests on this page, the only one that can be reached. Not
 * `toBeInViewport`: on a slow load Playwright scrolls the window to click a
 * dot, and the card's title can end above the screen.
 */
async function expectPage(page: Page, index: number) {
  await expect
    .poll(() =>
      page.getByTestId("home-pages").evaluate((box) => ({
        at: box.scrollLeft / box.clientWidth,
        reached: [...box.children].flatMap((el, i) =>
          el.hasAttribute("inert") ? [] : [i],
        ),
      })),
    )
    .toEqual({ at: index, reached: [index] });
}

test("opens on the main account, the recap holds today's card", async ({
  page,
}) => {
  await page.goto("/");
  const main = page
    .getByTestId("home-pages")
    .getByRole("heading", { name: "Compte courant" });
  await expect(main).toBeVisible();
  await expect(
    page.getByRole("button", { name: /reste sur ce compte : 1440 euros 70/ }),
  ).toBeVisible();
  await expectAccessible(page, "home");
  await shoot(page, "pages-main");

  // Where it comes from.
  await page
    .getByRole("button", { name: /reste sur ce compte : 1440 euros 70/ })
    .click();
  const detail = page.getByRole("dialog", { name: "D’où vient ce chiffre" });
  await expect(
    detail.getByText("Virements à recevoir", { exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  // The dots, then the keyboard.
  await page.getByRole("button", { name: "Récap, page 2 sur 2" }).click();
  await expect(
    page.getByRole("button", { name: /^Reste à dépenser : 785 euros 65/ }),
  ).toBeVisible();
  await expectPage(page, 1);
  const cash = page.getByRole("link", { name: "Espèces, reste 40 euros." });
  await expect(cash).toBeVisible();
  await expectAccessible(page, "home");
  await shoot(page, "pages-recap");
  await page.keyboard.press("ArrowLeft");
  await expect(
    page.getByRole("button", { name: "Compte courant, page 1 sur 2" }),
  ).toHaveAttribute("aria-current", "page");
  await page.keyboard.press("ArrowRight");
  await cash.click();
  await expect(page).toHaveURL(/\/accounts\//);
});

test("a star adds the account's page, and takes it away", async ({ page }) => {
  await page.goto("/accounts");
  const star = page
    .getByRole("button", { name: "Afficher Livret A à l’accueil" })
    .first();
  await expect(star).toHaveAttribute("aria-pressed", "false");
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "true");
  // The main account's can't change; a loan has none.
  await expect(
    page
      .getByRole("button", { name: "Compte courant est toujours à l’accueil" })
      .first(),
  ).toHaveAttribute("aria-disabled", "true");
  await expect(
    page.getByRole("button", { name: /Afficher Prêt auto/ }),
  ).toHaveCount(0);
  await shoot(page, "stars");

  await page.goto("/");
  await page.getByRole("button", { name: "Livret A, page 2 sur 3" }).click();
  await expect(
    page.getByRole("button", { name: "Récap, page 3 sur 3" }),
  ).toBeVisible();
  await expectPage(page, 1);
  await expect(
    page.getByRole("heading", { name: "Livret A", level: 2 }),
  ).toBeVisible();

  await page.goto("/accounts");
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "false");
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Récap, page 2 sur 2" }),
  ).toBeVisible();
});

test("another month keeps the one card", async ({ page }) => {
  await page.goto("/?month=2026-11");
  await expect(page.getByText("Reste du mois").first()).toBeVisible();
  await expect(page.getByTestId("home-pages")).toHaveCount(0);
});
