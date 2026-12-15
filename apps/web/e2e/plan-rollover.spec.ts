// A rollover line in an open month (plan.md § Data: _Cadeaux shows a rollover:
// 120 € a month plus 30 € carried from novembre, so 150 € for décembre_), on
// the example world with the clock pinned to 10 December 2026 (the seeded
// project): web Plan counts the carry in the row, its group and the summary,
// as Android Plan and Home do.
import { expect, tabTo, test } from "./fixtures";

test("décembre: Cadeaux plans 150 €, novembre's 30 € included, and the figures count it", async ({
  page,
}) => {
  await page.goto("/plan?month=2026-12");
  await expect(
    page.getByText(
      "Cadeaux, 150 euros prévus en décembre, dont 30 reportés de novembre.",
      { exact: true },
    ),
  ).toBeAttached();
  // Cadeaux is a one-line group (P4): its row stands for the group, and its
  // band counts the carry (P2): 510 € with the 30 €.
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "Dépenses courantes, 510 euros prévus.",
    }),
  ).toBeVisible();
  const figures = page.getByRole("region", { name: /^Plan de décembre/ });
  await expect(figures).toContainText("Dépenses prévues− 2 027,65 €");
  await expect(figures).toContainText("Marge prévue552,35 €");
});

// Keyboard only (WA1), and the override strip with a carry (plan.md § Month
// overrides; the plan adds the carry on top of an override): typing 200 €
// for Cadeaux in décembre says what the month becomes, 230 €, against the
// 150 € it plans, and the band counts the same 230 € once it's saved.
test("keyboard only: Cadeaux's override in décembre, the strip says what the plan then shows", async ({
  page,
}) => {
  await page.goto("/plan?month=2026-12");
  // Into the list (roving focus), then ↓ to Cadeaux and Enter: its editor.
  await tabTo(
    page,
    page.getByRole("option").and(page.locator('[tabindex="0"]')).first(),
  );
  const cadeaux = page.getByRole("option", { name: /^Cadeaux,/ });
  for (let i = 0; i < 40; i++) {
    if (await cadeaux.evaluate((el) => el === document.activeElement)) break;
    await page.keyboard.press("ArrowDown");
  }
  await expect(cadeaux).toBeFocused();
  await page.keyboard.press("Enter");
  await tabTo(page, page.getByRole("button", { name: "Changer pour un mois" }));
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog", { name: "Changer pour un mois" });
  await expect(dialog).toBeVisible();
  const strip = dialog.locator("[data-footer]");
  await expect(strip).toContainText("Cadeaux : 150 € en décembre");
  const amount = dialog.getByRole("textbox", { name: /^Montant/ });
  await tabTo(page, amount, 10);
  await page.keyboard.type("200");
  await expect(strip).toContainText(
    "Cadeaux : 230 € en décembre au lieu de 150 €",
  );
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "Dépenses courantes, 590 euros prévus.",
    }),
  ).toBeVisible();
});
