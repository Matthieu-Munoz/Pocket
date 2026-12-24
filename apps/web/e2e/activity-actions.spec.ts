// The menus of Activité's rows, of its line and of its tags (actions round,
// lane ledger-rows): what a right click offers, that each action lands and
// comes back with Annuler, and where the shortcuts lead.
import type { Page } from "@playwright/test";
import {
  exampleWorld,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import {
  browserBack,
  expect,
  expectAccessible,
  expectSearched,
  shotsDir,
  test,
} from "./fixtures";
import { relayState, runOnRelay } from "./store";

const RESTO = X.transactions.sortiesResto;
const TWIN = "0000e2e1-0000-4000-8000-0000000000a1";
const LARGE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

test.use({ seed: exampleWorld, viewport: LARGE });

const row = (page: Page, id: string) => page.locator(`#operation-${id}`);
const menu = (page: Page) => page.getByRole("menu");
const pick = (page: Page, name: string | RegExp) =>
  menu(page).getByRole("menuitem", { name, exact: true }).click();
const undo = async (page: Page, said: string | RegExp) => {
  const button = page
    .getByRole("status")
    .filter({ hasText: said })
    .getByRole("button", { name: "Annuler" });
  // The snackbar before it can still be fading out in the same live region.
  await expect(button).toHaveCount(1);
  await button.click();
};

/** An item's text starts with its icon's name. */
const endings = (labels: string[]) => labels.map((l) => new RegExp(`${l}$`));

async function shoot(page: Page, name: string) {
  if (!process.env.E2E_SHOTS) return;
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.waitForTimeout(400);
    await page.screenshot({
      path: `${shotsDir("activity-actions")}/${name}-${colorScheme}.png`,
    });
  }
  await page.emulateMedia({ colorScheme: "light", reducedMotion: null });
}

test("a row's right click has the operation's actions; its line changes and comes back", async ({
  page,
  account,
}) => {
  await page.goto("/activity");
  await row(page, RESTO).click({ button: "right" });
  await expect(menu(page).getByRole("menuitem")).toHaveText(
    endings([
      "Refaire aujourd’hui",
      "Rembourser",
      "Changer de ligne",
      "Séparer une partie",
      "Voir Sorties",
      "Voir Compte courant",
      "Supprimer",
    ]),
  );
  // Asking for the menu selects nothing.
  await expect(page).toHaveURL(/\/activity$/);
  await expectAccessible(page, "Activity, a row's menu");
  await shoot(page, "row-menu-large");
  await page.keyboard.press("Escape");
  await expect(row(page, RESTO)).toBeFocused();

  await row(page, RESTO).click({ button: "right" });
  await pick(page, "Changer de ligne");
  const sheet = page.getByRole("dialog", { name: "Changer de ligne" });
  await expect(sheet.getByRole("button", { name: "Sorties" })).toHaveCount(0);
  await expectAccessible(page, "Activity, change the line");
  await shoot(page, "change-line-large");
  await sheet.getByRole("button", { name: "Courses", exact: true }).click();
  await expect(sheet).toBeHidden();
  const line = async () =>
    (await relayState(account.pocketId)).get("transaction", RESTO)?.lineId;
  await expect.poll(line).toBe(X.lines.courses);
  await undo(page, "Dépense rangée dans Courses");
  await expect.poll(line).toBe(X.lines.sorties);
});

test("splits, repeats and deletes from the row, each undone", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await page.goto("/activity");
  const rows = page.getByRole("region", { name: "Liste" }).getByRole("option");
  await expect(rows).toHaveCount(17);
  await row(page, RESTO).click({ button: "right" });
  await shoot(page, "row-menu-phone");
  await pick(page, "Séparer une partie");
  const sheet = page.getByRole("dialog", { name: "Séparer une partie" });
  await sheet.getByRole("textbox", { name: /^Montant/ }).fill("10,25");
  await sheet.getByRole("button", { name: "Courses", exact: true }).click();
  await expect(rows).toHaveCount(18);
  await expect(row(page, RESTO)).toContainText("31,75");
  await undo(page, /dans Courses/);
  await expect(row(page, RESTO)).toContainText("42,00");

  await row(page, RESTO).click({ button: "right" });
  await pick(page, "Refaire aujourd’hui");
  await expect(rows).toHaveCount(18);
  await undo(page, /aujourd’hui/);
  await expect(rows).toHaveCount(17);

  await row(page, RESTO).click({ button: "right" });
  await pick(page, "Supprimer");
  await expect(row(page, RESTO)).toHaveCount(0);
  await undo(page, "Dépense supprimée");
  await expect(row(page, RESTO)).toBeVisible();
});

test("a part typed in the row's own split sheet is asked about before it is lost", async ({
  page,
}) => {
  // From another page of the app: the browser's Back has one to go to.
  await page.goto("/accounts");
  await page
    .getByRole("navigation")
    .getByRole("link", { name: "Activité", exact: true })
    .click();
  await expect(page).toHaveURL(/\/activity$/);
  await row(page, RESTO).click({ button: "right" });
  await pick(page, "Séparer une partie");
  const sheet = page.getByRole("dialog", { name: "Séparer une partie" });
  const amount = sheet.getByRole("textbox", { name: /^Montant/ });
  const ask = page.getByRole("alertdialog", {
    name: /^Abandonner les modifications/,
  });
  await amount.fill("12");
  for (const leave of [
    () => page.keyboard.press("Escape"),
    () => browserBack(page),
  ]) {
    await leave();
    await ask.getByRole("button", { name: "Continuer" }).click();
    await expect(ask).toBeHidden();
    await expect(amount).toHaveValue(/^12/);
  }
  await sheet.getByRole("button", { name: "Fermer" }).click();
  await ask.getByRole("button", { name: "Abandonner" }).click();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/\/activity$/);

  // Nothing typed: it closes at once.
  await row(page, RESTO).click({ button: "right" });
  await pick(page, "Séparer une partie");
  await expect(sheet).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(ask).toHaveCount(0);
});

test("an open form asks before its own row's menu writes, and shows what was written", async ({
  page,
}) => {
  await page.goto("/activity");
  await row(page, RESTO).click();
  const form = page.getByRole("article");
  await form.getByRole("textbox", { name: /^Montant/ }).fill("14,50");
  // Another row's menu leaves the changes alone.
  await row(page, X.transactions.pharmacie).click({ button: "right" });
  await pick(page, "Refaire aujourd’hui");
  await expect(form.getByRole("textbox", { name: /^Montant/ })).toHaveValue(
    "14,50",
  );
  await row(page, RESTO).click({ button: "right" });
  await pick(page, "Changer de ligne");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Abandonner" })
    .click();
  await page
    .getByRole("dialog", { name: "Changer de ligne" })
    .getByRole("button", { name: "Courses", exact: true })
    .click();
  await expect(form.getByRole("combobox", { name: "Ligne" })).toHaveValue(
    X.lines.courses,
  );
  await expect(form).not.toContainText("Cette opération a changé");
});

test("the menu leads to the line's operations, the account and the refund", async ({
  page,
}) => {
  await page.goto("/activity");
  await row(page, RESTO).click({ button: "right" });
  await pick(page, "Voir Sorties");
  await expect(page).toHaveURL(new RegExp(`focus=${X.lines.sorties}`));
  // On the line's own page, it leads there no more.
  await row(page, RESTO).click({ button: "right" });
  await expect(
    menu(page).getByRole("menuitem", { name: "Voir Sorties" }),
  ).toHaveCount(0);
  await pick(page, "Voir Compte courant");
  await expect(page).toHaveURL(
    new RegExp(`/accounts#account=${X.accounts.compteCourant}$`),
  );
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`focus=${X.lines.sorties}`));
  await row(page, RESTO).click({ button: "right" });
  await expect(
    menu(page).getByRole("menuitem", { name: "Rembourser" }),
  ).toHaveAttribute("href", `/add#refund=${RESTO}`);
});

test("keyboard and mouse: ⌫ deletes, ↓ leaves the search for its first row, Ctrl or the middle button opens a tab", async ({
  page,
  context,
}) => {
  await page.goto("/activity");
  await row(page, RESTO).focus();
  await page.keyboard.press("Backspace");
  await expect(row(page, RESTO)).toHaveCount(0);
  await undo(page, "Dépense supprimée");
  await expect(row(page, RESTO)).toBeVisible();

  for (const open of [
    () => row(page, RESTO).click({ modifiers: ["ControlOrMeta"] }),
    () => row(page, RESTO).click({ button: "middle" }),
  ]) {
    const [tab] = await Promise.all([context.waitForEvent("page"), open()]);
    await expect(tab).toHaveURL(new RegExp(`tx=${RESTO}`));
    await tab.close();
    await expect(page).toHaveURL(/\/activity$/);
  }

  const search = page.getByRole("searchbox");
  await search.fill("léa");
  await expectSearched(page, "léa");
  await search.press("ArrowDown");
  await expect(page.getByRole("option").first()).toBeFocused();
});

test("another month keeps the line it is filtered by; one without it shows whole", async ({
  page,
  account,
}) => {
  await runOnRelay(
    account.pocketId,
    {
      type: "transaction.upsert",
      id: TWIN as never,
      body: {
        type: "expense",
        amount: 1500,
        date: "2026-11-12" as never,
        accountId: X.accounts.compteCourant,
        lineId: X.lines.sorties,
      },
    } as never,
    "2026-12-10" as never,
  );
  await page.goto(`/activity#focus=${X.lines.sorties}`);
  const before = page
    .getByRole("link", { name: "Mois précédent" })
    .filter({ visible: true });
  await before.click();
  await expect(page).toHaveURL(
    new RegExp(`month=2026-11#focus=${X.lines.sorties}`),
  );
  await expect(row(page, TWIN)).toBeVisible();
  await before.click();
  await expect(page).toHaveURL(/\/activity\?month=2026-10$/);
});

test("the line's ⋮ adds on it, edits it, changes this month and takes from another line", async ({
  page,
  account,
}) => {
  await page.goto(`/activity#focus=${X.lines.sorties}`);
  const more = page.getByRole("button", { name: "Plus d’actions" });
  await more.click();
  await expect(menu(page).getByRole("menuitem")).toHaveText(
    endings([
      "Ajouter une dépense",
      "Modifier la ligne",
      "Changer pour ce mois seulement",
      "Prendre sur une autre ligne",
    ]),
  );
  await expect(
    menu(page).getByRole("menuitem", { name: "Ajouter une dépense" }),
  ).toHaveAttribute("href", `/add#type=expense&line=${X.lines.sorties}`);
  await shoot(page, "line-menu-large");
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 360, height: 780 });
  await shoot(page, "line-phone");
  await page.setViewportSize(LARGE);
  await more.click();
  await pick(page, "Changer pour ce mois seulement");
  const sheet = page.getByRole("dialog", {
    name: "Changer pour ce mois seulement",
  });
  await sheet.getByRole("textbox").fill("90");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();
  const own = async () =>
    (await relayState(account.pocketId))
      .all("lineOverride")
      .find((o) => o.lineId === X.lines.sorties && o.month === "2026-12")
      ?.amount;
  await expect.poll(own).toBe(9000);
  await undo(page, "Modification enregistrée");
  await expect.poll(own).not.toBe(9000);

  await more.click();
  await pick(page, "Prendre sur une autre ligne");
  await expect(
    page.getByRole("dialog", { name: /^Rattraper 20\s€$/ }),
  ).toBeVisible();
  await page.keyboard.press("Escape");

  await more.click();
  await pick(page, "Modifier la ligne");
  await expect(page).toHaveURL(new RegExp(`/plan.*line=${X.lines.sorties}`));
});

test("a tag is renamed and deleted from the search, each undone", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await page.goto("/activity");
  await page.getByRole("button", { name: "Rechercher une opération" }).click();
  await page
    .getByRole("button", { name: "Anniversaire Léa", exact: true })
    .click({ button: "right" });
  await expect(menu(page).getByRole("menuitem")).toHaveText(
    endings(["Renommer l’étiquette", "Supprimer l’étiquette"]),
  );
  await pick(page, "Renommer l’étiquette");
  const dialog = page.getByRole("dialog", { name: "Renommer l’étiquette" });
  const name = dialog.getByRole("textbox", { name: "Nom" });
  await name.fill("");
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialog).toContainText("Donne un nom à cette étiquette");
  await name.fill("Léa B");
  await shoot(page, "rename-tag-phone");
  await page.keyboard.press("Escape");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Continuer l’édition" })
    .click();
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  const tag = page.getByRole("button", { name: "Léa B", exact: true });
  await expect(tag).toBeVisible();

  // The same, seen: a search that names the tag has its ⋮.
  await tag.click();
  await expectSearched(page, "Léa B");
  const more = page
    .getByRole("button", { name: "Plus d’actions" })
    .filter({ visible: true });
  await more.click();
  await shoot(page, "tag-menu-phone");
  await pick(page, "Supprimer l’étiquette");
  await expect(page.getByRole("searchbox")).toHaveValue("");
  await expect(tag).toHaveCount(0);
  await undo(page, "Étiquette supprimée");
  await expect(tag).toBeVisible();
});

/** The search on a tag, an operation open beside it with 14,50 typed, unsaved. */
async function typeBesideTag(page: Page) {
  await page.goto("/activity?q=Anniversaire%20L%C3%A9a");
  const search = page.getByRole("searchbox").filter({ visible: true });
  const rows = page.getByRole("region", { name: "Liste" }).getByRole("option");
  await rows.first().click();
  const form = page.getByRole("article");
  const amount = form.getByRole("textbox", { name: /^Montant/ });
  await amount.fill("14,50");
  // The search's own ⋮ comes before the form's.
  const more = page
    .getByRole("button", { name: "Plus d’actions" })
    .filter({ visible: true })
    .first();
  return { search, rows, form, amount, more };
}

test("a tag's rename beside an open form keeps the typing; Annuler brings the name back to the search", async ({
  page,
}) => {
  const { search, rows, form, amount, more } = await typeBesideTag(page);
  await more.click();
  await pick(page, "Renommer l’étiquette");
  const dialog = page.getByRole("dialog", { name: "Renommer l’étiquette" });
  await dialog.getByRole("textbox", { name: "Nom" }).fill("Travaux");
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(search).toHaveValue("Travaux");
  await expectSearched(page, "Travaux");
  await expect(page).toHaveURL(/#tx=/);
  await expect(rows.first()).toBeVisible();
  await expect(amount).toHaveValue("14,50");
  await undo(page, "Étiquette renommée");
  await expect(search).toHaveValue("Anniversaire Léa");
  await expectSearched(page, "Anniversaire Léa");
  await expect(rows.first()).toBeVisible();
  await expect(amount).toHaveValue("14,50");
  // The person's own rename isn't a change to look at again: it still saves.
  await expect(form).not.toContainText("Cette opération a changé");
  await form.getByRole("button", { name: "Enregistrer" }).click();
  await expect(rows.first()).toContainText("14,50");
});

test("a tag's delete beside an open form asks before it drops the typing", async ({
  page,
  account,
}) => {
  const { search, form, amount, more } = await typeBesideTag(page);
  const names = async () =>
    (await relayState(account.pocketId)).all("tag").map((t) => t.name);
  const leave = page.getByRole("alertdialog", {
    name: /Abandonner les modifications/,
  });
  await more.click();
  await pick(page, "Supprimer l’étiquette");
  await expect(leave).toBeVisible();
  await expectAccessible(page, "Activity, leaving a form for a tag's delete");
  await shoot(page, "tag-delete-asks-large");
  await leave.getByRole("button", { name: "Continuer l’édition" }).click();
  await expect(amount).toHaveValue("14,50");
  await expect(search).toHaveValue("Anniversaire Léa");
  expect(await names()).toContain("Anniversaire Léa");

  await more.click();
  await pick(page, "Supprimer l’étiquette");
  await leave.getByRole("button", { name: "Abandonner" }).click();
  await expect(search).toHaveValue("");
  await expect(form).toHaveCount(0);
  await expect.poll(names).not.toContain("Anniversaire Léa");
});

test("Annuler after a rename: the search names the tag again", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await page.goto("/activity?q=Anniversaire%20L%C3%A9a");
  const rows = page.getByRole("region", { name: "Liste" }).getByRole("option");
  await expect(rows.first()).toBeVisible();
  const count = await rows.count();
  await page
    .getByRole("button", { name: "Plus d’actions" })
    .filter({ visible: true })
    .click();
  await pick(page, "Renommer l’étiquette");
  const dialog = page.getByRole("dialog", { name: "Renommer l’étiquette" });
  await dialog.getByRole("textbox", { name: "Nom" }).fill("Travaux");
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  const search = page.getByRole("searchbox").filter({ visible: true });
  await expect(search).toHaveValue("Travaux");
  await undo(page, "Étiquette renommée");
  await expect(search).toHaveValue("Anniversaire Léa");
  await expectSearched(page, "Anniversaire Léa");
  await expect(rows).toHaveCount(count);
});

test("Noté deux fois: an entry opens its operation", async ({
  page,
  account,
}) => {
  await runOnRelay(
    account.pocketId,
    {
      type: "transaction.upsert",
      id: TWIN as never,
      body: {
        type: "expense",
        amount: 4200,
        date: "2026-12-10" as never,
        accountId: X.accounts.compteCourant,
        lineId: X.lines.sorties,
        description: "Repas du soir",
      },
    } as never,
    "2026-12-10" as never,
  );
  await page.goto("/activity");
  await row(page, RESTO).click({ button: "right" });
  await pick(page, "Refaire aujourd’hui");
  await page.getByRole("button", { name: "Voir", exact: true }).click();
  await page
    .getByRole("dialog", { name: /Noté deux fois/ })
    .getByRole("button", { name: /Repas du soir/ })
    .click();
  await expect(page).toHaveURL(new RegExp(`tx=${TWIN}`));
});

test("a day finds its operations, and two years have a total each", async ({
  page,
  account,
}) => {
  await runOnRelay(
    account.pocketId,
    {
      type: "transaction.upsert",
      id: TWIN as never,
      body: {
        type: "expense",
        amount: 1500,
        date: "2025-12-08" as never,
        accountId: X.accounts.compteCourant,
        lineId: X.lines.sorties,
      },
    } as never,
    "2026-12-10" as never,
  );
  await page.goto("/activity?q=8%20d%C3%A9cembre");
  const list = page.getByRole("region", { name: "Liste" });
  await expect(list.getByRole("option").first()).toBeVisible();
  for (const label of await list.getByRole("heading", { level: 3 }).all())
    await expect(label).toContainText(/8 décembre|mardi 8|lundi 8/i);
  await page.goto("/activity?q=sorties");
  await expect(list.getByRole("heading", { name: /^2026/ })).toBeVisible();
  await expect(list.getByRole("heading", { name: /^2025/ })).toContainText(
    /15,00\s€/,
  );
  await shoot(page, "years-large");
});

test("an empty past month adds on its last day", async ({ page }) => {
  await page.goto("/activity?month=2026-10");
  const add = page
    .getByRole("region", { name: "Liste" })
    .getByRole("link", { name: "Ajouter une dépense" });
  await expect(add).toHaveAttribute("href", "/add#date=2026-11-04");
});
