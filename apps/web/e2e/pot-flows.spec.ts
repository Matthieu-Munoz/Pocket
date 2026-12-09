// Paying from a pot on the example world (Phase 4, Tasks W1 and W2), the
// clock pinned to Thursday 10 December 2026 by scripts/e2e.ts's second
// pass: Add's _Payé avec la poche…_ with its shortfall, a pot-paid bill on
// Home and its _Valider_, the pending transfers' banner, axe on each state
// and the screenshots.
import { mkdirSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { createDb, sql } from "@pocket/db";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { expect, expectAccessible, test } from "./fixtures";

const SHOTS = "/private/tmp/pocket-shots/p4-web-pot-flows";

test.describe.configure({ mode: "serial" });

async function settle(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

/** The screen as it stands at 375 and 1280, light and dark. */
async function shoot(page: Page, name: string) {
  mkdirSync(SHOTS, { recursive: true });
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await settle(page);
      await page.screenshot({
        path: `${SHOTS}/${name}-${width}-${scheme}.png`,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1280, height: 900 });
}

function hero(page: Page): Locator {
  return page
    .getByRole("heading", { name: "Reste à dépenser", exact: true })
    .locator("xpath=..");
}

/** The hero's figure in cents (_785,65 €_). */
async function heroCents(page: Page): Promise<number> {
  const label = await hero(page)
    .getByText(/^Reste à dépenser\s?: /)
    .textContent();
  const match = label?.match(/: (\d+) euros?(?: (\d+))?/);
  if (!match) throw new Error(`No hero figure in ${label}`);
  return Number(match[1]) * 100 + Number(match[2] ?? 0);
}

function row(page: Page, section: string, name: string): Locator {
  return page
    .getByRole("region", { name: section })
    .getByRole("listitem")
    .filter({ hasText: name });
}

function snackbar(page: Page): Locator {
  return page.getByRole("status").filter({ hasText: /\S/ }).last();
}

const banner = (page: Page) =>
  page.getByRole("region", {
    name: /à reprendre de la poche|virements? à faire/,
  });

test("the pending transfers' banner: Voir opens Comptes' Virements à faire", async ({
  page,
}) => {
  await page.goto("/");
  await expect(banner(page)).toContainText(
    "180 € à reprendre de la poche Voyage",
  );
  await expectAccessible(page, "Home, pending banner");
  await shoot(page, "home-banner");
  await banner(page).getByRole("link", { name: /Voir/ }).click();
  await expect(page).toHaveURL(/\/accounts#virements$/);
});

test("✕ closes the banner until the pending transfers change", async ({
  page,
}) => {
  await page.goto("/");
  await expect(banner(page)).toBeVisible();
  await banner(page).getByRole("button", { name: "Fermer" }).click();
  await expect(banner(page)).toHaveCount(0);
  await page.reload();
  await expect(hero(page)).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
});

test("pay 150 € from Provision assurance auto: the shortfall counts in the month", async ({
  page,
}) => {
  await page.goto("/");
  const before = await heroCents(page);

  await page.goto(`/add?pot=${exampleIds.pots.provision}`);
  const amount = page.getByRole("textbox", { name: /^Montant/ });
  await expect(amount).toBeFocused();
  await expect(
    page.getByText("Payé avec la poche Provision assurance auto"),
  ).toBeVisible();
  await amount.fill("100");
  await expect(
    page.getByText("100 € à reprendre de la poche Provision assurance auto"),
  ).toBeVisible();
  await amount.fill("150");
  // Information, not an error (patterns § Paid from a pot).
  await expect(
    page.getByText(
      "La poche Provision assurance auto contient 116,68 €. Les 33,32 € restants comptent dans ce mois.",
    ),
  ).toBeVisible();
  await expectAccessible(page, "Add, shortfall");
  await shoot(page, "add-shortfall");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page).not.toHaveURL(/\/add/);

  // Only what the pot didn't cover counts: 33,32 €. (Plan's specs ran
  // before and set money aside this month: the hero moves from where it is.)
  await page.goto("/");
  await expect.poll(() => heroCents(page)).toBe(before - 3332);
  await expect(row(page, "Hors plan", "Hors plan")).toContainText("75,82 €");

  await page.goto("/activity");
  // Today: Croquettes 12,90 + Prêt auto 216 + the 33,32 the pot didn't cover.
  await expect(
    page.getByText("Aujourd’hui, 262 euros 22 dépensés.", { exact: true }),
  ).toBeAttached();
});

test("a pot-paid bill on Home, and its Valider", async ({ page }) => {
  const db = createDb(String(process.env.DATABASE_URL));
  const line = exampleIds.lines.electricite;
  try {
    await db.execute(
      sql`update lines set paid_from_pot_id = ${exampleIds.pots.voyage} where id = ${line}`,
    );
    await page.goto("/");
    const electricite = row(page, "À venir ce mois-ci", "Électricité");
    await expect(electricite).toContainText("Payé avec la poche Voyage");
    await expectAccessible(page, "Home, pot-paid bill");

    await electricite.getByRole("button", { name: /^Valider/ }).click();
    const dialog = page.getByRole("dialog", { name: /Valider/ });
    await expect(dialog).toContainText("Payé avec la poche Voyage");
    await expect(dialog).toContainText("68 € à reprendre de la poche Voyage");
    await expectAccessible(page, "Home, Valider a pot-paid bill");
    await shoot(page, "validate-pot-paid");
    await dialog.getByRole("button", { name: "Valider" }).click();
    await expect(dialog).toBeHidden();
    await expect(snackbar(page)).toContainText("Électricité validée : 68,00 €");
    await expect(electricite).toHaveCount(0);
    // The server paid it from Voyage: one more transfer to make.
    await expect(banner(page)).toBeVisible();
    await snackbar(page).getByRole("button", { name: "Annuler" }).click();
    await expect(electricite).toBeVisible();
  } finally {
    await db.execute(
      sql`update lines set paid_from_pot_id = null where id = ${line}`,
    );
    await db.$client.end();
  }
});
