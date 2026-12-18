// Paying from a pot on the example world (Phase 4, Tasks W1 and W2), the
// clock pinned to Thursday 10 December 2026 (the seeded project): Add's
// _Payé avec une poche…_ with its shortfall, a pot-paid bill on
// Home and its _Valider_, the pending transfer slips, axe on each state
// and the screenshots.
import type { Locator, Page } from "@playwright/test";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { forecastCents } from "./figures";
import {
  expect,
  expectAccessible,
  homeForecast,
  homePocket,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";
import { relayRun, relayState } from "./relay";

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

const voyage = (page: Page) =>
  homePocket(page).getByRole("button", {
    name: "Reprendre 180 € de la poche Voyage",
  });
const pendingId = exampleIds.pendingTransfers.voyageBilletsDeTrain;
const waiting = async (page: Page) =>
  (await relayState(page))
    .all("pendingTransfer")
    .filter((p) => !p.doneAt && !p.deletedAt);

async function bringForward(page: Page) {
  await homePocket(page)
    .getByRole("button", { name: "Reprendre 180 €", exact: true })
    .press("Enter");
  const done = homePocket(page).getByRole("button", {
    name: "C’est fait, 180 euros repris de la poche Voyage",
  });
  await expect(done).toBeFocused();
  return done;
}

test("the Voyage slip can be ignored or confirmed on Home and either change undone", async ({
  page,
}) => {
  await page.goto("/");
  await bringForward(page);
  await expect(voyage(page)).toBeVisible();
  await expect(
    homePocket(page).getByRole("button", { name: "Ignorer" }),
  ).toHaveCount(0);
  await expectAccessible(page, "Home, one pending transfer");
  await shoot(page, "home-transfer");
  await voyage(page).click();
  const detail = page.getByRole("dialog", { name: "Reprendre 180 €" });
  await expect(detail).toContainText(
    "Pour Billets de train, payé avec la poche.",
  );
  await expect(detail).toContainText("Depuis le 1er décembre.");
  await expectAccessible(page, "Home, Voyage transfer detail");

  // Ignorer is the delete; Annuler the restore.
  await detail.getByRole("button", { name: "Ignorer" }).click();
  await expect(snackbar(page)).toContainText(
    "Virement ignoré. Billets de train compte dans novembre.",
  );
  await expect(homePocket(page)).not.toContainText("Reprendre 180 €");
  expect(await waiting(page)).toHaveLength(0);
  await expectAccessible(page, "Home, transfer ignored");
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(voyage(page)).toBeVisible();
  expect(await waiting(page)).toMatchObject([{ id: pendingId, amount: 18000 }]);
  await page.reload();

  // C’est fait records it today; Annuler deletes that transfer.
  await (await bringForward(page)).click();
  await expect(snackbar(page)).toContainText("180 € sur ton compte courant");
  await expect(homePocket(page)).not.toContainText("Reprendre 180 €");
  const saved = await relayState(page);
  const recorded = saved.get(
    "pendingTransfer",
    pendingId,
  )?.transferTransactionId;
  if (!recorded) throw Error("missing recorded transfer");
  expect(saved.get("transaction", recorded)).toMatchObject({
    amount: 18000,
    date: "2026-12-10",
    type: "transfer",
  });
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(voyage(page)).toBeVisible();
  expect(await waiting(page)).toMatchObject([{ id: pendingId, amount: 18000 }]);
});

test("closing the transfer detail leaves it pending and reload restores the default slip order", async ({
  page,
}) => {
  await page.goto("/");
  await bringForward(page);
  await voyage(page).click();
  const detail = page.getByRole("dialog", { name: "Reprendre 180 €" });
  await detail.getByRole("button", { name: "Fermer" }).click();
  await expect(detail).toBeHidden();
  await expect(voyage(page)).toBeFocused();
  await page.reload();
  await expect(homeForecast(page)).toBeVisible();
  await expect(
    homePocket(page).getByRole("button", { name: "Valider Électricité" }),
  ).toBeVisible();
  await expect(
    homePocket(page).getByRole("button", {
      name: "Reprendre 180 €",
      exact: true,
    }),
  ).toBeVisible();
  expect(await waiting(page)).toMatchObject([{ id: pendingId, amount: 18000 }]);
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
  const spending = page.getByRole("region", {
    name: "Dépenses au fil du mois",
  });
  await spending
    .getByRole("button", { name: /^Hors plan, 75 euros 82/ })
    .click();
  await expect(
    spending.getByRole("group", { name: "Hors plan" }),
  ).toContainText("75,82 €");

  await page.goto("/activity");
  // Today: Croquettes 12,90 + Prêt auto 216 + the 33,32 the pot didn't cover.
  await expect(
    page.getByText("Aujourd’hui, 262 euros 22 dépensés.", { exact: true }),
  ).toBeAttached();
});

test("the two repayments total 296,68 € and the Comptes badge leads to both slips", async ({
  page,
}) => {
  // The 180 € from Voyage and the 116,68 € Provision covered above.
  await page.goto("/");
  const slips = homePocket(page).getByRole("group", { name: "À faire, 3" });
  await expect(
    slips.getByRole("button", { name: "Reprendre 180 €", exact: true }),
  ).toBeVisible();
  await expect(
    slips.getByRole("button", { name: "Reprendre 116,68 €", exact: true }),
  ).toBeVisible();
  const pending = await waiting(page);
  expect(pending).toHaveLength(2);
  expect(pending.reduce((sum, p) => sum + p.amount, 0)).toBe(29668);
  expect(
    pending.find((p) => p.fromPotId === exampleIds.pots.provision)?.amount,
  ).toBe(11668);
  await expectAccessible(page, "Home, two pending transfers");
  await shoot(page, "home-transfers");
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("link", { name: /^Comptes ?, 2 virements à faire$/ })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL(/\/accounts$/);
  const stack = page.getByRole("group", { name: "À faire, 2" });
  await stack
    .getByRole("button", { name: "Reprendre 116,68 €", exact: true })
    .press("Enter");
  await expect(
    stack.getByRole("button", {
      name: "C’est fait, 116 euros 68 repris de la poche Provision assurance auto",
    }),
  ).toBeFocused();
  // Links from earlier releases still land at the stack.
  await page.goto("/accounts#virements");
  await expect(page.locator("#virements")).toBeInViewport();
  await expect(stack).toContainText("Reprendre 180 €");
  await expect(stack).toContainText("Reprendre 116,68 €");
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
    const electricite = homePocket(page).getByRole("button", {
      name: "Valider Électricité",
    });
    await expect(electricite).toBeVisible();
    await expectAccessible(page, "Home, pot-paid bill");

    await electricite.click();
    const dialog = page.getByRole("dialog", { name: "Montant de la facture" });
    await expect(dialog).toContainText("68 € à reprendre de la poche Voyage");
    await expectAccessible(page, "Home, Valider a pot-paid bill");
    await shoot(page, "validate-pot-paid");
    await dialog.getByRole("button", { name: "Valider" }).click();
    await expect(dialog).toBeHidden();
    await expect(snackbar(page)).toContainText("Électricité validée : 68,00 €");
    await expect(electricite).toHaveCount(0);
    const payments = await waiting(page);
    expect(payments).toHaveLength(3);
    const bill = payments.find(
      (p) => p.amount === 6800 && p.fromPotId === exampleIds.pots.voyage,
    );
    if (!bill?.sourceTransactionId) throw Error("missing bill repayment");
    expect(
      (await relayState(page)).get("transaction", bill.sourceTransactionId),
    ).toMatchObject({
      lineId: line,
      paidFromPotId: exampleIds.pots.voyage,
      amount: 6800,
    });
    await expect(homePocket(page)).toContainText("Reprendre 68 €");
    await snackbar(page).getByRole("button", { name: "Annuler" }).click();
    await expect(electricite).toBeVisible();
    expect(await waiting(page)).toHaveLength(2);
  } finally {
    await relayRun(page, {
      type: "line.patch",
      id: line,
      body: { paidFromPotId: null },
    });
  }
});
