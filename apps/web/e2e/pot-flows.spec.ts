// Paying from a pot on the example world (Phase 4, Tasks W1 and W2), the
// clock pinned to Thursday 10 December 2026 (the seeded project): Add's
// _Payé avec la poche…_ with its shortfall, a pot-paid bill on
// Home and its _Valider_, the pending transfers' slips, axe on each state
// and the screenshots.
import type { Locator, Page } from "@playwright/test";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { forecastCents } from "./figures";
import {
  expect,
  expectAccessible,
  frontSlip,
  homePocket,
  shotsDir,
  skipShots,
  slipInFront,
  test,
} from "./fixtures";
import { relayRun } from "./relay";

test.describe.configure({ mode: "serial" });
// One Pocket for the file: its tests chain (the two transfers count the one
// Provision covered in the test before).
test.use({ pocket: "world" });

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
  const dir = shotsDir("p4-web-pot-flows");
  if (!dir) return skipShots(page, { width: 1280, height: 900 });
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await settle(page);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${scheme}.png`,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1280, height: 900 });
}

function snackbar(page: Page): Locator {
  return page.getByRole("status").filter({ hasText: /\S/ }).last();
}

test("pay 150 € from Provision assurance auto: the shortfall counts in the month", async ({
  page,
}) => {
  await page.goto("/");
  const before = await forecastCents(page);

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
  // before and set money aside this month: measure the change in Home's figure.)
  await page.goto("/");
  await expect.poll(() => forecastCents(page)).toBe(before - 3332);
  await expect(
    page.getByRole("button", { name: /^Hors plan, 75 euros 82, / }),
  ).toBeVisible();

  await page.goto("/activity");
  // Today: Croquettes 12,90 + Prêt auto 216 + the 33,32 the pot didn't cover.
  await expect(
    page.getByText("Aujourd’hui, 262 euros 22 dépensés.", { exact: true }),
  ).toBeAttached();
});

test("two transfers wait behind the bill, each by its amount", async ({
  page,
}) => {
  // The 180 € to Voyage, and the 116,68 € Provision covered above.
  await page.goto("/");
  await expect(frontSlip(page)).toContainText("Électricité");
  await expect(homePocket(page)).toContainText("Reprendre 180 €");
  const slip = await slipInFront(page, "Reprendre 116,68 €");
  await expect(slip).toContainText("de la poche Provision assurance auto");
  await expectAccessible(page, "Home, two pending transfers");
  await shoot(page, "home-slips");
});

test("a pot-paid bill on Home, and its Valider", async ({ page }) => {
  const line = exampleIds.lines.electricite;
  try {
    await relayRun(page, {
      type: "line.patch",
      id: line,
      body: { paidFromPotId: exampleIds.pots.voyage },
    });
    await page.goto("/");
    await expect(frontSlip(page)).toContainText("Électricité");
    await page.getByRole("button", { name: "Valider Électricité" }).click();
    const dialog = page.getByRole("dialog", { name: "Montant de la facture" });
    await expect(dialog).toContainText("68 € à reprendre de la poche Voyage");
    await expectAccessible(page, "Home, Valider a pot-paid bill");
    await shoot(page, "validate-pot-paid");
    await dialog.getByRole("button", { name: "Valider" }).click();
    await expect(dialog).toBeHidden();
    await expect(snackbar(page)).toContainText("Électricité validée : 68,00 €");
    await expect(homePocket(page)).not.toContainText("Électricité");
    // Paid from Voyage: one more transfer to make.
    await expect(homePocket(page)).toContainText("Reprendre 68 €");
    await snackbar(page).getByRole("button", { name: "Annuler" }).click();
    await expect(homePocket(page)).toContainText("Électricité");
    await expect(homePocket(page)).not.toContainText("Reprendre 68 €");
  } finally {
    await relayRun(page, {
      type: "line.patch",
      id: line,
      body: { paidFromPotId: null },
    });
  }
});
