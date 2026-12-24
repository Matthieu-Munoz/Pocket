// What was entered in Premiers pas can be changed, taken away and left for
// later (setup.md § Interactions, § States), from setup's last step back.
// The first month's worked example: Compte courant, Espèces, Livret A with
// its pot Épargne générale, and five lines.
// Screenshots with E2E_SHOTS set: 390 and 1280 px, light and dark.
import type { Locator, Page } from "@playwright/test";
import { firstMonthWorld } from "../src/ui/first-month/first-month.testing";
import {
  expect,
  expectAccessible,
  expectNoSidewaysScroll,
  shotsDir,
  skipShots,
  tabTo,
  test,
} from "./fixtures";

const world = firstMonthWorld({ current: 115000, cash: 5000 });

test.use({
  world: "seeded",
  today: "2026-12-15",
  pocket: "test",
  seed: world,
});

const main = (page: Page) => page.getByRole("main");
const button = (at: Page | Locator, name: string | RegExp) =>
  at.getByRole("button", { name, exact: typeof name === "string" });
const said = (page: Page, message: string) =>
  page.getByRole("status").filter({ hasText: message });

/** The message is above the pinned margin, which changes meanwhile. */
async function expectAboveMargin(page: Page) {
  await expect
    .poll(async () => {
      const snack = await page.locator(".pocket-snackbar").boundingBox();
      const bar = await page.locator("[data-pinned]").boundingBox();
      return snack && bar ? bar.y - snack.y - snack.height : -1;
    })
    .toBeGreaterThanOrEqual(0);
}

async function shoot(page: Page, name: string) {
  const dir = shotsDir("act-setup");
  if (!dir) return skipShots(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [width, height] of [
    [390, 844],
    [1280, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.waitForTimeout(250);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${colorScheme}.png`,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test("an account's row opens its sheet, by press and by keyboard", async ({
  page,
}) => {
  await page.goto("/setup/accounts");
  const row = button(main(page), /^Espèces .*euros$/);
  await row.click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByLabel("Nom")).toHaveValue("Espèces");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await tabTo(page, row);
  await page.keyboard.press("Enter");
  await expect(sheet.getByLabel("Nom")).toHaveValue("Espèces");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expectAccessible(page, "setup step 2, rows that open");
  await expectNoSidewaysScroll(page, "setup step 2 at 200 %", 195);
  await shoot(page, "accounts");
});

test("an account made by mistake goes and comes back; one in use says why (SY-32)", async ({
  page,
}) => {
  await page.goto("/setup/accounts");
  const sheet = page.getByRole("dialog");
  await button(main(page), /^Livret A .*euros/).click();
  await button(sheet, "Supprimer").click();
  await expect(sheet.getByRole("alert").filter({ hasText: /./ })).toBeVisible();
  await expectAccessible(page, "setup step 2, an account that stays");
  await shoot(page, "account-stays");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  const row = button(main(page), /^Espèces .*euros$/);
  await row.click();
  await button(sheet, "Supprimer").click();
  await expect(sheet).toBeHidden();
  await expect(row).toHaveCount(0);
  await expect(said(page, "Compte supprimé")).toBeVisible();
  await button(page, "Annuler").click();
  await expect(row).toBeVisible();
});

test("a pot removed from its sheet comes back with Annuler", async ({
  page,
}) => {
  await page.goto("/setup/pots");
  const pot = button(page, /^Poche Épargne générale, dans /);
  await pot.click();
  const sheet = page.getByRole("dialog");
  await expect(button(sheet, "Supprimer")).toBeVisible();
  await expectAccessible(page, "setup step 3, a pot's sheet");
  await shoot(page, "pot-sheet");
  await button(sheet, "Supprimer").click();
  await expect(sheet).toBeHidden();
  await expect(pot).toHaveCount(0);
  await expect(said(page, "Poche archivée")).toBeVisible();
  await shoot(page, "pot-removed");
  await button(page, "Annuler").click();
  await expect(pot).toBeVisible();
});

test("a line removed from its sheet comes back with Annuler", async ({
  page,
}) => {
  await page.goto("/setup/lines");
  const line = button(main(page), /^Téléphone/);
  await line.click();
  const sheet = page.getByRole("dialog");
  await expect(button(sheet, "Supprimer")).toBeVisible();
  await expectAccessible(page, "setup step 5, a line's sheet");
  await shoot(page, "line-sheet");
  await button(sheet, "Supprimer").click();
  await expect(sheet).toBeHidden();
  await expect(line).toHaveCount(0);
  await expect(said(page, "Ligne supprimée")).toBeVisible();
  await expectAboveMargin(page);
  await shoot(page, "line-removed");
  await button(page, "Annuler").click();
  await expect(line).toBeVisible();
});

test.describe("with few groups, the step shorter than the window", () => {
  const lines = world.lines.filter((l) =>
    ["Salaire", "Loyer", "Téléphone"].includes(l.name),
  );
  test.use({
    seed: {
      ...world,
      lines,
      groups: world.groups.filter((g) => lines.some((l) => l.groupId === g.id)),
    },
  });

  for (const [width, height] of [
    [1280, 900],
    [820, 1180],
  ] as const)
    test(`a removed line's message leaves the margin readable at ${width} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      await page.goto("/setup/lines");
      const line = button(main(page), /^Téléphone/);
      await line.click();
      const foot = () =>
        page
          .locator("[data-pinned]")
          .evaluate((el) => innerHeight - el.getBoundingClientRect().bottom);
      // The bar is at the end of the content, not at the window's foot.
      expect(await foot()).toBeGreaterThan(0);
      const sheet = page.getByRole("dialog");
      await button(sheet, "Supprimer").click();
      // While it closes, its own _Annuler_ is still there.
      await expect(sheet).toBeHidden();
      await expect(said(page, "Ligne supprimée")).toBeVisible();
      await expect(line).toHaveCount(0);
      await expectAboveMargin(page);
      await shoot(page, `short-line-removed-from-${width}`);
      await button(page, "Annuler").click();
      await expect(line).toBeVisible();
    });
});

test("the groups' ticks and step 6's corrections are still there after Retour", async ({
  page,
}) => {
  await page.goto("/setup/groups");
  const box = (name: string) =>
    main(page).getByRole("checkbox", { name: new RegExp(`^${name}`) });
  // Logement holds Loyer: it stays, and says why.
  await expect(box("Logement")).toBeDisabled();
  await expect(main(page)).toContainText("Utilisé par 1 ligne");
  await box("Sorties").uncheck();
  await expectAccessible(page, "setup step 4, groups in use");
  await expectNoSidewaysScroll(page, "setup step 4 at 200 %", 195);
  await shoot(page, "groups");
  await page.getByRole("link", { name: "Retour" }).click();
  await expect(page).toHaveURL("/setup/pots");
  await button(page, "Continuer").click();
  await expect(page).toHaveURL("/setup/groups");
  await expect(box("Sorties")).not.toBeChecked();

  await button(page, "Continuer").click();
  await expect(page).toHaveURL("/setup/lines");
  await button(page, "Continuer").click();
  await expect(page).toHaveURL("/setup/already");
  await box("Téléphone, ").uncheck();
  await page.getByRole("link", { name: "Retour" }).click();
  await expect(page).toHaveURL("/setup/lines");
  await button(page, "Continuer").click();
  await expect(page).toHaveURL("/setup/already");
  await expect(box("Téléphone, ")).not.toBeChecked();
});

test.describe("with no account yet", () => {
  test.use({
    seed: {
      ...world,
      settings: {
        ...world.settings,
        setupStep: "accounts",
        defaultAccountId: null,
      },
      accounts: [],
      pots: [],
      lines: [],
      transactions: [],
    },
  });

  test("Continuer stays enabled and says what is missing", async ({ page }) => {
    await page.goto("/setup/accounts");
    const alert = main(page)
      .getByRole("alert")
      .filter({ hasText: "Ajouter un compte" });
    await expect(alert).toHaveCount(0);
    await button(page, "Continuer").click();
    await expect(alert).toBeVisible();
    await expect(page).toHaveURL("/setup/accounts");
    await expectAccessible(page, "setup step 2, nothing yet");
    await shoot(page, "accounts-missing");
  });
});

test("Réglages offline: the account's actions say why they wait", async ({
  page,
  context,
}) => {
  await page.goto("/settings");
  const signOut = button(page, /^Se déconnecter(?! partout)/);
  await expect(signOut).toBeVisible();
  await context.setOffline(true);
  await signOut.scrollIntoViewIfNeeded();
  await expect(signOut).toContainText("Disponible en ligne");
  await shoot(page, "settings-offline");
  await context.setOffline(false);
  await expect(signOut).not.toContainText("Disponible en ligne");
});
