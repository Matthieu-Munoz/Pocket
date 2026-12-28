// What was entered in Premiers pas can be changed, taken away and left for
// later (setup.md § Interactions, § States), from setup's last step back.
// The first month's worked example: Compte courant, Espèces, Livret A with
// its pot Épargne générale, and five lines.
// Screenshots with E2E_SHOTS set: 390 and 1280 px, light and dark.
import type { Locator, Page } from "@playwright/test";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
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
import { worldTransaction } from "./store";

const { compteCourant } = exampleIds.accounts;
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
/** A line's bar: once it is gone, a button offers it again under its name. */
const bar = (page: Page, name: string) =>
  main(page).locator(".obj-bar").filter({ hasText: name });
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

test("an account's name opens its sheet, by press and by keyboard", async ({
  page,
}) => {
  await page.goto("/setup/accounts");
  const name = button(main(page), "Espèces");
  await name.click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByLabel("Nom")).toHaveValue("Espèces");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await tabTo(page, name);
  await page.keyboard.press("Enter");
  await expect(sheet.getByLabel("Nom")).toHaveValue("Espèces");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expectAccessible(page, "setup step 2, rows that open");
  await expectNoSidewaysScroll(page, "setup step 2 at 200 %", 195);
  await shoot(page, "accounts");
});

test("a stored balance typed again is saved at Continuer; what isn't one says why", async ({
  page,
}) => {
  await page.goto("/setup/accounts");
  const cash = main(page).getByRole("textbox", { name: "Espèces" });
  await expect(cash).toHaveValue("50");
  await cash.fill("abc");
  await button(page, "Continuer").click();
  await expect(cash).toBeFocused();
  await expect(cash).toHaveAccessibleDescription("Indique un montant");
  await expectAccessible(page, "setup step 2, a balance that isn't one");
  await shoot(page, "balance-refused");
  await cash.fill("75");
  await button(page, "Continuer").click();
  await expect(page).toHaveURL("/setup/lines");
  await page.getByRole("link", { name: "Étape précédente" }).click();
  await expect(page).toHaveURL("/setup/accounts");
  await expect(cash).toHaveValue("75");
  await page.reload();
  await expect(cash).toHaveValue("75");
});

/** A paste, without the system's clipboard. */
async function paste(field: Locator, text: string) {
  await field.focus();
  await field.evaluate((el, text) => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(el, text);
    el.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }),
    );
  }, text);
}

test("a refused paste in an empty balance isn't 0: Continuer says why and saves nothing", async ({
  page,
}) => {
  await page.goto("/setup/accounts");
  const balance = (name: string) =>
    main(page).getByRole("textbox", { name, exact: true });
  const cash = balance("Espèces");
  await button(page, "Titres-restaurant").click();
  const card = balance("Carte titres-restaurant");
  await paste(card, "1482,35 EUR");
  await expect(card).toHaveValue("");
  await cash.fill("");
  await paste(cash, "+1 482,35 €");
  await expect(cash).toHaveValue("");
  await button(page, "Continuer").click();
  await expect(cash).toBeFocused();
  for (const field of [cash, card])
    await expect(field).toHaveAccessibleDescription("Indique un montant");
  await expect(page).toHaveURL("/setup/accounts");

  // Typed over, or cleared for good, they go on.
  await cash.fill("75");
  await card.fill("1");
  await card.fill("");
  await button(page, "Continuer").click();
  await expect(page).toHaveURL("/setup/lines");
  await page.getByRole("link", { name: "Étape précédente" }).click();
  await expect(cash).toHaveValue("75");
  await expect(card).toHaveValue("0");
});

test("the sheet of a row in error: renaming asks for the balance, and saving one clears the error", async ({
  page,
}) => {
  await page.goto("/setup/accounts");
  const cash = main(page).getByRole("textbox", {
    name: "Espèces",
    exact: true,
  });
  await cash.fill("");
  await paste(cash, "+1 482,35 €");
  await button(page, "Continuer").click();
  await expect(cash).toHaveAccessibleDescription("Indique un montant");

  await main(page)
    .getByRole("button", { name: /^Espèces/ })
    .click();
  const sheet = page.getByRole("dialog");
  const balance = sheet.getByRole("textbox", { name: /Solde aujourd/ });
  // Not 0: it would be written over the stored balance.
  await expect(balance).toHaveValue("");
  await sheet.getByRole("textbox", { name: "Nom" }).fill("Porte-monnaie");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(balance).toBeFocused();
  await balance.fill("1482,35");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toHaveCount(0);

  const renamed = main(page).getByRole("textbox", {
    name: "Porte-monnaie",
    exact: true,
  });
  await expect(renamed).toHaveValue(/^1\s?482,35$/);
  await expect(renamed).not.toHaveAccessibleDescription("Indique un montant");
  await button(page, "Continuer").click();
  await expect(page).toHaveURL("/setup/lines");
});

test.describe("an account that has already moved", () => {
  test.use({
    seed: firstMonthWorld({
      current: 100000,
      cash: 5000,
      transactions: [
        worldTransaction({
          id: "0193a5b2-7c00-7000-8000-0000000f0001",
          amount: 5000,
          accountId: compteCourant,
          date: "2026-12-15",
          createdAt: "2026-12-15T12:00:00.000Z",
          updatedAt: "2026-12-15T12:00:00.000Z",
        }),
      ],
    }),
  });

  test("its balance today is what is typed, and a new name leaves it alone", async ({
    page,
  }) => {
    await page.goto("/setup/accounts");
    const balance = (name: string) =>
      main(page).getByRole("textbox", { name, exact: true });
    const sheet = page.getByRole("dialog");
    await expect(balance("Compte courant")).toHaveValue("950");
    await button(main(page), "Compte courant").click();
    await sheet.getByLabel("Nom").fill("Compte commun");
    await button(sheet, "Enregistrer").click();
    await expect(sheet).toBeHidden();
    await expect(balance("Compte commun")).toHaveValue("950");

    // Typed in the row, then named again before _Continuer_.
    await balance("Compte commun").fill("900");
    await button(main(page), /^Compte commun/).click();
    await expect(sheet.getByLabel("Solde aujourd’hui")).toHaveValue("900");
    await sheet.getByLabel("Nom").fill("Compte joint");
    await button(sheet, "Enregistrer").click();
    await expect(sheet).toBeHidden();
    await expect(balance("Compte joint")).toHaveValue("900");

    await balance("Compte joint").fill("880");
    await button(page, "Continuer").click();
    await expect(page).toHaveURL("/setup/lines");
    await page.reload();
    await page.getByRole("link", { name: "Étape précédente" }).click();
    await expect(balance("Compte joint")).toHaveValue("880");
  });
});

test("an account made by mistake goes and comes back; one in use says why (SY-32)", async ({
  page,
}) => {
  await page.goto("/setup/accounts");
  const sheet = page.getByRole("dialog");
  await button(main(page), /^Livret A/).click();
  await button(sheet, "Supprimer").click();
  await expect(sheet.getByRole("alert").filter({ hasText: /./ })).toBeVisible();
  await expectAccessible(page, "setup step 2, an account that stays");
  await shoot(page, "account-stays");
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();

  const cash = main(page).getByRole("textbox", { name: "Espèces" });
  await button(main(page), "Espèces").click();
  await button(sheet, "Supprimer").click();
  await expect(sheet).toBeHidden();
  await expect(cash).toHaveCount(0);
  await expect(said(page, "Compte supprimé")).toBeVisible();
  await button(page, "Annuler").click();
  await expect(cash).toBeVisible();
});

test("with the text doubled a line's sheet opens on its amount", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/setup/lines");
  await expect(bar(page, "Loyer")).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  // One added first: its button, at the sheet's end, had scrolled it.
  await button(main(page), "Électricité").click();
  const sheet = page.getByRole("dialog", { name: "Électricité" });
  await sheet.getByRole("textbox").fill("30");
  await button(sheet, "Ajouter au plan").click();
  await expect(sheet).toBeHidden();
  await bar(page, "Électricité").click();
  const amount = sheet.getByRole("textbox");
  await expect(amount).toBeFocused();
  await page.waitForTimeout(600);
  await expect(amount).toBeInViewport({ ratio: 0.9 });
});

test("a line removed from its sheet comes back with Annuler", async ({
  page,
}) => {
  await page.goto("/setup/lines");
  const line = bar(page, "Téléphone");
  await line.click();
  const sheet = page.getByRole("dialog");
  await expect(button(sheet, "Supprimer")).toBeVisible();
  await expectAccessible(page, "setup step 3, a line's sheet");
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
      const line = bar(page, "Téléphone");
      await line.click();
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

test("the last step's corrections are still there after going back", async ({
  page,
}) => {
  await page.goto("/setup/already");
  const box = main(page).getByRole("checkbox", { name: /^Téléphone, / });
  await box.uncheck();
  await page.getByRole("link", { name: "Étape précédente" }).click();
  await expect(page).toHaveURL("/setup/lines");
  await button(page, "Continuer").click();
  await expect(page).toHaveURL("/setup/already");
  await expect(box).not.toBeChecked();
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
    // _Compte courant_ is there from the start: taken away, none is left.
    await button(main(page), "Compte courant").click();
    await button(page.getByRole("dialog"), "Supprimer").click();
    await expect(page.locator("#ajouter-current")).toBeFocused();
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
