// A rollover line in an open month (plan.md § Data: _Cadeaux shows a rollover:
// 120 € a month plus 30 € carried from novembre, so 150 € for décembre_), on
// the example world with the clock pinned to 10 December 2026 (the seeded
// project): web Plan counts the carry in the row, its group and the summary,
// as Android Plan and Home do.
import type { Page } from "@playwright/test";
import {
  expect,
  expectAccessible,
  expectNoSidewaysScroll,
  pressTo,
  shotsDir,
  tabTo,
  test,
} from "./fixtures";

test("décembre: Cadeaux plans 150 €, novembre's 30 € included, and the figures count it", async ({
  page,
}) => {
  await page.goto("/plan?month=2026-12");
  await expect(rowOf(page, "Cadeaux")).toContainText("dont 30 € reportés");
  await expect(rowOf(page, "Cadeaux")).toContainText("150 €");
  await expect(
    page.getByRole("region", { name: "Dépenses au fil du mois" }),
  ).toContainText("510 €");
  await expect(page.locator(".plan-pocket")).toContainText(
    "Marge prévue552,35 €",
  );
  await page.addStyleTag({ content: "nextjs-portal {display:none!important}" });
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    const dir = shotsDir("web-plan");
    if (dir) {
      await page.evaluate(() => document.fonts.ready);
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await page.screenshot({
          path: `${dir}/seeded-${width}-${colorScheme}.png`,
          fullPage: true,
        });
      }
    }
    await expectNoSidewaysScroll(page, `Plan ${width}`);
  }
});

test("the margin follows an interrupted draft and returns on cancel", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/plan");
  await rowOf(page, "Carburant").click();
  const amount = page.getByLabel("Montant", { exact: true });
  const figure = page.locator(".plan-pocket .obj-total > [aria-hidden]");
  await amount.fill("70");
  await amount.fill("75");
  await expect(figure).toHaveText("557,35 €");
  await expect(amount).toBeFocused();
  await page
    .getByRole("region", { name: "Détail" })
    .getByRole("button", { name: "Annuler" })
    .click();
  await expect(figure).toHaveText("552,35 €");
  await expect(rowOf(page, "Carburant")).toContainText("80 €");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".pocket-dock")).toBeHidden();
  await page.getByRole("button", { name: "Retour au plan" }).click();
  await expect(page.locator(".pocket-dock")).toBeVisible();
  await page.getByRole("button", { name: /^Juillet 2027,/ }).click();
  await expect(page).toHaveURL(/month=2027-07/);
  await expect(rowOf(page, "Assurance auto")).toHaveAttribute(
    "data-outline",
    "true",
  );
  await expectAccessible(page, "Plan in July");
});

test("keyboard only: override a carried line and keep its existing carry", async ({
  page,
}) => {
  await page.goto("/plan?month=2026-12");
  await openLine(page, "Cadeaux");
  const editor = page.getByRole("region", { name: "Détail" });
  const amount = editor.getByLabel("Montant", { exact: true });
  await expect(amount).toBeFocused();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("200");
  await tabTo(page, editor.getByRole("radio", { name: "Dès décembre" }));
  await page.keyboard.press("ArrowRight");
  await expect(
    editor.getByRole("radio", { name: "Décembre seulement" }),
  ).toHaveAttribute("aria-checked", "true");
  await expect(page.locator(".plan-pocket")).toContainText("472,35 €");
  await tabTo(page, editor.getByRole("button", { name: "Enregistrer" }));
  await page.keyboard.press("Enter");
  await expect(rowOf(page, "Cadeaux")).toContainText("230 €");
  await expect(rowOf(page, "Cadeaux")).toBeFocused();
  await expect(editor).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Dépenses au fil du mois" }),
  ).toContainText("590 €");
});

/** A Plan row, by its line's name. */
const rowOf = (page: Page, name: string) =>
  page.getByRole("option", { name: new RegExp(`^${name},`) });

/** Keyboard only: into the list (roving focus), ↓ to the line, Enter: its editor. */
async function openLine(page: Page, name: string) {
  await tabTo(
    page,
    page.getByRole("option").and(page.locator('[tabindex="0"]')).first(),
  );
  await pressTo(page, rowOf(page, name));
  await page.keyboard.press("Enter");
}

// Keyboard only (WS-A7): the line editor saves, then its ⋮ moves the line
// up its group (Abonnements: Téléphone, Netflix, Stockage en ligne).
test("keyboard only: Netflix's editor saves a new amount, then Monter moves it above Téléphone", async ({
  page,
}) => {
  await page.goto("/plan?month=2026-12");
  // Whether Netflix's row stands above Téléphone's.
  const netflixFirst = async () => {
    const [netflix, telephone] = await Promise.all(
      ["Netflix", "Téléphone"].map((n) =>
        rowOf(page, n).evaluate((el) => el.getBoundingClientRect().top),
      ),
    );
    return (netflix ?? 0) < (telephone ?? 0);
  };
  expect(await netflixFirst()).toBe(false);

  await openLine(page, "Netflix");
  const editor = page.getByRole("region", { name: "Détail" });
  // An existing line opens on its amount (P11): typed over, then saved.
  const amount = editor.getByLabel("Montant", { exact: true });
  await expect(amount).toBeFocused();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("18");
  await tabTo(page, editor.getByRole("button", { name: "Enregistrer" }));
  await page.keyboard.press("Enter");
  await expect(rowOf(page, "Netflix")).toContainText("18 €");

  // The editor's ⋮: Monter, from the keyboard.
  await tabTo(page, editor.getByRole("button", { name: "Plus d’actions" }));
  await page.keyboard.press("Enter");
  await pressTo(page, page.getByRole("menuitem", { name: "Monter" }));
  await page.keyboard.press("Enter");
  await expect.poll(netflixFirst).toBe(true);
  await expect(rowOf(page, "Netflix")).toContainText("18 €");
});

test("a shortfall can be covered to the cent after reviewing a one-month reduction", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 840 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/plan");
  const detail = page.getByRole("region", { name: "Détail" });
  const save = detail.getByRole("button", { name: "Enregistrer", exact: true });
  const figure = page.locator(".plan-pocket .obj-total > [aria-hidden]");
  await rowOf(page, "Loyer").click();
  await detail.getByLabel("Montant", { exact: true }).fill("1340");
  await detail.getByRole("radio", { name: "Décembre seulement" }).click();
  await expect(save).toBeInViewport();
  await save.click();
  await expect(page.locator(".plan-pocket")).toContainText("Il manque");
  await expect(figure).toHaveText("7,65 €");
  await page.getByRole("button", { name: "Choisir", exact: true }).click();
  const chooser = page.getByRole("dialog", { name: /Trouver 7,65/ });
  await chooser.getByRole("button", { name: /Carburant/ }).click();
  await expect(detail.getByLabel("Montant", { exact: true })).toHaveValue(
    "72,35",
  );
  await expect(rowOf(page, "Carburant")).toContainText("80 €");
  await detail.getByRole("radio", { name: "Décembre seulement" }).click();
  await expect(figure).toHaveText("0,00 €");
  await save.click();
  await expect(rowOf(page, "Carburant")).toContainText("72,35 €");
  await page.reload();
  await expect(figure).toHaveText("0,00 €");
  await page.getByRole("link", { name: "Mois suivant" }).click();
  await expect(rowOf(page, "Carburant")).toContainText("80 €");
  await expect(rowOf(page, "Loyer")).toContainText("780 €");
});

// A line's own icon (D14.6): Plan's line editor offers _Icône_ behind
// _Plus d’options_, _Celle du groupe_ until one is chosen; the chosen icon
// shows on the line's bar in Plan and on Home, and _Celle du groupe_ gives
// the group's back.
async function shootIcon(page: Page, name: string) {
  const dir = shotsDir("x-web-misc");
  if (!dir) return;
  const size = page.viewportSize();
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${dir}/${name}-${width}-${scheme}.png` });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  if (size) await page.setViewportSize(size);
}

test("Carburant takes the train, shows it in Plan and on Home, then its group's again", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/plan");
  // The group's icon to start with.
  await expect(rowOf(page, "Carburant")).toContainText("directions_car");
  await rowOf(page, "Carburant").click();
  const editor = page.getByRole("region", { name: "Détail" });
  await editor.getByRole("button", { name: "Plus d’options" }).click();
  const field = editor.getByRole("button", { name: "Icône", exact: true });
  await expect(field).toHaveText("Celle du groupe");
  await field.click();
  const dialog = page.getByRole("dialog", { name: "Icône" });
  await expect(
    dialog.getByRole("radio", { name: "Celle du groupe, Voiture" }),
  ).toBeChecked();
  await shootIcon(page, "line-icon-picker");
  await dialog.locator("label[title=Train]").click();
  await expect(dialog).toBeHidden();
  await expect(field).toHaveText("Train");
  await expectAccessible(page, "Plan, line editor with its icon");
  await editor.getByRole("button", { name: "Enregistrer" }).click();
  await expect(rowOf(page, "Carburant")).toContainText("train");
  await expect(rowOf(page, "Carburant")).not.toContainText("directions_car");
  await page.goto("/");
  await expect(
    page.getByRole("region", { name: "Dépenses au fil du mois" }),
  ).toContainText("train");
  await shootIcon(page, "line-icon-home");

  // Celle du groupe: the group's icon again.
  await page.goto("/plan");
  await rowOf(page, "Carburant").click();
  await editor.getByRole("button", { name: "Plus d’options" }).click();
  await field.click();
  await dialog.locator('label[title="Celle du groupe, Voiture"]').click();
  await expect(field).toHaveText("Celle du groupe");
  await editor.getByRole("button", { name: "Enregistrer" }).click();
  await expect(rowOf(page, "Carburant")).toContainText("directions_car");
});

// ---- the actions round: menus, moves, pickers that create, archives ----

async function shoot(page: Page, name: string) {
  const dir = shotsDir("act-plan");
  if (!dir) return;
  await page.evaluate(() => document.fonts.ready);
  const size = page.viewportSize();
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${dir}/${name}-${width}-${scheme}.png` });
    }
  }
  await page.emulateMedia({ colorScheme: "light", reducedMotion: null });
  if (size) await page.setViewportSize(size);
}

const menuItems = (page: Page) =>
  page.locator('[role="menu"]:popover-open').getByRole("menuitem");
const pick = (page: Page, name: string) =>
  menuItems(page)
    .filter({ hasText: new RegExp(`${name}$`) })
    .click();

test("a line's menu moves money to it, and gives it back with Annuler", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/plan");
  const before = await rowOf(page, "Carburant").textContent();
  await rowOf(page, "Carburant").click({ button: "right" });
  await expect(menuItems(page).first()).toContainText("Voir les opérations");
  await shoot(page, "line-menu");
  await rowOf(page, "Carburant").click({ button: "right" });
  await pick(page, "Prendre sur une autre ligne");
  const sheet = page.getByRole("dialog", {
    name: "Prendre sur une autre ligne",
  });
  await sheet.getByLabel("Montant", { exact: true }).fill("10");
  await sheet.getByRole("radio").first().click();
  await expectAccessible(page, "Plan, moving money to a line");
  await shoot(page, "move-sheet");
  await sheet.locator('button[type="submit"]').click();
  await expect(sheet).toBeHidden();
  await expect(rowOf(page, "Carburant")).not.toHaveText(before ?? "");
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(rowOf(page, "Carburant")).toHaveText(before ?? "");
});

test("a write that touches the open line asks about its draft first", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/plan");
  const editor = page.getByRole("region", { name: "Détail" });
  const amount = editor.getByLabel("Montant", { exact: true });
  const ask = page.getByRole("alertdialog", {
    name: /Abandonner les modifications/,
  });
  const sheet = page.getByRole("dialog", {
    name: "Prendre sur une autre ligne",
  });
  await rowOf(page, "Cadeaux").click();
  await amount.fill("90");

  // Another line's menu: Cadeaux is among those that can give.
  await rowOf(page, "Carburant").click({ button: "right" });
  await pick(page, "Prendre sur une autre ligne");
  await ask.getByRole("button", { name: "Continuer l’édition" }).click();
  await expect(sheet).toBeHidden();
  await expect(amount).toHaveValue("90");
  await rowOf(page, "Carburant").click({ button: "right" });
  await pick(page, "Prendre sur une autre ligne");
  await ask.getByRole("button", { name: "Abandonner" }).click();
  await expect(amount).toHaveValue("120");
  await sheet.getByLabel("Montant", { exact: true }).fill("10");
  await sheet.getByRole("radio", { name: /^Cadeaux/ }).click();
  await sheet.locator('button[type="submit"]').click();
  await expect(sheet).toBeHidden();

  // The snackbar's Annuler writes on Cadeaux again.
  await amount.fill("95");
  await page
    .getByRole("status")
    .getByRole("button", { name: "Annuler", exact: true })
    .click();
  await ask.getByRole("button", { name: "Continuer l’édition" }).click();
  await expect(amount).toHaveValue("95");

  // A move in the list writes on both lines.
  await page.goto("/plan");
  await rowOf(page, "Netflix").click();
  await amount.fill("19");
  await editor.getByRole("button", { name: "Plus d’actions" }).click();
  await pick(page, "Monter");
  await ask.getByRole("button", { name: "Continuer l’édition" }).click();
  await expect(amount).toHaveValue("19");
});

test("a change to come opens its line on the month it changes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/plan");
  await page
    .getByRole("region", { name: "Détail" })
    .getByRole("button", { name: /Assurance auto/ })
    .click();
  await expect(page).toHaveURL(/month=2027-07/);
  await expect(page).toHaveURL(/line=/);
  await expect(
    page.getByRole("heading", { name: "Assurance auto" }),
  ).toBeVisible();
});

test("Pas ce mois-ci plans nothing for the line that month, and Annuler plans it again", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/plan?month=2027-01");
  const figure = page.locator(".plan-pocket .obj-total > [aria-hidden]");
  const before = await figure.textContent();
  await rowOf(page, "Loyer").click({ button: "right" });
  await pick(page, "Pas ce mois-ci");
  await expect(figure).not.toHaveText(before ?? "");
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(figure).toHaveText(before ?? "");
  await expect(rowOf(page, "Loyer")).toContainText("780 €");
});

test("a group made from the picker comes back chosen, the draft kept; then Dupliquer, Renommer and Suppr", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/plan");
  await page.getByRole("button", { name: "Ajouter une ligne au plan" }).click();
  await pick(page, "Dépense à date fixe");
  const pane = page.getByRole("region", { name: "Détail" });
  await pane.getByLabel("Montant", { exact: true }).fill("12");
  await pane.getByLabel("Nom", { exact: true }).fill("Box");
  await pane.getByLabel("Prélevé le").selectOption("5");
  const groups = pane.getByLabel("Groupe", { exact: true });
  await groups.selectOption({ label: "Nouveau groupe" });
  const editor = page.getByRole("dialog", { name: "Nouveau groupe" });
  await shoot(page, "new-group-over-the-draft");
  await editor.getByRole("button", { name: "Annuler" }).click();
  await expect(groups).not.toHaveValue("new-item");
  await groups.selectOption({ label: "Nouveau groupe" });
  await editor.getByLabel("Nom", { exact: true }).fill("Maison");
  await editor.getByRole("button", { name: "Enregistrer" }).click();
  await expect(editor).toBeHidden();
  await expect(groups.locator("option:checked")).toContainText("Maison");
  await expect(pane.getByLabel("Montant", { exact: true })).toHaveValue("12");
  await expect(pane.getByLabel("Nom", { exact: true })).toHaveValue("Box");
  await pane.getByRole("button", { name: "Ajouter au plan" }).click();
  await expect(rowOf(page, "Box")).toBeVisible();

  await rowOf(page, "Box").click({ button: "right" });
  await pick(page, "Dupliquer");
  await expect(page).toHaveURL(/from=/);
  await expect(pane.getByLabel("Montant", { exact: true })).toHaveValue("12");
  await expect(groups.locator("option:checked")).toContainText("Maison");
  await pane.getByLabel("Nom", { exact: true }).fill("Box bis");
  await pane.getByRole("button", { name: "Ajouter au plan" }).click();
  await expect(rowOf(page, "Box bis")).toBeVisible();

  await rowOf(page, "Box bis").click({ button: "right" });
  await pick(page, "Renommer");
  await expect(pane.getByLabel("Nom", { exact: true })).toBeFocused();
  await page.keyboard.type("Alarme");
  await page.keyboard.press("Enter");
  await expect(rowOf(page, "Alarme")).toBeVisible();

  await rowOf(page, "Alarme").focus();
  await page.keyboard.press("Delete");
  await expect(rowOf(page, "Alarme")).toBeHidden();
  await expect(
    page.getByRole("option").and(page.locator(":focus")),
  ).toHaveCount(1);
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(rowOf(page, "Alarme")).toBeVisible();
});

test("an archived line comes back from its page, or goes for good; a row of Groupes opens its editor", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // Past eight bills, a group of three or more folds: its own row has its menu.
  await page.goto("/plan?month=2027-03");
  const pane = page.getByRole("region", { name: "Détail" });
  for (const name of ["Téléphone", "Stockage en ligne"]) {
    await rowOf(page, name).click({ button: "right" });
    await pick(page, "Dupliquer");
    await pane.getByLabel("Nom", { exact: true }).fill(`Autre ${name}`);
    await pane.getByRole("button", { name: "Ajouter au plan" }).click();
    await expect(pane.getByLabel("Nom", { exact: true })).toBeHidden();
  }
  const folded = page
    .getByRole("region", { name: "Dépenses à date fixe" })
    .getByRole("button", { name: /Abonnements/ });
  await folded.click({ button: "right" });
  await expect(menuItems(page).nth(1)).toContainText("Ajouter une ligne");
  await page.keyboard.press("Escape");
  await page.goto("/plan");
  await rowOf(page, "Netflix").click({ button: "right" });
  await pick(page, "Archiver la ligne");
  // The month it was archived in still shows it, for what is due.
  await expect(page.getByText("Ligne archivée", { exact: true })).toBeVisible();
  await page.goto("/plan?archived=1");
  const restore = page.getByRole("button", { name: "Désarchiver Netflix" });
  await restore.click();
  await expect(restore).toBeHidden();
  await expect(page.getByText("Ligne désarchivée")).toBeVisible();
  // Annuler puts it back as it was, on the day it was archived.
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(restore).toBeVisible();
  await expectAccessible(page, "Lignes archivées");
  await shoot(page, "archived");
  // Nothing was logged on it: it goes at once, and Annuler brings it back.
  const remove = async (name: string) => {
    await page
      .getByRole("button", { name: `Plus d’actions pour ${name}` })
      .click();
    await pick(page, "Supprimer");
  };
  const undo = page.getByRole("button", { name: "Annuler", exact: true });
  await remove("Netflix");
  await expect(page.getByText("Ligne supprimée")).toBeVisible();
  await expect(restore).toBeHidden();
  await undo.click();
  await expect(restore).toBeVisible();

  // A line with operations asks, with no undo after it.
  await page.goto("/plan");
  await rowOf(page, "Courses").click({ button: "right" });
  await pick(page, "Archiver la ligne");
  await expect(page.getByText("Ligne archivée", { exact: true })).toBeVisible();
  await page.goto("/plan?archived=1");
  await remove("Courses");
  const ask = page.getByRole("alertdialog", { name: /Supprimer «.Courses.»/ });
  await expect(ask.getByRole("button", { name: "Archiver" })).toBeHidden();
  await expectAccessible(page, "Supprimer une ligne archivée");
  await shoot(page, "archived-delete");
  const courses = page.getByRole("button", { name: "Désarchiver Courses" });
  await ask.getByRole("button", { name: "Annuler" }).click();
  await expect(courses).toBeVisible();
  await remove("Courses");
  await ask.getByRole("button", { name: "Supprimer" }).click();
  await expect(courses).toBeHidden();
  await expect(undo).toBeHidden();

  await page.goto("/plan?panel=groups");
  await pane.getByRole("button", { name: "Abonnements", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "Modifier le groupe" }),
  ).toBeVisible();
});
