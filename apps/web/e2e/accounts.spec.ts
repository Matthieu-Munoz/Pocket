// Comptes on the example world (accounts.md), the clock pinned to Thursday
// 10 December 2026 (the seeded project): the seed figures, a
// 250 € expense paid from Voyage, _C’est fait_ with its undo, a pending
// edit and delete with undo, a balance correction with undo and _C’est le
// même solde_, axe on each state, and the screenshots. It has its own copy
// of the seed (e2e/world.ts, the world's Pocket in the relay), and still
// puts every row back. Rows it reads or writes itself go through the relay
// (relay.ts), as another device's.
import type { Locator, Page } from "@playwright/test";
import type { Id, IsoDate, LocalState, RecordWrite } from "@pocket/shared";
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

/** 375 and 1280, light and dark (the plan's Task WA3). */
async function shoot(page: Page, name: string) {
  const dir = shotsDir("p4-web-accounts");
  if (!dir) {
    await page.mouse.move(0, 0);
    return skipShots(page, { width: 1280, height: 900 });
  }
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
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

/** A pot's row, nested under its account in _Comptes_ (accounts.md, A1). */
function potRow(page: Page, name: string): Locator {
  return section(page, "Comptes").getByRole("link", {
    name: new RegExp(`^Poche ${name}, dans `),
  });
}

function pendingRow(page: Page, amount: string): Locator {
  return section(page, "Virements à faire")
    .getByRole("listitem")
    .filter({ hasText: amount });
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

test("the seed figures", async ({ page }) => {
  await page.goto("/accounts");
  await expect(page).toHaveTitle(/Comptes/);
  await expect(main(page)).toContainText("Soldes au 10 déc.");

  // Its pots nested in its item, closed by Non attribué: the parts add up
  // to 6 200,00 € (accounts.md § Android layout).
  const livretItem = section(page, "Comptes")
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: /^Livret A,/ }) });
  // The row's link is named by its sentence; its balance shows beside it.
  await expect(livretItem).toContainText("6 200,00 €");
  const parts = livretItem.getByRole("list").getByRole("listitem");
  await expect(parts).toHaveCount(4);
  await expect(parts.nth(0)).toContainText("Voyage");
  await expect(parts.nth(1)).toContainText("4 080,00 €");
  await expect(parts.nth(2)).toContainText("116,68 €");
  await expect(parts.nth(3)).toContainText("Non attribué");
  await expect(parts.nth(3)).toContainText("203,32 €");
  await expect(section(page, "Poches")).toHaveCount(0);
  await expect(potRow(page, "Voyage")).toContainText("1 800,00 €");
  await expect(potRow(page, "Voyage")).toContainText("180 € à reprendre");
  await expect(potRow(page, "Voyage")).toContainText(
    "200 € par mois, à ce rythme 2 820 € en juin",
  );
  await expect(potRow(page, "Provision assurance auto")).toContainText(
    "116,68 € sur 350 € (objectif juillet)",
  );
  const loans = section(page, "Prêts");
  await expect(loans).toContainText("216 € par mois");
  await expect(loans).toContainText("Encore 15 paiements, jusqu’en mars 2028");
  await expect(loans).toContainText("95 € par mois");
  await expect(loans).toContainText(
    "Encore 13 paiements, jusqu’en décembre 2027",
  );
  await expect(loans).not.toContainText("fin en mars 2028");
  const row = pendingRow(page, "180 €");
  // Round 2, item 9: the direction as title, why and since when.
  await expect(row).toContainText("Poche Voyage vers Compte courant");
  await expect(row).toContainText(
    "Pour Billets de train, payé avec la poche · depuis le 1er déc.",
  );
  await expect(
    section(page, "Virements à faire").getByRole("list"),
  ).toBeVisible();
  await expect(comptesLink(page, 1)).toBeVisible();
  await expectAccessible(page, "Comptes, seed");
  await shoot(page, "comptes");

  // At 375 the rows' names wrap and nothing, not even a hidden tooltip,
  // widens the page past the window.
  await page.setViewportSize({ width: 375, height: 812 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await expect(
    section(page, "Comptes").getByRole("link", {
      name: /^Carte titres-restaurant,/,
    }),
  ).toContainText("Carte titres-restaurant");
  await page.setViewportSize({ width: 1280, height: 900 });

  // _+ Ajouter ▾_: a labelled menu button, not a second _Ajouter une dépense_.
  const add = main(page).getByRole("button", { name: "Ajouter", exact: true });
  await expect(add).toHaveAttribute("aria-haspopup", "menu");
  await expect(add).toContainText("Ajouter");

  // An account row's own menu, from the keyboard: Corriger le solde opens
  // the detail's dialog for that account (pocket-components § Account row).
  const rowMenu = main(page).getByRole("button", {
    name: "Plus d’actions pour Carte titres-restaurant",
  });
  await rowMenu.focus();
  await page.keyboard.press("Enter");
  const correct = page.getByRole("menuitem", { name: "Corriger le solde" });
  await expect(correct).toBeFocused();
  await expect(
    page.getByRole("menuitem", { name: "Archiver", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Enter");
  const correcting = page.getByRole("dialog");
  await expect(correcting).toContainText("Carte titres-restaurant");
  await page.keyboard.press("Escape");
  await expect(correcting).toBeHidden();

  // Livret A's detail: what the pots hold and the rest.
  await section(page, "Comptes")
    .getByRole("link", { name: /^Livret A,/ })
    .click();
  await expect(page).toHaveURL(/\/accounts\/[0-9a-f-]+$/);
  const inside = main(page).getByRole("region", { name: "Dans ce compte" });
  await expect(inside).toContainText("Non attribué");
  await expect(inside).toContainText("203,32 €");
  // Each transfer says what it was (accounts.md § Account detail).
  const history = main(page).getByRole("region", { name: "Historique" });
  await expect(history).toContainText("reste de novembre");
  await expect(history).toContainText("Voyage");
  await expect(history).toContainText("Épargne générale");
  await expectAccessible(page, "Livret A");
  await shoot(page, "account");

  // Voyage's detail: the pace facts.
  await page.goto("/accounts");
  await potRow(page, "Voyage").click();
  await expect(page).toHaveURL(/\/accounts\/pots\//);
  await expect(main(page)).toContainText(
    "Pour juin, il faudrait 230 € par mois",
  );
  await expect(
    main(page).getByRole("link", { name: "Changer l’épargne" }),
  ).toBeVisible();
  // A2: the transfer to make shows once in the detail, as accounts.md
  // draws it, with no link back to the same row.
  await expect(
    main(page).getByRole("link", { name: "Voir le virement à faire" }),
  ).toHaveCount(0);
  await expectAccessible(page, "Voyage");
  await shoot(page, "pot");

  // Prêt auto's detail.
  await page.goto("/accounts");
  await section(page, "Prêts")
    .getByRole("link", { name: /^Prêt auto,/ })
    .click();
  await expect(page).toHaveURL(/\/accounts\/loans\//);
  await expect(main(page)).toContainText("Mensualité");
  await expect(main(page)).toContainText("15 paiements");
  await expect(
    main(page).getByRole("region", { name: "Paiements" }),
  ).toContainText("Compte courant, automatique");
  await expectAccessible(page, "Prêt auto");
  await shoot(page, "loan");
});

// Owner round 3, Task U1. Novembre is closed in the example world: décembre
// keeps its first day.
test("the voucher card gets its own début du mois, then the budget's again", async ({
  page,
}) => {
  await page.goto("/accounts");
  await section(page, "Comptes")
    .getByRole("link", { name: /^Carte titres-restaurant,/ })
    .click();
  await expect(page).toHaveURL(/\/accounts\/[0-9a-f-]+$/);
  const edit = async () => {
    await main(page)
      .getByRole("button", {
        name: "Plus d’actions pour Carte titres-restaurant",
      })
      .last()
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

test("250 € from Voyage, C’est fait with undo, edit and delete with undo", async ({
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

  await page.goto("/accounts");
  await expect(potRow(page, "Voyage")).toContainText("430 € à reprendre");
  await expect(comptesLink(page, 2)).toBeVisible();

  // C’est fait on Billets de train: Voyage pays it back to the account.
  await pendingRow(page, "180 €")
    .getByRole("button", { name: "C’est fait" })
    .click();
  await expect(snackbar(page)).toContainText("Virement noté");
  await expect(potRow(page, "Voyage")).toContainText("1 620,00 €");
  await expect(potRow(page, "Voyage")).toContainText("250 € à reprendre");
  await expect(comptesLink(page, 1)).toBeVisible();
  await expectAccessible(page, "Comptes, C’est fait");
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(potRow(page, "Voyage")).toContainText("1 800,00 €");
  await expect(potRow(page, "Voyage")).toContainText("430 € à reprendre");
  await expect(pendingRow(page, "180 €")).toBeVisible();

  // Edit the 250 € transfer's amount.
  await pendingRow(page, "250 €").getByRole("button").first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Hôtel");
  await expectAccessible(page, "Pending transfer dialog");
  await dialog.getByLabel("Montant").fill("200");
  await dialog.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialog).toBeHidden();
  await expect(pendingRow(page, "200 €")).toBeVisible();
  await expect(potRow(page, "Voyage")).toContainText("380 € à reprendre");

  // Delete it, then undo.
  await pendingRow(page, "200 €").getByRole("button").first().click();
  await expect(dialog).toContainText("La dépense comptera dans le budget");
  await dialog.getByRole("button", { name: "Supprimer" }).click();
  await expect(snackbar(page)).toContainText("Virement supprimé");
  await expect(potRow(page, "Voyage")).toContainText("180 € à reprendre");
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(pendingRow(page, "200 €")).toBeVisible();
  await expect(potRow(page, "Voyage")).toContainText("380 € à reprendre");
  await expectAccessible(page, "Comptes, two pending");
  await shoot(page, "pending-two");

  // The expense goes: its transfer with it.
  await relayRun(page, { type: "transaction.delete", id: SPEND_ID as Id });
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
  const row = pendingRow(page, "180 €");
  await expect(row).toBeVisible();
  await expect(potRow(page, "Voyage")).toContainText("180 € à reprendre");
  await expect(comptesLink(page, 1)).toBeVisible();

  // Two real buttons: Ignorer then C’est fait.
  await row.getByRole("button", { name: "Ignorer" }).click();
  await expect(snackbar(page)).toContainText(
    "Virement ignoré. Billets de train compte dans novembre.",
  );
  await expect(section(page, "Virements à faire")).toHaveCount(0);
  await expect(potRow(page, "Voyage")).not.toContainText("à reprendre");
  await expectAccessible(page, "Comptes, ignored");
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
  await expect(pendingRow(page, "180 €")).toBeVisible();
  await expect(potRow(page, "Voyage")).toContainText("180 € à reprendre");
  await expect(comptesLink(page, 1)).toBeVisible();
  await expect(page.locator("[data-badge]:visible").first()).toHaveAttribute(
    "data-entered",
    "true",
  );
  // Restored exactly as it was before Ignorer.
  expect(repay(await relayState(page))).toEqual(start);
  await expectAccessible(page, "Comptes, ignore undone");
});

test("correct the balance, undo, and C’est le même solde", async ({ page }) => {
  await page.goto("/accounts");
  const courant = section(page, "Comptes").getByRole("link", {
    name: /^Compte courant,/,
  });
  await expect(section(page, "Comptes")).toContainText("1 482,35 €");
  await courant.click();
  await expect(page).toHaveURL(/\/accounts\/[0-9a-f-]+$/);

  await main(page).getByRole("button", { name: "Corriger le solde" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Solde affiché par ta banque").fill("1469,95");
  await expect(dialog).toContainText("Ajustement de −12,40 €");
  await expectAccessible(page, "Correct balance");
  await dialog.getByRole("button", { name: "Corriger le solde" }).click();
  await expect(snackbar(page)).toContainText(
    "Solde corrigé : ajustement de −12,40 €",
  );
  const detail = main(page).getByRole("article");
  await expect(detail).toContainText("1 469,95 €");
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(detail).not.toContainText("1 469,95 €");
  await expect(detail).toContainText("1 482,35 €");

  await main(page).getByRole("button", { name: "Corriger le solde" }).click();
  await dialog.getByLabel("Solde affiché par ta banque").fill("1482,35");
  await dialog.getByRole("button", { name: "C’est le même solde" }).click();
  await expect(dialog).toBeHidden();
  await expect(main(page)).toContainText("Vérifié le 10 déc.");
  await expectAccessible(page, "Compte courant, checked");
});

// Keyboard only (WS-A7): an account, a pot, then _Corriger le solde_,
// never a click.
test("keyboard only: Compte courant, the Voyage pot, then Corriger le solde", async ({
  page,
}) => {
  await page.goto("/accounts");
  const courant = section(page, "Comptes").getByRole("link", {
    name: /^Compte courant,/,
  });
  await expect(section(page, "Comptes")).toContainText("1 482,35 €");

  // A pot: its page, then back to Comptes.
  await tabTo(page, potRow(page, "Voyage"));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/accounts\/pots\//);
  await expect(
    main(page).getByRole("heading", { name: "Voyage", exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(courant).toBeVisible();

  // An account: its page, then its balance corrected.
  await tabTo(page, courant);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/accounts\/[0-9a-f-]+$/);
  await tabTo(
    page,
    main(page).getByRole("button", { name: "Corriger le solde" }),
  );
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await tabTo(page, dialog.getByLabel("Solde affiché par ta banque"), 10);
  await page.keyboard.type("1469,95");
  await tabTo(
    page,
    dialog.getByRole("button", { name: "Corriger le solde" }),
    10,
  );
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(main(page).getByRole("article")).toContainText("1 469,95 €");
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
    const loans = section(page, "Prêts");
    await expect(loans).toContainText("Ordinateur : 2 paiements sur 4");
    await expect(loans).toContainText("Déjà payé 600,00 €");
    await expect(loans).toContainText("Reste à payer 600 €");
    await expect(loans).toContainText("Dernier paiement en février");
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
    await page.getByRole("menuitem", { name: "Prêt", exact: true }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Nom").fill("Prêt immo");
    await dialog.getByLabel("Reste à payer").fill("100000");
    await dialog.getByLabel("Mensualité").fill("800");
    await dialog.getByLabel("Prélevé le").selectOption("5");
    await dialog.getByLabel("Jusqu’à").selectOption("2040-12");
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    await expect(dialog).toBeHidden();
    const row = section(page, "Prêts")
      .getByRole("link")
      .filter({ hasText: "Prêt immo" });
    await expect(row).toContainText(
      "Encore 125 paiements, jusqu’en décembre 2040",
    );
    await expect(row).not.toContainText(" sur 169");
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
    await expect(potRow(page, "Voyage")).toContainText("Objectif atteint");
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
    await expect(main(page)).toContainText("Pas encore de poche");
    await expect(section(page, "Prêts")).toHaveCount(0);
    await page
      .getByRole("button", { name: "Plus d’actions", exact: true })
      .click();
    await expect(
      page.getByRole("menuitem", { name: "Ajouter un prêt" }),
    ).toBeVisible();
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
