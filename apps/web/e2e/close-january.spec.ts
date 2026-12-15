// Décembre's close on the example world as the visual hierarchy audit opened
// it, the clock on Wednesday 6 January 2027 (its own server: the clock is a
// worker's): Électricité and Provision assurance auto left à valider, step
// 1's one sentence (C5), the two as rows of their kind at 0 € (C3), Hors
// plan with rien de prévu, the equation 2 580 + 18 − 1 120,48 − 252,20 − 300
// − 42,50 − 105 = 777,82 € on the Réel column, step 3's Reste du mois said
// once (C7), and step 2 stacked below 600 px (C4). Axe, no sideways scroll,
// screenshots at 390 and 1280, light and dark (audit round, Review Focus 2).

import {
  dueRow,
  expectDueBody,
  expectEquation,
  expectNoSidewaysScroll,
  expectStackedRows,
  shoot,
} from "./close-kit";
import { expect, expectAccessible, test } from "./store-world";

const DEC = "/close/2026-12";

test.use({ world: "seeded", today: "2027-01-06" });

test("Électricité and the provision left à valider, the equation down to 777,82 €", async ({
  page,
}) => {
  await page.goto(DEC);
  await expect(
    page.getByRole("heading", { level: 1, name: "Clôture de décembre" }),
  ).toBeVisible();
  // Step 1: one sentence, what closing does to them (C5).
  expect(await expectDueBody(page)).toBe(2);
  await expect(dueRow(page, "Électricité")).toBeVisible();
  await expect(dueRow(page, "Provision assurance auto")).toBeVisible();

  // Step 2: the two as rows of their kind, 0 € in both columns (C3).
  const table = page.getByRole("table");
  const electricite = table.getByRole("row").filter({ hasText: "Électricité" });
  await expect(electricite).toContainText("0,00 €");
  await expect(electricite).toContainText("Pas ce mois-ci");
  await expect(electricite).toContainText("68 € d’habitude");
  await expect(
    table.getByRole("row").filter({ hasText: "Provision assurance auto" }),
  ).toContainText("29,17 € d’habitude");
  await expect(
    table.getByRole("row").filter({ hasText: "Hors plan" }),
  ).toContainText("rien de prévu");
  await expectEquation(
    page,
    [
      ["Revenus", "2 580,00 €"],
      ["Reporté de novembre", "+ 18,00 €"],
      ["Dépenses à date fixe", "− 1 120,48 €"],
      ["Dépenses au fil du mois", "− 252,20 €"],
      ["Épargne", "− 300,00 €"],
      ["Hors plan", "− 42,50 €"],
      ["Reporté sur janvier", "− 105,00 €"],
      ["Reste du mois", "777,82 €"],
    ],
    "Revenus 2580 euros, plus reporté de novembre 18 euros, moins dépenses à date fixe 1120 euros 48, moins dépenses au fil du mois 252 euros 20, moins épargne 300 euros, moins hors plan 42 euros 50, moins reporté sur janvier 105 euros, reste du mois 777 euros 82.",
  );

  // Step 3: Reste du mois said once, as the figure's label (C7).
  const step3 = page.getByRole("region", { name: /Reste du mois/ });
  await expect(
    step3.getByRole("heading", {
      level: 2,
      name: "Étape 3 sur 3 : Reste du mois",
    }),
  ).toBeVisible();
  const said = await step3.evaluate((el) => {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n = 0;
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      if (t.parentElement?.closest(".sr-only")) continue;
      n += (t.textContent ?? "").split("Reste du mois").length - 1;
    }
    return n;
  });
  expect(said, "Reste du mois on screen in step 3").toBe(1);
  await expect(
    page.getByText("Reste du mois de décembre : 777 euros 82."),
  ).toBeAttached();
  await expect(
    page.getByText(
      "882,82 € restaient le 4 janvier, moins 105 € reportés sur Cadeaux.",
    ),
  ).toBeVisible();
  await expectAccessible(page, "Close, décembre on 6 January");
  await expectNoSidewaysScroll(page);
  await shoot(page, "decembre-steps");

  // Compact: step 2 stacked as on Android (C4), the equation at its end.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Continuer" }).first().click();
  await expect(
    page.getByRole("heading", { level: 2, name: "Étape 2 sur 3 : Lignes" }),
  ).toBeFocused();
  await expectAccessible(page, "Close, décembre compact step 2");
  await expectStackedRows(page, "Courses", "de moins que prévu");
  await shoot(page, "decembre-step2-compact");
});
