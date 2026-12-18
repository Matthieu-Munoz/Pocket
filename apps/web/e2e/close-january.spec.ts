// Décembre's close as locked (month-close.md § As locked; D14), the clock
// on Wednesday 6 January 2027 (its own server: the clock is a worker's):
// Électricité and Provision assurance auto still to confirm on one slip,
// _Il devrait rester_ in pencil without them, both unticked (_Rien n’est
// passé_), then the leftover's slip with 777,82 € in ink: 2 580 + 18 −
// 1 120,48 − 252,20 − 300 − 42,50 − 105. Axe, no sideways scroll,
// screenshots at 320, 360, 390 and 1440, light and dark.
import { expectNoSidewaysScroll, shoot } from "./close-kit";
import { expect, expectAccessible, test } from "./store-world";

const DEC = "/close/2026-12";

test.use({ world: "seeded", today: "2027-01-06" });

test("two bills to confirm on one slip, neither paid: 777,82 € to share", async ({
  page,
}) => {
  await page.goto(DEC);
  await expect(
    page.getByRole("heading", { level: 1, name: "Clôturer décembre" }),
  ).toBeVisible();
  await expect(page.getByText("Du 5 décembre au 4 janvier")).toBeVisible();
  const front = page.locator(".cl-pk [data-slip-front]");
  const pocket = page.locator(".cl-pk");
  await expect(
    front.getByRole("heading", { level: 2, name: /^Tu as bien payé ça/ }),
  ).toBeVisible();
  const electricite = front.getByRole("checkbox", { name: /^Électricité/ });
  const provision = front.getByRole("checkbox", {
    name: /^Provision assurance auto/,
  });
  await expect(electricite).toBeChecked();
  await expect(provision).toBeChecked();
  await expect(
    front.getByRole("button", { name: "Valider les 2" }),
  ).toBeVisible();
  await expect(pocket).toContainText("Il devrait rester");
  await expect(page.getByText("Décembre en détail")).toBeVisible();
  await expect(page.getByText("Reporté de novembre")).toBeVisible();
  await expectAccessible(page, "Close, décembre's bills");
  await expectNoSidewaysScroll(page);
  await shoot(page, "decembre-bills");

  await electricite.uncheck();
  await expect(
    front.getByRole("button", { name: "Valider celle-là" }),
  ).toBeVisible();
  await provision.uncheck();
  await front.getByRole("button", { name: "Rien n’est passé" }).click();
  await expect(
    front.getByRole("heading", { level: 2, name: "Où vont les 777,82 € ?" }),
  ).toBeVisible();
  await expect(pocket).toContainText("Reste de décembre");
  await expect(pocket).toContainText("777,82 €");
  await expect(
    page.locator("details").filter({ hasText: "À date fixe" }),
  ).toContainText("pas ce mois-ci");
  await expectAccessible(page, "Close, décembre's leftover");
  await shoot(page, "decembre-leftover");
});
