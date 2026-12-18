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
