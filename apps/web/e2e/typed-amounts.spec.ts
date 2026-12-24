// What typing an amount does across the app: a sum shows as typed with its
// total under it (LG-02, AC-69, PL-41, TD-69), and a new object's form opens
// on its first empty field, an edit's doesn't (SY-85).
// Screenshots with E2E_SHOTS set: 390 and 1280 px, light and dark.
import type { Locator, Page } from "@playwright/test";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import {
  expect,
  expectAccessible,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";

async function shoot(page: Page, name: string) {
  const dir = shotsDir("act-amounts");
  if (!dir) return skipShots(page);
  for (const [width, height] of [
    [390, 844],
    [1280, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.waitForTimeout(400);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${colorScheme}.png`,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
}

/** Types a sum, reads its total under the field, and where nothing moved. */
async function typeSum(page: Page, field: Locator, below?: Locator) {
  // An amount first: what a sheet says of one is there already.
  await field.fill("12");
  // The sheet has finished opening.
  await page.waitForTimeout(600);
  const at = await below?.boundingBox();
  await field.press("End");
  await field.pressSequentially("+3,50");
  await expect(field).toHaveValue("12+3,50");
  await expect(page.locator("[data-sum-total]").first()).toHaveText(
    /^15,50\s€$/,
  );
  expect(await below?.boundingBox()).toEqual(at);
}

/** A paste that is no amount, without the system's clipboard. */
async function pasteWords(field: Locator) {
  await field.selectText();
  await field.evaluate((el) => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(el, "bonjour");
    el.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }),
    );
  });
}

async function fromPlanMenu(page: Page, item: string) {
  await page.goto("/plan");
  await page
    .getByRole("button", { name: "Ajouter une ligne au plan", exact: true })
    .click();
  await page.getByRole("menuitem", { name: item }).click();
  const pane = page.locator("[data-plan-detail]");
  await expect(pane).toBeVisible();
  return pane;
}

test("Add keeps the sum on one line, its total in the message's line", async ({
  page,
}) => {
  await page.goto("/add");
  const field = page.getByRole("textbox", { name: "Montant" });
  await typeSum(page, field);
  await expectAccessible(page, "Add, a sum");
  await shoot(page, "add-sum");
});

test("a bill's sheet, its own line, and a refused paste", async ({ page }) => {
  await page.goto("/");
  await page.locator("[data-slip-do]").first().click();
  const sheet = page.getByRole("dialog", { name: "Montant de la facture" });
  const field = sheet.getByRole("textbox", { name: "Montant" });
  await typeSum(page, field, sheet.getByRole("button", { name: "Valider" }));
  await shoot(page, "bill-sum");
});

test("a tried purchase, with no line of its own", async ({ page }) => {
  await page.goto("/ahead");
  await page.getByRole("button", { name: "Projet" }).click();
  const sheet = page.getByRole("dialog");
  await typeSum(page, sheet.locator("input").first(), sheet.getByLabel("Nom"));
  await shoot(page, "project-sum");
});

test("a new instalment opens on its amount, a sum in it", async ({ page }) => {
  const pane = await fromPlanMenu(page, "Achat en plusieurs fois");
  const total = pane.getByRole("textbox", { name: /^Montant total/ });
  await expect(total).toBeFocused();
  await typeSum(page, total);
  await shoot(page, "instalment-sum");
});

test("a new set-aside opens on its amount", async ({ page }) => {
  await page.goto("/plan?panel=provision");
  const pane = page.locator("[data-plan-detail]");
  await expect(
    pane.getByRole("textbox", { name: "Montant", exact: true }),
  ).toBeFocused();
});

test("a new group opens on its name, a new account on its balance", async ({
  page,
}) => {
  await page.goto("/plan?panel=groups");
  await page.getByRole("button", { name: "Nouveau groupe" }).click();
  await expect(
    page.getByRole("dialog", { name: "Nouveau groupe" }).getByLabel("Nom"),
  ).toBeFocused();
  await page.goto("/accounts");
  await page
    .getByRole("main")
    .getByRole("button", { name: "Ajouter", exact: true })
    .click();
  await page.getByRole("menuitem", { name: /Un compte/ }).click();
  const add = page.getByRole("dialog", { name: "Ajouter un compte" });
  const balance = add.getByRole("textbox", { name: /^Solde aujourd/ });
  await expect(balance).toBeFocused();
  await typeSum(page, balance);
  await shoot(page, "account-sum");
});

test("a pot's monthly amount keeps its last total while the sum goes on", async ({
  page,
}) => {
  await page.goto(`/accounts#pot=${exampleIds.pots.voyage}`);
  await page.getByRole("button", { name: /^Chaque mois, 200 euros/ }).click();
  const sheet = page.getByRole("dialog", { name: "Chaque mois" });
  const field = sheet.getByRole("textbox", { name: "Montant" });
  const total = sheet.locator("[data-sum-total]");
  await field.fill("");
  await field.pressSequentially("200+");
  await expect(sheet.getByRole("alert")).toHaveCount(0);
  await field.pressSequentially("50");
  await expect(total).toHaveText(/^250\s€$/);
  await field.pressSequentially("+");
  await expect(total).toHaveText(/^250\s€$/);
  await expect(sheet.getByRole("alert")).toHaveCount(0);
  // Left there, why; back in it, the total again.
  await field.press("Tab");
  await expect(sheet.getByRole("alert")).toHaveText("Indique un montant");
  await field.press("End");
  await field.press("Backspace");
  await expect(total).toHaveText(/^250\s€$/);
});

test("Comptes: a refused paste corrects no balance until it is edited", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/accounts#account=${exampleIds.accounts.compteCourant}`);
  const main = page.getByRole("main");
  await main
    .getByRole("region", { name: "Compte courant", exact: true })
    .getByRole("button", { name: "Corriger le solde" })
    .click();
  const sheet = page.getByRole("dialog", { name: "Solde à ta banque" });
  const field = sheet.getByRole("textbox", { name: "Montant en euros" });
  const save = sheet.locator("button[type=submit]");
  await field.fill("1469,95");
  await pasteWords(field);
  await expect(field).toHaveValue("1469,95");
  await expect(sheet.getByRole("alert")).toHaveText("Indique un montant");
  await expect(save).toBeDisabled();
  // The sheet comes up from below the screen: its button is there to press.
  await expect(save).toBeInViewport({ ratio: 1 });
  await save.click({ force: true });
  await field.press("Enter");
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("alert")).toHaveText("Indique un montant");
  // The caret at its end, on every system.
  await field.selectText();
  await field.press("ArrowRight");
  await field.press("Backspace");
  await expect(sheet.getByRole("alert")).toHaveCount(0);
  await expect(field).toHaveValue("1469,9");
  await expect(save).toBeEnabled();
  await save.click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("main")).toContainText(/1\s469,90\s€/);
});

test("Comptes: money to put in a pot waits for a refused paste too", async ({
  page,
}) => {
  await page.goto("/accounts");
  await page.getByRole("button", { name: "Répartir" }).first().click();
  const sheet = page.getByRole("dialog", { name: "Ranger dans une poche" });
  const field = sheet.getByRole("textbox", { name: "Montant en euros" });
  await expect(field).toHaveValue("203,32");
  const pots = sheet.locator("[data-pots] button");
  await expect(pots.first()).toBeEnabled();
  await pasteWords(field);
  await expect(field).toHaveValue("203,32");
  await expect(pots.first()).toBeDisabled();
  // Edited, it counts again.
  await field.selectText();
  await field.press("5");
  await expect(field).toHaveValue("5");
  await expect(pots.first()).toBeEnabled();
});

test("Activité: a refused paste saves no operation until it is edited", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/activity");
  await page
    .locator(`#operation-${exampleIds.transactions.sortiesResto}`)
    .click();
  const form = page.getByRole("article");
  const field = form.getByRole("textbox", { name: /^Montant/ });
  const save = form.getByRole("button", { name: "Enregistrer" });
  const why = form.getByRole("alert").filter({ hasText: "Indique un montant" });
  await field.fill("14,50");
  await expect(save).toBeEnabled();
  await pasteWords(field);
  await expect(field).toHaveValue("14,50");
  await expect(why).toHaveCount(1);
  await expect(save).toBeDisabled();
  await save.click({ force: true });
  await field.press("Enter");
  await expect(why).toHaveCount(1);
  await expect(form).toBeVisible();
  // The same amount put back over itself counts again.
  await field.selectText();
  await field.evaluate((el) =>
    el.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertFromPaste" }),
    ),
  );
  await expect(why).toHaveCount(0);
  await expect(save).toBeEnabled();
  await save.click();
  await expect(
    page.locator(`#operation-${exampleIds.transactions.sortiesResto}`),
  ).toContainText("14,50");
});
