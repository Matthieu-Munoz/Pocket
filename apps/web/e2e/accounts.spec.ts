// The example Pocket is pinned to 10 December 2026. Check what the user
// can see and operate, then verify balances and undo on the relay as a
// second device would. Keep writes scoped to this spec's seeded Pocket.
import type { Locator, Page } from "@playwright/test";
import {
  comptesPage,
  type Id,
  type IsoDate,
  type LocalState,
  type RecordWrite,
} from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { recordsFromWorld } from "@pocket/shared/fixtures/state-from-world";
import {
  expect,
  expectAccessible,
  shotsDir,
  skipShots,
  tabTo,
  test,
} from "./fixtures";
import { relayRun, relayState, relayWrite } from "./relay";

const SPEND_ID = "0000e2e4-0000-4000-8000-000000000001";
const REPAY_ID = "0000e2e4-0000-4000-8000-000000000002";

test.describe.configure({ mode: "serial" });

async function settle(page: Page) {
  // No hover left over from the last click: no tooltip in the shots.
  await page.mouse.move(0, 0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

/** Phone, pane breakpoint and wide desktop with the same local ledger. */
async function shoot(page: Page, name: string) {
  const dir = shotsDir("p4-web-accounts");
  if (!dir) {
    await page.mouse.move(0, 0);
    return skipShots(page, { width: 1280, height: 900 });
  }
  test.setTimeout(90_000);
  for (const width of [320, 360, 390, 600, 720, 840, 1024, 1199, 1200, 1440]) {
    await page.setViewportSize({ width, height: width <= 390 ? 844 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await settle(page);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${scheme}.png`,
        fullPage: true,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1280, height: 900 });
}

const main = (page: Page) => page.locator("main");

function section(page: Page, name: string): Locator {
  return main(page).getByRole("region", { name, exact: true });
}

function potRow(page: Page, name: string) {
  return main(page).getByRole("link", { name: new RegExp(`^Poche ${name},`) });
}

function voucher(page: Page) {
  const name = /^Carte titres-restaurant,/;
  return main(page)
    .getByRole("button", { name })
    .or(main(page).getByRole("link", { name }));
}

function frontSlip(page: Page, euros: number) {
  return main(page).getByRole("button", {
    name: `Reprendre ${euros} € de la poche Voyage`,
    exact: true,
  });
}

function debts(page: Page) {
  return main(page).getByRole("region", { name: /^Prêts/ });
}

function snackbar(page: Page): Locator {
  return page.getByRole("status").filter({ hasText: /\S/ }).last();
}

/** The Comptes link of the navigation (dock, rail or sidebar), by its badge. */
function comptesLink(page: Page, count: number): Locator {
  // The count is said after the visible label, from a screen-reader-only
  // span (Chrome may put a space before its comma).
  const name = new RegExp(`^Comptes ?, ${count} virements? à faire$`);
  return page.getByRole("link", { name }).filter({ visible: true }).first();
}

async function voyageBalance(page: Page, balance: number, owedBack: number) {
  const state = await relayState(page);
  const { bundle } = comptesPage(state, exampleWorld.today);
  const voyage = bundle.pots.find((pot) => pot.id === exampleIds.pots.voyage);
  expect(voyage).toMatchObject({ balance, owedBack });
  return state;
}

function correction(page: Page) {
  return page.getByRole("dialog", { name: "Solde à ta banque" });
}

function amount(dialog: Locator) {
  return dialog.getByRole("textbox", { name: "Montant en euros" });
}

function undo(page: Page) {
  return snackbar(page).getByRole("button", { name: "Annuler" });
}

test("the seed figures, a day's forecast and the savings breakdown", async ({
  page,
}) => {
  await page.goto("/accounts");
  await expect(page).toHaveTitle(/Comptes/);
  const screen = main(page);
  await expect(screen).toContainText("Soldes au 10 déc.");
  await expect(
    screen.getByRole("link", { name: /^Compte courant,/ }),
  ).toContainText("1 482,35 €");
  await expect(voucher(page)).toContainText("143,50 €");
  await expect(screen).toContainText("1 665,85 € en tout");
  await expect(screen).toContainText("1 253,60 €");

  const savings = screen.getByRole("region", { name: /^Épargne,/ });
  await expect(
    savings.getByRole("link", { name: /^Épargne, Livret A,/ }),
  ).toContainText("6 200 €");
  await expect(savings.getByRole("link", { name: /^Poche / })).toHaveCount(3);
  await expect(potRow(page, "Voyage")).toHaveAccessibleName(
    "Poche Voyage, 1800 euros sur 3000 euros",
  );
  await expect(potRow(page, "Épargne générale")).toHaveAccessibleName(
    "Poche Épargne générale, 4080 euros, plus 100 euros par mois",
  );
  await expect(potRow(page, "Provision assurance auto")).toHaveAccessibleName(
    "Poche Provision assurance auto, 116 euros 68 sur 350 euros",
  );
  await expect(savings).toContainText("203,32 € sans poche");
  await expect(frontSlip(page, 180)).toBeVisible();
  await expect(comptesLink(page, 1)).toBeVisible();
  await expect(
    screen.getByRole("button", { name: "Ajouter", exact: true }),
  ).toHaveAttribute("aria-haspopup", "menu");
  await expectAccessible(page, "Comptes, seed");
  await shoot(page, "comptes");

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(voucher(page)).toContainText("Carte titres-restaurant");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await page.setViewportSize({ width: 1280, height: 900 });

  const reader = screen.getByRole("slider", {
    name: "Compte courant, jour par jour",
  });
  await reader.press("ArrowRight");
  await expect(reader).toHaveAttribute(
    "aria-valuetext",
    /^Prévu au 10 déc\., 1414 euros 35\. Électricité, moins 68 euros/,
  );
  await reader.press("End");
  await expect(reader).toHaveAttribute(
    "aria-valuetext",
    /^Lundi 4 janvier, prévu 1253 euros 60/,
  );
  await reader.press("PageDown");
  await expect(reader).toHaveAttribute("aria-valuetext", /^Lundi 28 décembre/);
  await reader.press("Escape");
  await expect(reader).toHaveAttribute(
    "aria-valuetext",
    /^Aujourd’hui, 1482 euros 35/,
  );

  const account = section(page, "Compte courant");
  const history = `/activity?period=all#account=${exampleIds.accounts.compteCourant}`;
  await expect(
    account.getByRole("link", { name: "Voir tout" }),
  ).toHaveAttribute("href", history);
  await expect(
    account.getByRole("link", {
      name: /aujourd’hui, Croquettes, moins 12 euros 90/,
    }),
  ).toHaveAttribute(
    "href",
    new RegExp(
      `^/activity\\?period=all#account=${exampleIds.accounts.compteCourant}&tx=[0-9a-f-]+$`,
    ),
  );

  await savings.getByRole("button", { name: "Répartir" }).click();
  const allocate = page.getByRole("dialog", { name: "Ranger dans une poche" });
  await expect(amount(allocate)).toHaveValue("203,32");
  await expectAccessible(page, "Allocate savings");
  await shoot(page, "allocate");
  await page.keyboard.press("Escape");
  await expect(allocate).toBeHidden();
});

test("voucher actions, Livret A and the Voyage monthly preview", async ({
  page,
}) => {
  await page.goto("/accounts");
  await voucher(page).press("Enter");
  const card = section(page, "Carte titres-restaurant");
  const menu = card.getByRole("button", {
    name: "Plus d’actions",
    exact: true,
  });
  await menu.press("Enter");
  await expect(
    page.getByRole("menuitem", { name: "Corriger le solde" }),
  ).toBeFocused();
  await expect(
    page.getByRole("menuitemcheckbox", { name: "Visible à l’accueil" }),
  ).toBeVisible();
  await expect(
    page.getByRole("menuitem", { name: "Archiver", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await card.getByRole("button", { name: "Corriger le solde" }).press("Enter");
  await expect(amount(correction(page))).toHaveValue("143,50");
  await page.keyboard.press("Escape");
  await expect(correction(page)).toBeHidden();

  await main(page)
    .getByRole("link", { name: /^Épargne, Livret A,/ })
    .click();
  await expect(page).toHaveURL(/\/accounts#(account|loan)=[0-9a-f-]+$/);
  const inside = section(page, "Livret A");
  await expect(
    inside.getByRole("heading", { name: "Dans ce compte" }),
  ).toBeVisible();
  await expect(
    inside.getByRole("button", { name: "Sans poche 203,32 €" }),
  ).toBeVisible();
  await expect(
    inside.getByRole("link", { name: /Reste de novembre, Voyage/ }),
  ).toBeVisible();
  await expect(
    inside.getByRole("link", { name: /Épargne générale, plus 100 euros/ }),
  ).toBeVisible();
  await expectAccessible(page, "Livret A");
  await shoot(page, "account");

  await inside.getByRole("link", { name: /^Voyage 1 800/ }).click();
  await expect(page).toHaveURL(/\/accounts#pot=/);
  const voyage = section(page, "Voyage");
  await expect(voyage).toContainText("dont 180 € à reprendre");
  await expect(voyage).toContainText("sur 3 000 €");
  await expect(voyage).toContainText("Chaque mois, 200 euros");
  await expect(voyage).toContainText("2 820 € en juin");
  await expect(
    voyage.getByRole("link", { name: "Payer avec cette poche" }),
  ).toHaveAttribute("href", `/add#pot=${exampleIds.pots.voyage}`);
  await voyage.getByRole("button", { name: "Plus d’actions" }).click();
  await expect(
    page.getByRole("menuitem", { name: "Modifier la ligne" }),
  ).toHaveAttribute("href", `/plan#line=${exampleIds.lines.voyage}`);
  await expect(
    page.getByRole("menuitem", { name: "Les mois à venir" }),
  ).toHaveAttribute("href", `/ahead#pot-${exampleIds.pots.voyage}`);
  await page.keyboard.press("Escape");
  // Leave the focused menu trigger before capturing the resting page.
  await page.keyboard.press("Tab");
  await expectAccessible(page, "Voyage");
  await shoot(page, "pot");
  const level = voyage.locator(".obj-pot-later");
  const painted = () =>
    level.evaluate((node) => getComputedStyle(node).transitionDuration);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(painted).toBe("0.25s");
  await voyage.getByRole("button", { name: /^Viser 3000 euros/ }).click();
  await expect
    .poll(() => level.evaluate((node) => (node as HTMLElement).style.blockSize))
    .toBe("100%");
  await expect(
    voyage.getByRole("button", { name: "Garder 230 €" }),
  ).toBeVisible();
  await expect(voyage).toContainText(
    "30 € de moins à dépenser par mois, dès janvier",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect.poll(painted).toBe("0s");
  await voyage.getByRole("button", { name: "Annuler" }).click();
  await expect
    .poll(() => level.evaluate((node) => (node as HTMLElement).style.blockSize))
    .toBe("94%");
  expect(await level.evaluate((node) => node.getAnimations().length)).toBe(0);
  await expect(voyage).toContainText("Chaque mois, 200 euros");
});

test("only one loan opens, and comparing payments leaves the plan untouched", async ({
  page,
}) => {
  await page.goto("/accounts");
  const loans = debts(page);
  const car = loans.getByRole("button", {
    name: "Prêt auto, reste 3240 euros à payer, fini en mars 2028",
  });
  const student = loans.getByRole("button", {
    name: "Prêt étudiant, reste 1235 euros à payer, fini en décembre 2027",
  });
  await car.click();
  const detail = loans.getByRole("group", { name: "Prêt auto" });
  await expect(detail).toContainText("Il reste 3 240 € à rembourser");
  await expect(detail.getByRole("radio", { name: "216 €" })).toBeChecked();
  await expect(detail.getByRole("link", { name: "Paiements" })).toHaveAttribute(
    "href",
    `/activity?period=all#line=${exampleIds.lines.pretAuto}`,
  );
  await detail.getByRole("radio", { name: "266 €" }).click();
  await expect(detail).toContainText("Fini vers janv. 2028, 2 mois plus tôt");
  await expect(detail).toContainText("Calcul sans les intérêts");
  await expectAccessible(page, "Prêt auto");
  await shoot(page, "loan");
  await student.click();
  await expect(car).toHaveAttribute("aria-expanded", "false");
  await expect(
    loans.getByRole("radio", { name: "95 €", exact: true }),
  ).toBeChecked();
  const { bundle } = comptesPage(await relayState(page), exampleWorld.today);
  expect(bundle.loans[exampleIds.accounts.pretAuto]).toMatchObject({
    payment: 21600,
    remainingPayments: 15,
  });
  expect(bundle.loans[exampleIds.accounts.pretEtudiant]).toMatchObject({
    payment: 9500,
    remainingPayments: 13,
  });
});

// Owner round 3, Task U1. Novembre is closed in the example world: décembre
// keeps its first day.
test("the voucher card gets its own début du mois, then the budget's again", async ({
  page,
}) => {
  await page.goto("/accounts");
  await voucher(page).click();
  await expect(page).toHaveURL(/\/accounts#(account|loan)=[0-9a-f-]+$/);
  const edit = async () => {
    await section(page, "Carte titres-restaurant")
      .getByRole("button", { name: "Plus d’actions", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Modifier", exact: true }).click();
    return page.getByRole("dialog");
  };
  const dialog = await edit();
  const start = dialog.getByLabel("Début du mois");
  const asIs = "Décembre va du 5 décembre au 4 janvier.";
  await expect(start).toHaveValue("budget");
  await expect(start).toHaveAccessibleDescription(asIs);
  await start.selectOption("Le 2");
  await expect(start).toHaveAccessibleDescription(
    "Décembre ira du 5 décembre au 1er janvier.",
  );
  await expectAccessible(page, "the account's dialog");
  await shoot(page, "account-edit");
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialog).toBeHidden();

  const again = await edit();
  const stored = again.getByLabel("Début du mois");
  await expect(stored).toHaveValue("2");
  await expect(stored).toHaveAccessibleDescription(
    "Décembre va du 5 décembre au 1er janvier.",
  );
  await stored.selectOption("Comme le budget");
  await expect(stored).toHaveAccessibleDescription(
    "Décembre ira du 5 décembre au 4 janvier.",
  );
  await again.getByRole("button", { name: "Enregistrer" }).click();
  await expect(again).toBeHidden();
  const last = await edit();
  await expect(last.getByLabel("Début du mois")).toHaveValue("budget");
  await expect(last).toContainText(asIs);
  await page.keyboard.press("Escape");
  await expect(last).toBeHidden();
});

test("250 € from Voyage, C’est fait with undo, edit on another device and ignore with undo", async ({
  page,
}) => {
  // Hôtel, 250 € paid from Voyage, from another device.
  await relayRun(page, {
    type: "transaction.upsert",
    id: SPEND_ID as Id,
    body: {
      type: "expense",
      amount: 25000,
      date: "2026-12-10" as IsoDate,
      accountId: exampleIds.accounts.compteCourant,
      paidFromPotId: exampleIds.pots.voyage,
      pendingTransferId: REPAY_ID as Id,
      description: "Hôtel",
    },
  });

  try {
    await page.goto("/accounts");
    await expect(comptesLink(page, 2)).toBeVisible();
    await voyageBalance(page, 180000, 43000);
    await main(page)
      .getByRole("button", { name: /^C’est fait, 180 euros/ })
      .click();
    await expect(snackbar(page)).toContainText("180 € vers Compte courant");
    await expect(potRow(page, "Voyage")).toContainText("1 620 €");
    await expect(comptesLink(page, 1)).toBeVisible();
    const done = await voyageBalance(page, 162000, 25000);
    const payment = repay(done);
    expect(payment?.doneAt).toBeTruthy();
    if (!payment?.transferTransactionId) throw new Error("Missing repayment");
    expect(
      done.get("transaction", payment.transferTransactionId),
    ).toMatchObject({ amount: 18000, date: exampleWorld.today });
    await expectAccessible(page, "Comptes, C’est fait");
    await undo(page).click();
    await expect(potRow(page, "Voyage")).toContainText("1 800 €");
    await expect(comptesLink(page, 2)).toBeVisible();
    await voyageBalance(page, 180000, 43000);

    // Lift the Hôtel slip from behind the first one and open its details.
    await main(page)
      .getByRole("button", { name: "Reprendre 250 €", exact: true })
      .press("Enter");
    await frontSlip(page, 250).click();
    const dialog = page.getByRole("dialog", {
      name: "De Voyage à Compte courant",
    });
    await expect(dialog).toContainText("Hôtel");
    await expect(
      dialog.getByRole("button", { name: "C’est fait" }),
    ).toBeVisible();
    await expectAccessible(page, "Pending transfer dialog");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // The pending sheet offers completion and ignore. Another device edits
    // the repayment, leaving the original expense alone.
    await relayRun(page, {
      type: "transfer.update",
      id: REPAY_ID as Id,
      body: { amount: 20000 },
    });
    await page.goto(`/accounts#pending=${REPAY_ID}`);
    // Same page, another fragment: the reload brings the other device's edit.
    await page.reload();
    await expect(
      main(page).getByRole("button", { name: /^C’est fait, 200 euros/ }),
    ).toBeFocused();
    const changed = await voyageBalance(page, 180000, 38000);
    expect(changed.get("transaction", SPEND_ID as Id)?.amount).toBe(25000);
    await frontSlip(page, 200).click();
    await expect(dialog).toContainText("Hôtel");
    await dialog.getByRole("button", { name: "Ignorer" }).click();
    await expect(snackbar(page)).toContainText("Virement ignoré");
    await expect(comptesLink(page, 1)).toBeVisible();
    await voyageBalance(page, 180000, 18000);
    await undo(page).click();
    await expect(comptesLink(page, 2)).toBeVisible();
    const restored = await voyageBalance(page, 180000, 38000);
    expect(restored.get("pendingTransfer", REPAY_ID as Id)).toMatchObject({
      amount: 20000,
      deletedAt: null,
      doneAt: null,
    });
    await expectAccessible(page, "Comptes, two pending");
    await shoot(page, "pending-two");
  } finally {
    await relayRun(page, { type: "transaction.delete", id: SPEND_ID as Id });
  }
});

/** Billets de train's repay as the relay holds it: what Ignorer and Annuler change. */
function repay(state: LocalState) {
  const p = state.get(
    "pendingTransfer",
    exampleIds.pendingTransfers.voyageBilletsDeTrain,
  );
  return (
    p && {
      amount: p.amount,
      doneAt: p.doneAt,
      deletedAt: p.deletedAt,
      transferTransactionId: p.transferTransactionId,
    }
  );
}

test("Ignorer the 180 € repay, then Annuler restores it (round 2, item 9)", async ({
  page,
}) => {
  const start = repay(await relayState(page));
  expect(start?.deletedAt).toBeNull();
  await page.goto("/accounts");

  await expect(comptesLink(page, 1)).toBeVisible();
  await voyageBalance(page, 180000, 18000);
  await frontSlip(page, 180).click();
  const dialog = page.getByRole("dialog", {
    name: "De Voyage à Compte courant",
  });
  await expect(dialog).toContainText("Billets de train");
  await expect(dialog.getByRole("listitem").last()).toHaveText(
    /Payés avec la poche\s*le 1er décembre/,
  );
  await dialog.getByRole("button", { name: "Ignorer" }).click();
  await expect(snackbar(page)).toContainText(
    "Virement ignoré. Billets de train compte dans novembre.",
  );
  await expect(
    main(page).getByRole("group", { name: /^À faire,/ }),
  ).toHaveCount(0);
  const ignored = await voyageBalance(page, 180000, 0);
  expect(repay(ignored)).toBeNull();
  await expectAccessible(page, "Comptes, ignored");
  // Focusing the action pauses its normal timeout during the capture sweep.
  if (shotsDir("p4-web-accounts")) await undo(page).focus();
  await shoot(page, "pending-ignored");

  // A loaded empty list gaining its first badge should enter even when
  // the screenshot helper leaves the browser in reduced motion.
  await page.evaluate(() => {
    document.addEventListener("animationstart", (event) => {
      if (
        event.animationName === "pocket-badge-in" &&
        event.target instanceof HTMLElement
      )
        event.target.dataset.entered = "true";
    });
  });

  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(frontSlip(page, 180)).toBeVisible();
  await voyageBalance(page, 180000, 18000);
  await expect(comptesLink(page, 1)).toBeVisible();
  await expect(page.locator("[data-badge]:visible").first()).toHaveAttribute(
    "data-entered",
    "true",
  );
  // Restored exactly as it was before Ignorer.
  expect(repay(await relayState(page))).toEqual(start);
  await expectAccessible(page, "Comptes, ignore undone");
});

test("offline: correct and undo a balance, then sync the original amount as checked", async ({
  page,
}) => {
  await page.goto("/accounts");
  await main(page)
    .getByRole("link", { name: /^Compte courant,/ })
    .click();
  await expect(page).toHaveURL(/\/accounts#(account|loan)=[0-9a-f-]+$/);
  const detail = section(page, "Compte courant");
  const correct = detail.getByRole("button", { name: "Corriger le solde" });
  await shoot(page, "current");
  await page.context().setOffline(true);
  await correct.click();
  const dialog = correction(page);
  await expect(amount(dialog)).toHaveValue("1482,35");
  await amount(dialog).fill("1469,95");
  await expect(dialog).toContainText("Ajustement de −12,40 €, hors budget");
  await expectAccessible(page, "Correct balance");
  await shoot(page, "correction");
  await dialog.getByRole("button", { name: "Corriger le solde" }).click();
  await expect(snackbar(page)).toContainText(
    "Solde corrigé, ajustement de −12,40 €",
  );
  await expect(detail).toContainText("1 469,95 €");
  await undo(page).click();
  await expect(detail).not.toContainText("1 469,95 €");
  await expect(detail).toContainText("1 482,35 €");

  await correct.click();
  await expect(amount(dialog)).toHaveValue("1482,35");
  await dialog.getByRole("button", { name: "C’est le bon" }).click();
  await expect(dialog).toBeHidden();
  await expect(detail).toContainText("vérifié aujourd’hui");
  await page.context().setOffline(false);
  await expect
    .poll(
      async () =>
        (await relayState(page)).get(
          "account",
          exampleIds.accounts.compteCourant,
        )?.checkedOn,
    )
    .toBe(exampleWorld.today);
  await expectAccessible(page, "Compte courant, checked");
});

test("at 360px and 200% text the keypad stays under the finger after clearing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`/accounts#account=${exampleIds.accounts.compteCourant}`);
  const correct = section(page, "Compte courant").getByRole("button", {
    name: "Corriger le solde",
  });
  await expect(correct).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  await correct.click();
  const dialog = correction(page);
  const field = amount(dialog);
  await expect(field).toHaveValue("1482,35");
  await dialog.getByRole("button", { name: "Effacer", exact: true }).click();
  await expect(field).toHaveValue("");
  await page.evaluate(() => document.fonts.ready);
  const key = dialog.getByRole("button", { name: "8", exact: true });
  await key.scrollIntoViewIfNeeded();
  const box = await key.boundingBox();
  if (!box) throw new Error("Missing 8 key");
  // A locator click would track a moving key and hide the regression.
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  for (let n = 1; n <= 8; n++) {
    await page.mouse.click(x, y);
    await expect(field).toHaveValue("8".repeat(n));
    const current = await key.boundingBox();
    if (!current) throw new Error("8 key disappeared");
    expect(Math.abs(current.y - box.y)).toBeLessThanOrEqual(1);
    expect(Math.abs(current.x - box.x)).toBeLessThanOrEqual(1);
  }
  await page.keyboard.press("Escape");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Abandonner", exact: true })
    .click();
  await expect(dialog).toBeHidden();
});

// Keyboard only (WS-A7): an account, a pot, then _Corriger le solde_,
// never a click.
test("keyboard only: Compte courant, the Voyage pot, then Corriger le solde", async ({
  page,
}) => {
  await page.goto("/accounts");
  const courant = main(page).getByRole("link", {
    name: /^Compte courant,/,
  });
  await expect(courant).toContainText("1 482,35 €");

  // A pot: its page, then back to Comptes.
  await tabTo(page, potRow(page, "Voyage"));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/accounts#pot=/);
  await expect(
    main(page).getByRole("heading", { name: "Voyage", exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(courant).toBeVisible();

  // An account: its page, then its balance corrected.
  await tabTo(page, courant);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/accounts#(account|loan)=[0-9a-f-]+$/);
  await tabTo(
    page,
    main(page).getByRole("button", { name: "Corriger le solde" }),
  );
  await page.keyboard.press("Enter");
  const dialog = correction(page);
  await expect(dialog).toBeVisible();
  await tabTo(page, amount(dialog), 10);
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("1469,95");
  await tabTo(
    page,
    dialog.getByRole("button", { name: "Corriger le solde" }),
    24,
  );
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(section(page, "Compte courant")).toContainText("1 469,95 €");
  await tabTo(page, undo(page));
  await page.keyboard.press("Enter");
  await expect(section(page, "Compte courant")).toContainText("1 482,35 €");
});

// The seed leaves Ordinateur out (`baselineExcludes`: it would move every
// baseline figure); this test adds its line and two payments, then takes
// them out again.
test("an instalment purchase under Prêts", async ({ page }) => {
  const id = exampleIds.lines.ordinateur;
  const ordinateur = recordsFromWorld({
    ...exampleWorld,
    baselineExcludes: [],
  }).filter(
    (r) =>
      (r.kind === "line" && r.id === id) ||
      (r.kind === "transaction" && r.data?.lineId === id),
  );
  const writes = (gone: boolean): RecordWrite[] =>
    ordinateur.map(
      (r) =>
        ({ kind: r.kind, id: r.id, data: gone ? null : r.data }) as RecordWrite,
    );
  try {
    await relayWrite(page, writes(false));
    await page.goto("/accounts");

    const loans = debts(page);
    const row = loans.getByRole("button", { name: /^Ordinateur,/ });
    await expect(row).toHaveAccessibleName(/fini en février 2027/);
    await row.click();
    const detail = loans.getByRole("group", { name: "Ordinateur" });
    await expect(detail).toContainText("2 paiements sur 4");
    await expect(detail).toContainText("Il reste 600 € à payer");
    await expect(detail.getByRole("radiogroup")).toHaveCount(0);
    await expect(
      detail.getByRole("link", { name: "Voir la ligne" }),
    ).toHaveAttribute("href", `/plan#line=${id}`);
    const { bundle } = comptesPage(await relayState(page), exampleWorld.today);
    expect(bundle.instalments[id]).toMatchObject({ paid: 60000, toPay: 60000 });
    await expectAccessible(page, "Comptes, instalment");
    await shoot(page, "instalment");
  } finally {
    await relayWrite(page, writes(true));
  }
});

test("a loan added from Comptes: its start unknown, only the payments left", async ({
  page,
}) => {
  // + Ajouter > Prêt after setup: the line starts in the current month,
  // where Pocket learnt of the loan, so no bar and no _0 paiement sur 169_
  // (pocket-components § Loan row, start month unknown). Its _Jusqu’à_
  // reaches past 10 years (30).
  try {
    await page.goto("/accounts");
    await main(page)
      .getByRole("button", { name: "Ajouter", exact: true })
      .click();
    await page.getByRole("menuitem", { name: "Un prêt", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nom").fill("Prêt immo");
    await dialog.getByLabel("Reste à payer").fill("100000");
    await dialog.getByLabel("Mensualité").fill("800");
    await dialog.getByLabel("Prélevé le").selectOption("5");
    await dialog.getByLabel("Jusqu’à").selectOption("2040-12");
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    await expect(dialog).toBeHidden();

    const row = debts(page).getByRole("button", { name: /^Prêt immo,/ });
    await row.click();
    const detail = debts(page).getByRole("group", { name: "Prêt immo" });
    await expect(detail).toContainText(
      "Dans ton plan, il s’arrête en décembre 2040.",
    );
    await expect(detail).not.toContainText(" sur 169");
    const { bundle, view } = comptesPage(
      await relayState(page),
      exampleWorld.today,
    );
    const loan = view.debts?.rows.find((item) => item.name === "Prêt immo");
    if (!loan) throw new Error("Missing Prêt immo");
    expect(loan).toMatchObject({
      level: null,
      remaining: 10000000,
      payment: 80000,
      planEnd: "2040-12",
    });
    expect(bundle.loans[loan.id]?.remainingPayments).toBe(125);
  } finally {
    // Prêt immo and its line go again.
    const state = await relayState(page);
    for (const loan of state.all("account")) {
      if (loan.name !== "Prêt immo") continue;
      for (const line of state.all("line")) {
        if (line.loanAccountId === loan.id)
          await relayRun(page, { type: "line.delete", id: line.id });
      }
      await relayRun(page, { type: "account.archive", id: loan.id });
    }
  }
});

test("empty pots, no loans and a reached target", async ({ page }) => {
  const archived = {
    pots: [] as Id[],
    accounts: [] as Id[],
    lines: [] as Id[],
  };
  const voyage = exampleIds.pots.voyage;
  const target = (await relayState(page)).get("pot", voyage)?.targetAmount;
  try {
    // A reached target: Voyage's 3 000 € lowered below what it holds.
    await relayRun(page, {
      type: "pot.patch",
      id: voyage,
      body: { targetAmount: 150000 },
    });
    await page.goto("/accounts");
    await expect(potRow(page, "Voyage")).toContainText(/objectif atteint/i);
    await expectAccessible(page, "Comptes, target reached");
    await shoot(page, "target-reached");

    // No pots, no loans: archive them for the shot, then put them back.
    const state = await relayState(page);
    for (const pot of state.all("pot")) {
      if (pot.archivedAt !== null) continue;
      await relayRun(page, { type: "pot.archive", id: pot.id });
      archived.pots.push(pot.id);
    }
    for (const loan of state.all("account")) {
      if (loan.kind !== "loan" || loan.archivedAt !== null) continue;
      await relayRun(page, { type: "account.archive", id: loan.id });
      archived.accounts.push(loan.id);
    }
    for (const line of state.all("line")) {
      if (line.name !== "Ordinateur" || line.archivedAt !== null) continue;
      await relayRun(page, { type: "line.archive", id: line.id });
      archived.lines.push(line.id);
    }
    await page.goto("/accounts");
    await expect(main(page)).toContainText("Mets de côté, projet par projet.");
    await expect(debts(page)).toHaveCount(0);
    await expect(
      main(page).getByRole("button", { name: "Créer une poche" }),
    ).toBeVisible();
    await main(page)
      .getByRole("button", { name: "Ajouter", exact: true })
      .click();
    await expect(page.getByRole("menuitem", { name: "Un prêt" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expectAccessible(page, "Comptes, empty");
    await shoot(page, "empty-pots-no-loans");
  } finally {
    for (const id of archived.pots)
      await relayRun(page, { type: "pot.unarchive", id });
    for (const id of archived.accounts)
      await relayRun(page, { type: "account.unarchive", id });
    for (const id of archived.lines)
      await relayRun(page, { type: "line.unarchive", id });
    await relayRun(page, {
      type: "pot.patch",
      id: voyage,
      body: { targetAmount: target ?? null },
    });
  }
});

test("a debit due today puts the account below zero and proposes a transfer", async ({
  page,
}) => {
  // €50 now, then the €68 electricity bill today. The deepest shortfall
  // is €178.75, so offer €200 from the first pot that covers it.
  await relayRun(page, {
    type: "account.correct",
    id: exampleIds.accounts.compteCourant,
    body: { balance: 5000 },
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/accounts");
  const screen = main(page);
  await expect(screen).toContainText("Compte courant trop juste");
  await expect(screen).toContainText("dès aujourd’hui");
  await expect(
    screen.getByRole("slider", { name: "Compte courant, jour par jour" }),
  ).toHaveAttribute("aria-valuetext", /^Aujourd’hui, 50 euros/);
  await expect(comptesLink(page, 1)).toBeVisible();
  await screen.getByRole("button", { name: /^Virer/ }).click();
  const dialog = page.getByRole("dialog", { name: "Virement" });
  await expect(amount(dialog)).toHaveValue("200");
  await expect(
    dialog.locator("select").first().locator("option:checked"),
  ).toHaveText("Poche Épargne générale");
  await expect(dialog).toContainText("Fais-le à ta banque");
  await expect(dialog).toContainText("21,25 €");
  await expectAccessible(page, "Comptes, debit due today");
});

test("dates fit on one line at 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(`/accounts#account=${exampleIds.accounts.compteCourant}`);
  const dates = section(page, "Compte courant").getByText("aujourd’hui", {
    exact: true,
  });
  await expect(dates).toHaveCount(2);
  await page.evaluate(() => document.fonts.ready);
  expect(
    await dates.evaluateAll((nodes) =>
      nodes.every(
        (node) =>
          node.getBoundingClientRect().height <=
          parseFloat(getComputedStyle(node).lineHeight) + 1,
      ),
    ),
  ).toBe(true);
});

test("forced colors keep the pocket arc bare and the day reader visible", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/accounts");
  const reader = main(page).getByRole("slider", {
    name: "Compte courant, jour par jour",
  });
  await reader.press("ArrowRight");
  await expect(reader).toBeFocused();
  await expect(reader).toHaveAttribute(
    "aria-valuetext",
    /^Prévu au 10 déc\., 1414 euros 35/,
  );
  await expect(main(page).locator(".obj-front")).toHaveCSS(
    "border-bottom-width",
    "0px",
  );
});

// WM10, then D16.17 (FC-10): at 360 the open loan's menu ends its action
// row, on one line with the other actions, inside the panel.
test("an open loan at 360 ends its action row with its menu", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/accounts");
  const loans = debts(page);
  await loans
    .getByRole("button", {
      name: "Prêt auto, reste 3240 euros à payer, fini en mars 2028",
    })
    .click();
  const detail = loans.getByRole("group", { name: "Prêt auto" });
  const actionRow = detail.locator("[data-row-menu]").locator("..");
  const row = await actionRow.boundingBox();
  const box = await detail.boundingBox();
  const remaining = await detail.getByText(/^Il reste/).boundingBox();
  const menu = await detail
    .getByRole("button", { name: "Plus d’actions pour Prêt auto" })
    .boundingBox();
  const actions = await actionRow.locator(":scope > a, :scope > button").all();
  if (!menu || !remaining || !row || !box || actions.length === 0)
    throw new Error("no loan panel");
  // Below _Il reste_, in the action row.
  expect(menu.y).toBeGreaterThanOrEqual(remaining.y + remaining.height);
  const middle = menu.y + menu.height / 2;
  for (const action of actions) {
    const a = await action.boundingBox();
    if (!a) throw new Error("no action");
    // One line: every action spans the menu's middle…
    expect(a.y).toBeLessThan(middle);
    expect(a.y + a.height).toBeGreaterThan(middle);
    // …and the menu comes last.
    expect(menu.x).toBeGreaterThanOrEqual(a.x + a.width);
  }
  // Inside the panel and the screen.
  expect(menu.x + menu.width).toBeLessThanOrEqual(box.x + box.width);
  expect(menu.x + menu.width).toBeLessThanOrEqual(360);
  const dir = shotsDir("web-money");
  if (!dir) return;
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await detail.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${dir}/loan-360-${scheme}.png` });
  }
});
