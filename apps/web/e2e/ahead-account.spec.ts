// A project with no savings account to keep it in (HZ-20): Comptes' form opens
// over the draft, which takes the account made.
import {
  exampleWorld,
  exampleWorldSchema,
} from "@pocket/shared/fixtures/example-world";
import { expect, shotsDir, test } from "./fixtures";

const seed = structuredClone(exampleWorld);
for (const account of seed.accounts)
  if (account.kind === "savings")
    account.archivedAt = "2026-12-01T09:00:00.000Z";
test.use({ seed: exampleWorldSchema.parse(seed) });

test("the draft waits while its savings account is made", async ({
  app: page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/ahead");
  await page.getByRole("button", { name: "Projet" }).click();
  const project = page.getByRole("dialog", { name: "Prévoir un projet" });
  await project.locator("input").first().fill("1200");
  await project.getByLabel("Nom").fill("Canapé");
  await project
    .getByRole("button", { name: "Ajouter un compte épargne" })
    .click();
  const account = page.getByRole("dialog", { name: "Ajouter un compte" });
  await account.getByLabel("Nom").fill("Livret B");
  await account.getByLabel("Solde aujourd’hui").fill("500");
  const dir = shotsDir("p5-web-ahead");
  await page.waitForTimeout(400);
  if (dir) await page.screenshot({ path: `${dir}/new-account-390.png` });
  await account.locator("button[type=submit]").click();
  await expect(account).toBeHidden();
  await expect(project.getByLabel("Nom")).toHaveValue("Canapé");
  await expect(project.locator("select")).toContainText("Livret B");
  await project.getByRole("button", { name: "Ajouter au plan" }).click();
  await expect(project).toBeHidden();
  await expect(
    page.locator('button[id^="month-"][aria-expanded="true"]'),
  ).toBeFocused();
});
