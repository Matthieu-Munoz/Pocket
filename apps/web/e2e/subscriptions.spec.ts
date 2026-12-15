// Abonnements (subscriptions.md) on the example world, in the browser's
// store (local-first), today pinned to 10 December 2026: Téléphone, Netflix
// and Stockage en ligne, so the 12 months from décembre hold 12 + 12 + 1
// payments (phase 3, Task S1).
// Screenshots, with E2E_SHOTS set (fixtures.ts, shotsDir): compact and
// expanded, light and dark.
import type { Page } from "@playwright/test";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import {
  expect,
  expectAccessible,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";

// The example world, in the browser's store.
test.use({ seed: exampleWorld });

const NB = " ";

async function shoot(page: Page, name: string) {
  const dir = shotsDir("p3-subscriptions");
  if (!dir) return skipShots(page, { width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${scheme}.png`,
        fullPage: true,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test("the totals, the rows by monthly equivalent, the footer, axe", async ({
  app: page,
}) => {
  await page.goto("/subscriptions");
  await expect(
    page.getByRole("heading", { level: 1, name: "Abonnements" }),
  ).toBeVisible();

  const totals = page.getByRole("heading", { level: 2 });
  await expect(totals).toHaveAccessibleName(
    `Abonnements${NB}: 31 euros 98 prévus par mois, 383 euros 75 par an, 3 abonnements.`,
  );
  await expect(page.getByText(`31,98${NB}€ par mois`)).toBeVisible();
  await expect(page.getByText(`383,75${NB}€ par an`)).toBeVisible();
  await expect(page.getByText("3 abonnements", { exact: true })).toBeVisible();

  // Largest monthly equivalent first, every amount a month.
  const rows = page.getByRole("main").getByRole("listitem").getByRole("link");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toHaveAccessibleName(/^Téléphone, 15 euros 99/);
  await expect(rows.nth(1)).toHaveAccessibleName(/^Netflix, 13 euros 49/);
  await expect(rows.nth(2)).toHaveAccessibleName(
    "Stockage en ligne, 29 euros 99 prévus, tous les ans, en mars, prélevé le 20, automatique, soit 2 euros 50 par mois.",
  );
  await expect(rows.nth(2)).toContainText(`2,50${NB}€ par mois`);
  await expect(
    page.getByText(
      "Une dépense à date fixe devient un abonnement avec le réglage « Abonnement ».",
    ),
  ).toBeVisible();

  await page.setViewportSize({ width: 1440, height: 900 });
  await expectAccessible(page, "Abonnements, expanded");
  await page.setViewportSize({ width: 390, height: 844 });
  await expectAccessible(page, "Abonnements, compact");
  await shoot(page, "subscriptions");
});

test("a row shows its whole schedule when it fits, and drops segments only when it doesn't", async ({
  app: page,
}) => {
  // subscriptions.md § Web layout: at 1440 at most the mode drops
  // from Stockage en ligne's schedule; nothing is ever cut mid-segment.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/subscriptions");
  await page.evaluate(() => document.fonts.ready);
  // What is seen (the spoken sentence keeps the full schedule).
  const schedule = (name: string) =>
    page
      .getByRole("link", { name: new RegExp(`^${name},`) })
      .locator("[data-schedule]");
  await expect(schedule("Téléphone")).toHaveText(
    "Tous les mois, prélevé le 12, automatique",
  );
  await expect(schedule("Stockage en ligne")).toHaveText(
    /^29,99\s€ par an, en mars, prélevé le 20/,
  );

  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.querySelectorAll("main li a > span > span")].every(
            (el) => el.scrollWidth <= el.clientWidth,
          ),
        ),
      )
      .toBe(true);
  }
});

test("a row opens its line in Plan, whose editor links back", async ({
  app: page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/subscriptions");
  await page.getByRole("link", { name: /^Netflix,/ }).click();
  await expect(page).toHaveURL(/\/plan\?line=[0-9a-f-]+$/);
  const link = page.getByRole("link", { name: "Voir tous les abonnements" });
  await expect(link).toBeVisible();
  await link.click();
  await expect(page).toHaveURL(/\/subscriptions$/);
  await expect(page.getByText(`31,98${NB}€ par mois`)).toBeVisible();
});

test("the editor's link asks before dropping unsaved changes", async ({
  app: page,
}) => {
  // patterns § Leaving unsaved changes: the helper link leaves the form like
  // the close button does, so with changes it asks once.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/subscriptions");
  await page.getByRole("link", { name: /^Netflix,/ }).click();
  await expect(page).toHaveURL(/\/plan\?line=[0-9a-f-]+$/);
  const editor = page.getByRole("region", { name: "Détail" });
  const amount = editor.getByLabel("Montant", { exact: true });
  await amount.fill("14,99");
  const link = editor.getByRole("link", { name: "Voir tous les abonnements" });
  const discard = page.getByRole("alertdialog", {
    name: "Abandonner les modifications ?",
  });

  await link.click();
  await expect(discard).toBeVisible();
  await expect(page).toHaveURL(/\/plan\?line=/);
  await discard.getByRole("button", { name: "Continuer l’édition" }).click();
  await expect(discard).toBeHidden();
  await expect(amount).toHaveValue("14,99");

  await link.click();
  await discard.getByRole("button", { name: "Abandonner" }).click();
  await expect(page).toHaveURL(/\/subscriptions$/);
  // Nothing was saved: the totals are still the seed's.
  await expect(page.getByText(`31,98${NB}€ par mois`)).toBeVisible();

  // And nothing was kept: back on the line, the form shows the stored amount
  // (Next keeps the Plan route's state in a hidden Activity).
  await page.goBack();
  await expect(page).toHaveURL(/\/plan\?line=/);
  await expect(amount).not.toHaveValue("14,99");
  await expect(amount).toHaveValue("13,49");
});

test("with changes, a sidebar link and Back ask too, and Abandonner drops them", async ({
  app: page,
}) => {
  // patterns § Leaving unsaved changes: the editor registers the app-wide
  // guard, so every way out of the form asks, not only its own buttons.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/subscriptions");
  await page.getByRole("link", { name: /^Netflix,/ }).click();
  await expect(page).toHaveURL(/\/plan\?line=[0-9a-f-]+$/);
  const editor = page.getByRole("region", { name: "Détail" });
  const amount = editor.getByLabel("Montant", { exact: true });
  await amount.fill("14,99");
  const discard = page.getByRole("alertdialog", {
    name: "Abandonner les modifications ?",
  });
  const sidebar = page
    .getByRole("navigation")
    .getByRole("link", { name: "Activité", exact: true });

  await sidebar.click();
  await expect(discard).toBeVisible();
  await expect(page).toHaveURL(/\/plan\?line=/);
  await discard.getByRole("button", { name: "Continuer l’édition" }).click();
  await expect(discard).toBeHidden();
  await expect(amount).toHaveValue("14,99");

  await page.evaluate(() => history.back());
  await expect(discard).toBeVisible();
  await expect(page).toHaveURL(/\/plan\?line=/);
  await discard.getByRole("button", { name: "Continuer l’édition" }).click();
  await expect(discard).toBeHidden();
  await expect(amount).toHaveValue("14,99");

  // Back, then Abandonner: the step is taken, and the edits are gone.
  await page.evaluate(() => history.back());
  await discard.getByRole("button", { name: "Abandonner" }).click();
  await expect(page).toHaveURL(/\/subscriptions$/);
  await page.goForward();
  await expect(page).toHaveURL(/\/plan\?line=/);
  await expect(amount).toHaveValue("13,49");

  await amount.fill("14,99");
  await sidebar.click();
  await discard.getByRole("button", { name: "Abandonner" }).click();
  await expect(page).toHaveURL(/\/activity$/);
  // Nothing kept: back on the line, the stored amount.
  await page.goBack();
  await expect(page).toHaveURL(/\/plan\?line=/);
  await expect(amount).toHaveValue("13,49");
  // And nothing left registered: leaving again doesn't ask.
  await sidebar.click();
  await expect(page).toHaveURL(/\/activity$/);
  await expect(discard).toHaveCount(0);
});
