// Instalments and set-asides in Plan (plan.md § Instalment purchase,
// § Set-aside (provision); Phase 4 Task W3), on the example world with the
// clock pinned to 10 December 2026 (the seeded project): the
// _Ajouter_ menu's two editors, their previews, what they make, axe on each
// and the screenshots.
import type { Locator, Page } from "@playwright/test";
import {
  expect,
  expectAccessible,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";

test.describe.configure({ mode: "serial" });

async function settle(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

/** The dialog as it stands at 375 and 1280, light and dark. */
async function shoot(page: Page, name: string) {
  const dir = shotsDir("p4-web-plan-instalments");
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

async function openFromMenu(page: Page, item: string): Promise<Locator> {
  await page.goto("/plan");
  await page
    .getByRole("button", { name: "Ajouter une ligne au plan", exact: true })
    .click();
  await page.getByRole("menuitem", { name: item }).click();
  const dialog = page.locator("[data-plan-detail]");
  await expect(dialog).toBeVisible();
  return dialog;
}

/**
 * P19: an amount field's `€` sits on the amount's baseline. Same type
 * style on both, so the suffix's box is centred where the input's text
 * line is (its content box, inside the padding), to the pixel.
 */
async function expectSuffixOnBaseline(input: Locator) {
  const { text, suffix, fonts } = await input.evaluate((el) => {
    const euro = el.nextElementSibling as HTMLElement;
    const box = el.getBoundingClientRect();
    const css = getComputedStyle(el);
    const top =
      box.top + parseFloat(css.borderTopWidth) + parseFloat(css.paddingTop);
    const bottom =
      box.bottom -
      parseFloat(css.borderBottomWidth) -
      parseFloat(css.paddingBottom);
    const e = euro.getBoundingClientRect();
    const euroCss = getComputedStyle(euro);
    return {
      text: (top + bottom) / 2,
      suffix: (e.top + e.bottom) / 2,
      fonts: [
        [css.fontSize, css.lineHeight],
        [euroCss.fontSize, euroCss.lineHeight],
        euro.textContent,
      ],
    };
  });
  expect(fonts[2]).toBe("€");
  expect(fonts[1]).toEqual(fonts[0]);
  expect(Math.abs(suffix - text)).toBeLessThanOrEqual(1);
}

/** A Plan row, by its line's name. */
function planRow(page: Page, name: string): Locator {
  return page.getByRole("option", { name: new RegExp(`^${name},`) });
}

test("the open month list scrolls across years and reopens at the choice", async ({
  page,
}) => {
  const dialog = await openFromMenu(page, "Achat en plusieurs fois");
  const field = dialog.getByRole("combobox", { name: "À partir de" });
  await expect(field).toHaveValue("2026-12");
  await field.click();
  const current = field.locator('option[value="2026-12"]');
  const later = field.locator('option[value="2027-12"]');
  await expect(current).toHaveText(/décembre 2026/i);
  await expect(current).toBeInViewport();
  await current.hover();
  await page.mouse.wheel(0, 480);
  await expect(later).toBeInViewport();
  await later.click();
  await expect(field).toHaveValue("2027-12");
  await field.click();
  await expect(later).toBeInViewport();
  await expect(field.locator("option:checked")).toHaveText(/décembre 2027/i);
  await page.keyboard.press("Escape");
});

test("Ordinateur, 899,99 € in 4 from janvier: avril plans 224,99 €", async ({
  page,
}) => {
  const dialog = await openFromMenu(page, "Achat en plusieurs fois");
  await dialog
    .getByRole("textbox", { name: "Nom", exact: true })
    .fill("Ordinateur");
  const total = dialog.getByRole("textbox", { name: /^Montant total/ });
  await total.fill("899,99");
  expect(
    await total.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(1);
  await dialog.getByRole("combobox", { name: "Payé en" }).selectOption("4");
  await dialog
    .getByRole("combobox", { name: "À partir de" })
    .selectOption("2027-01");
  await dialog.getByRole("combobox", { name: "Prélevé le" }).selectOption("8");
  await expect(
    dialog.getByRole("combobox", { name: "Groupe", exact: true }),
  ).toHaveValue(/.+/);
  const strip = dialog;
  await expect(strip).toContainText(
    "4 paiements : 3 de 225 € puis 224,99 €, de janvier à avril 2027",
  );
  await expect(
    strip.getByRole("button", { name: "Ajouter au plan" }),
  ).toBeVisible();
  await expectAccessible(page, "Plan, Achat en plusieurs fois");
  await shoot(page, "instalment");

  // _Chaque paiement_: one field per month, the total follows.
  await dialog.getByRole("button", { name: "Plus d’options" }).click();
  await dialog.getByRole("radio", { name: "Chaque paiement" }).click();
  await expect(
    dialog.getByRole("textbox", { name: /^Avril 2027/ }),
  ).toHaveValue("224,99");
  await expectAccessible(page, "Plan, Chaque paiement");
  await shoot(page, "instalment-each");
  await dialog.getByRole("radio", { name: "Nombre de mois" }).click();

  await dialog.getByRole("button", { name: "Ajouter au plan" }).click();
  await expect(dialog).toBeHidden();
  await page.goto("/plan?month=2027-04");
  const row = planRow(page, "Ordinateur");
  await expect(row).toContainText("4 sur 4");
  await expect(row).toContainText("224,99 €");
  await row.click();
  await expect(
    page.getByRole("group", { name: /^Ordinateur, 0 paiement sur 4/ }),
  ).toBeVisible();
  await expectAccessible(page, "Plan, avril with Ordinateur");
});

test("Assurance auto set aside from août: three objects, 29,17 € par mois", async ({
  page,
}) => {
  const dialog = await openFromMenu(page, "Provision");
  await dialog
    .getByRole("textbox", { name: "Nom", exact: true })
    .fill("Assurance auto");
  await dialog.getByRole("textbox", { name: /^Montant/ }).fill("350");

  await dialog
    .getByRole("combobox", { name: "À payer en" })
    .selectOption("2027-07");
  await dialog.getByRole("combobox", { name: "Prélevé le" }).selectOption("30");
  await dialog
    .getByRole("combobox", { name: "Groupe", exact: true })
    .selectOption({ label: "Transport" });
  await expect(dialog.getByRole("combobox", { name: "Poche" })).toHaveValue(
    /^new:/,
  );
  await dialog.getByRole("button", { name: "Plus d’options" }).click();
  await expect(dialog.getByRole("combobox", { name: "Fréquence" })).toHaveValue(
    "yearly",
  );
  await dialog
    .getByRole("combobox", { name: "depuis" })
    .selectOption("2026-08");
  const monthly = dialog.getByRole("textbox", { name: /^À mettre de côté/ });
  await expect(monthly).toHaveValue("29,17");
  await expectSuffixOnBaseline(monthly);
  await expect(dialog).toContainText("Mets de côté 29,17 € par mois");
  await expect(dialog).toContainText("Pocket crée :");
  await expect(dialog).toContainText(
    "la dépense Assurance auto, 350 € en juillet, payée par la poche ;",
  );
  await expect(dialog).toContainText(
    "la ligne d’épargne Provision assurance auto, 29,17 € par mois ;",
  );
  await expect(dialog).toContainText("la poche Provision assurance auto.");
  await expectAccessible(page, "Plan, Provision");
  await shoot(page, "set-aside");

  // From décembre, seven months to juillet: the catch-up is applied.
  await dialog
    .getByRole("combobox", { name: "depuis" })
    .selectOption("2027-01");
  await expect(dialog).toContainText(
    "Pour être prêt en juillet : 50 € par mois pendant 7 mois",
  );
  await expect(monthly).toHaveValue("50");
  await expectAccessible(page, "Plan, Provision catch-up");
  await shoot(page, "set-aside-catch-up");
  await dialog
    .getByRole("combobox", { name: "depuis" })
    .selectOption("2026-08");

  await dialog.getByRole("button", { name: "Ajouter au plan" }).click();
  await expect(dialog).toBeHidden();
  // The page closes and lists the savings contribution immediately.
  // The example's own provision, and this one.
  await expect(planRow(page, "Provision assurance auto")).toHaveCount(2);
});

test("a yearly bill's editor: Mettre de côté chaque mois", async ({ page }) => {
  await page.goto("/plan");
  // A yearly bill not paid from a pot yet: make one from the editor.
  await page
    .getByRole("button", { name: "Ajouter une ligne au plan", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Dépense à date fixe" }).click();
  const editor = page.getByRole("region", { name: "Détail" });

  await editor
    .getByRole("textbox", { name: "Nom", exact: true })
    .fill("Taxe foncière");
  await editor.getByRole("textbox", { name: /^Montant/ }).fill("600");
  await editor.getByRole("combobox", { name: "Quand" }).selectOption("yearly");
  await editor.getByRole("combobox", { name: "Mois" }).selectOption("10");
  await editor
    .getByRole("combobox", { name: /^Prélevé le/ })
    .selectOption("15");
  await editor.getByRole("button", { name: "Ajouter au plan" }).click();
  await expect(page.locator("[data-plan-detail]")).toHaveCount(0);
  await page.goto("/plan?month=2027-10");
  await planRow(page, "Taxe foncière").click();

  await editor
    .getByRole("button", { name: "Mettre de côté chaque mois" })
    .click();
  const dialog = page.locator("[data-plan-detail]");
  await expect(
    dialog.getByRole("textbox", { name: "Nom", exact: true }),
  ).toHaveValue("Taxe foncière");
  await expect(
    dialog.getByRole("combobox", { name: "À payer en" }),
  ).toHaveValue("2027-10");
  await dialog.getByRole("button", { name: "Plus d’options" }).click();
  await expect(
    dialog.getByRole("textbox", { name: /^À mettre de côté/ }),
  ).toHaveValue("54,55");
  await expectAccessible(page, "Plan, Mettre de côté chaque mois");
  await dialog.getByRole("button", { name: "Ajouter au plan" }).click();
  await expect(dialog).toBeHidden();
  // The bill now lives in the set-aside; the old line is archived: one
  // Taxe foncière in octobre, paid from its pot.
  await page.goto("/plan?month=2027-10");
  await expect(planRow(page, "Taxe foncière")).toHaveCount(1);
  await expect(planRow(page, "Taxe foncière")).toContainText("avec sa poche");
});
