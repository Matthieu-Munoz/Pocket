// Home's account pages (home.md § Account pages) on the example world, 10
// December 2026: the fixed budget forecast, starred accounts and the separate recap.

import type { Page } from "@playwright/test";
import type { IsoDate } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { motion } from "@pocket/tokens";
import {
  expect,
  expectAccessible,
  homeForecast,
  shotsDir,
  test,
} from "./fixtures";
import { runOnRelay } from "./store";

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

async function expectOnlyMain(page: Page) {
  const accounts = page.getByTestId("home-pages");
  await expect(
    accounts.getByText("Compte courant", { exact: true }),
  ).toBeVisible();
  await expect(accounts.locator(":scope > *")).toHaveCount(1);
  await expect(
    page.getByRole("button", {
      name: /^Page (précédente|suivante)$|, page \d+ sur /,
      includeHidden: true,
    }),
  ).toHaveCount(0);
}

test("the budget stays above the main account, with a separate everyday account recap", async ({
  page,
}) => {
  await page.goto("/");
  await expectOnlyMain(page);
  const accounts = page.getByTestId("home-pages");
  const forecast = homeForecast(page);
  await expect(forecast).toHaveAccessibleName(
    /^Reste prévu au 4 janvier\s: 507 euros 85/,
  );
  const main = accounts.getByRole("button", { name: /^Compte courant/ });
  await expect(main).toContainText("Solde");
  await expect(main).toContainText("1 482,35 €");
  await expect(main).toContainText("Solde prévu au 4 janvier");
  await expect(main).toContainText("1 253,60 €");
  const [budgetBox, accountsBox] = await Promise.all([
    forecast.boundingBox(),
    accounts.boundingBox(),
  ]);
  expect(
    (budgetBox?.y ?? Infinity) + (budgetBox?.height ?? 0),
  ).toBeLessThanOrEqual(accountsBox?.y ?? -Infinity);
  await expectAccessible(page, "home");
  await shoot(page, "pages-main");

  await main.click();
  const detail = page.getByRole("dialog");
  await expect(
    detail.getByText("Virements à recevoir", { exact: true }),
  ).toBeVisible();
  await expect(detail).toContainText("1 253,60 €");
  await page.keyboard.press("Escape");
  await expect(detail).toBeHidden();

  await page.getByRole("button", { name: "Comptes de l’accueil" }).click();
  const recap = page.getByRole("dialog");
  await expect(recap.getByRole("listitem")).toHaveCount(3);
  await expect(
    recap.getByRole("link", { name: /^Compte courant/ }),
  ).toBeVisible();
  await expect(
    recap.getByRole("link", { name: /^Carte titres-restaurant/ }),
  ).toBeVisible();
  const cash = recap.getByRole("link", { name: /^Espèces/ });
  await expect(
    recap
      .getByRole("listitem")
      .filter({ has: page.getByRole("link", { name: /^Espèces/ }) }),
  ).toContainText("40,00 €");
  await expectAccessible(page, "Home, all accounts");
  await shoot(page, "pages-recap");
  await expect(
    recap.getByRole("link", { name: "Voir tous les comptes" }),
  ).toHaveAttribute("href", "/accounts");
  await cash.click();
  await expect(page).toHaveURL(`/accounts/${exampleIds.accounts.especes}`);
});

test("the accounts recap opens all accounts", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Comptes de l’accueil" }).click();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Voir tous les comptes" })
    .click();
  await expect(page).toHaveURL("/accounts");
});

/** Touch scroll the account strip in Chromium, without clicking its dots. */
async function swipeAccounts(page: Page) {
  const box = await page.getByTestId("home-pages").boundingBox();
  if (!box) throw new Error("Missing account strip");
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
  const forecast = homeForecast(page);
  await expect(forecast).toContainText("507,85 €");
  const first = page.getByRole("button", {
    name: "Compte courant, page 1 sur 2",
  });
  const second = page.getByRole("button", { name: "Livret A, page 2 sur 2" });
  await expect(first).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("button", { name: /^Récap, page / })).toHaveCount(
    0,
  );
  const marker = second.locator("span").first();
  // Playwright may scroll the page to click. Compare against the containing
  // block instead of viewport coordinates during the parent arrival.
  const geometry = () =>
    second.evaluate((el: HTMLElement) => [
      el.offsetLeft,
      el.offsetTop,
      el.offsetWidth,
      el.offsetHeight,
    ]);
  const bounds = await geometry();
  await expect(marker).toHaveCSS(
    "transition-duration",
    `${motion.web.spatialFast.duration / 1000}s`,
  );
  await second.click();
  await expectPage(page, 1);
  expect(await geometry()).toEqual(bounds);
  const savings = page
    .getByTestId("home-pages")
    .getByRole("button", { name: /^Livret A/ });
  await expect(savings).toContainText("Solde prévu au 4 janvier");
  await expect(savings).toContainText("6 049,17 €");
  await expect(forecast).toBeVisible();
  await expect(forecast).toContainText("507,85 €");
  await page.keyboard.press("ArrowLeft");
  await expect(first).toHaveAttribute("aria-current", "page");
  await expectPage(page, 0);
  await page.keyboard.press("ArrowRight");
  await expect(second).toHaveAttribute("aria-current", "page");
  await expectPage(page, 1);
  await expectAccessible(page, "Home, starred account");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expectPage(page, 0);
  await page.evaluate(() => document.fonts.ready);
  const fixed = page.getByTestId("home-hero");
  const position = await fixed.boundingBox();
  await swipeAccounts(page);
  await expectPage(page, 1);
  await expect(second).toHaveAttribute("aria-current", "page");
  await expect(savings).toContainText("6 049,17 €");
  await expect(forecast).toContainText("507,85 €");
  expect(await fixed.boundingBox()).toEqual(position);
  await expect(page).toHaveURL("/");
  await shoot(page, "pages-swipe");

  await page.goto("/accounts");
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "false");
  await page.goto("/");
  await expectOnlyMain(page);
});

test("another month keeps the one card", async ({ page }) => {
  await page.goto("/?month=2026-11");
  await expect(page.getByText("Reste du mois").first()).toBeVisible();
  await expect(page.getByTestId("home-pages")).toHaveCount(0);
  await expect(homeForecast(page)).toHaveCount(0);
});

test("only the locally starred account celebrates joining Home", async ({
  page,
  account,
}) => {
  await page.goto("/accounts");
  const star = page
    .getByRole("button", { name: "Afficher Livret A à l’accueil" })
    .first();
  await expect(star).toHaveAttribute("aria-pressed", "false");
  await star.evaluate((button) => {
    const animate = SVGSVGElement.prototype.animate;
    SVGSVGElement.prototype.animate = function (...args) {
      if (button.contains(this))
        button.dataset.rewards = String(
          Number(button.dataset.rewards ?? 0) + 1,
        );
      return animate.apply(this, args);
    };
  });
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
  await expect(star).toHaveAttribute("aria-pressed", "true");
  expect(await star.getAttribute("data-rewards")).toBeNull();
  await star.click();
  await expect(star).toHaveAttribute("aria-pressed", "false");
  await star.press("Space");
  await expect(star).toHaveAttribute("data-rewards", "1");
});
