// Paying from a pot on the example world (Phase 4, Tasks W1 and W2), the
// clock pinned to Thursday 10 December 2026 (the seeded project): Add's
// _Payé avec la poche…_ with its shortfall, a pot-paid bill on
// Home and its _Valider_, the pending transfers' banner, axe on each state
// and the screenshots.
import type { Locator, Page } from "@playwright/test";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { forecastCents } from "./figures";
import {
  expect,
  expectAccessible,
  homeForecast,
  shotsDir,
  skipShots,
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

function row(page: Page, section: string, name: string): Locator {
  return page
    .getByRole("region", { name: section })
    .getByRole("listitem")
    .filter({ hasText: name });
}

function snackbar(page: Page): Locator {
  return page.getByRole("status").filter({ hasText: /\S/ }).last();
}

// One transfer: named as its row is (_Virement à faire, 180 euros prévus,
// …_); several: _2 virements à faire, … prévus_ (owner round 2, item 9).
const banner = (page: Page) =>
  page.getByRole("region", {
    name: /à reprendre de la poche|virements? à faire/i,
  });

async function expandTransfers(banner: Locator) {
  const toggle = banner.getByRole("button", { expanded: false });
  await expect(toggle).toBeVisible();
  await toggle.click();
  await expect(banner.getByRole("button", { expanded: true })).toBeVisible();
}

test("one transfer is settled on the banner: Ignorer and C’est fait, each undone (round 2, item 9)", async ({
  page,
}) => {
  await page.goto("/");
  const one = banner(page);
  await expect(one).toContainText("180 € à reprendre de la poche Voyage");
  await expect(
    one.getByRole("button", { name: /Ignorer|C’est fait|Fermer/ }),
  ).toHaveCount(0);
  await expandTransfers(one);
  await expect(one).toContainText(
    "Pour Billets de train, payé avec la poche · depuis le 1er déc.",
  );
  await expect(
    page.getByRole("region", {
      name: /^Virement à faire, 180 euros prévus, de la poche Voyage vers le compte courant, pour Billets de train, depuis le 1er décembre\.$/,
    }),
  ).toBeVisible();
  // Settled without leaving Home: no Voir.
  await expect(one.getByRole("link", { name: /Voir/ })).toHaveCount(0);
  await expectAccessible(page, "Home, one pending transfer");
  await shoot(page, "home-banner");

  // Ignorer is the delete; Annuler the restore.
  await one.getByRole("button", { name: "Ignorer" }).click();
  await expect(snackbar(page)).toContainText(
    "Virement ignoré. Billets de train compte dans novembre.",
  );
  await expect(banner(page)).toHaveCount(0);
  await expectAccessible(page, "Home, transfer ignored");
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(banner(page)).toContainText(
    "180 € à reprendre de la poche Voyage",
  );
  await page.reload();
  await expect(banner(page)).toContainText(
    "180 € à reprendre de la poche Voyage",
  );

  // C’est fait records it today; Annuler deletes that transfer.
  await expandTransfers(banner(page));
  await banner(page).getByRole("button", { name: "C’est fait" }).click();
  await expect(snackbar(page)).toContainText("Virement noté");
  await expect(banner(page)).toHaveCount(0);
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(banner(page)).toContainText(
    "180 € à reprendre de la poche Voyage",
  );
});

test("✕ closes the banner until the pending transfers change", async ({
  page,
}) => {
  await page.goto("/");
  await expect(banner(page)).toBeVisible();
  await expandTransfers(banner(page));
  await banner(page).getByRole("button", { name: "Fermer" }).click();
  await expect(banner(page)).toHaveCount(0);
  await page.reload();
  await expect(homeForecast(page)).toBeVisible();
  await expect(banner(page)).toHaveCount(0);
});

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
  await expect(row(page, "Dépenses au fil du mois", "Hors plan")).toContainText(
    "75,82 €",
  );

  await page.goto("/activity");
  // Today: Croquettes 12,90 + Prêt auto 216 + the 33,32 the pot didn't cover.
  await expect(
    page.getByText("Aujourd’hui, 262 euros 22 dépensés.", { exact: true }),
  ).toBeAttached();
});

test("two transfers: counted with their total in pencil, Voir opens Comptes' Virements à faire", async ({
  page,
}) => {
  // The 180 € to Voyage, and the 116,68 € Provision covered above.
  await page.goto("/");
  const several = page.getByRole("region", {
    name: "2 virements à faire, 296 euros 68 prévus",
  });
  await expect(several).toContainText("2 virements à faire · 296,68 €");
  await expect(several.getByRole("link", { name: /Voir/ })).toHaveCount(0);
  await expandTransfers(several);
  await expect(several.getByRole("button", { name: "Ignorer" })).toHaveCount(0);
  await expectAccessible(page, "Home, two pending transfers");
  await shoot(page, "home-banner-several");
  // At 390px, Voir beside the close button (audit M4).
  await page.setViewportSize({ width: 390, height: 844 });
  const [see, close] = await Promise.all([
    several.getByRole("link", { name: /Voir/ }).boundingBox(),
    several.getByRole("button", { name: "Fermer" }).boundingBox(),
  ]);
  if (!see || !close) throw new Error("the banner's controls aren't drawn");
  expect(see.x + see.width).toBeLessThanOrEqual(close.x + 1);
  expect(
    Math.abs(see.y + see.height / 2 - (close.y + close.height / 2)),
  ).toBeLessThanOrEqual(1);
  await page.setViewportSize({ width: 1280, height: 900 });
  await several.getByRole("link", { name: /Voir/ }).click();
  await expect(page).toHaveURL(/\/accounts#virements$/);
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
    await relayRun(page, {
      type: "line.patch",
      id: line,
      body: { paidFromPotId: null },
    });
  }
});
