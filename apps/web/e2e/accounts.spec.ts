// Comptes on the example world (accounts.md), the clock pinned to Thursday
// 10 December 2026 (the seeded project): the seed figures, a
// 250 € expense paid from Voyage, _C’est fait_ with its undo, a pending
// edit and delete with undo, a balance correction with undo and _C’est le
// même solde_, axe on each state, and the screenshots. It has its own copy
// of the seed (e2e/world.ts), and still puts every row back.
import type { Locator, Page } from "@playwright/test";
import { createDb, schema, sql } from "@pocket/db";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import {
  expect,
  expectAccessible,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";

const SPEND_ID = "0000e2e4-0000-4000-8000-000000000001";
const REPAY_ID = "0000e2e4-0000-4000-8000-000000000002";

test.describe.configure({ mode: "serial" });

type Snapshot = {
  transactions: string[];
  pending: {
    id: string;
    amount: number;
    done_at: string | null;
    deleted_at: string | null;
    transfer_transaction_id: string | null;
  }[];
  accounts: { id: string; checked_on: string | null }[];
  pots: {
    id: string;
    target_amount: number | null;
    target_month: string | null;
  }[];
};

const db = () => createDb(String(process.env.DATABASE_URL));

async function snapshot(): Promise<Snapshot> {
  const d = db();
  try {
    return {
      transactions: (
        await d.execute<{ id: string }>(sql`select id from transactions`)
      ).map((r) => r.id),
      pending: [
        ...(await d.execute<Snapshot["pending"][number]>(
          sql`select id, amount, done_at, deleted_at, transfer_transaction_id
              from pending_transfers`,
        )),
      ],
      accounts: [
        ...(await d.execute<Snapshot["accounts"][number]>(
          sql`select id, checked_on from accounts`,
        )),
      ],
      pots: [
        ...(await d.execute<Snapshot["pots"][number]>(
          sql`select id, target_amount, target_month from pots`,
        )),
      ],
    };
  } finally {
    await d.$client.end();
  }
}

/** Puts the seed back: the rows this spec added go, the ones it changed return. */
async function restore(before: Snapshot) {
  const d = db();
  try {
    const keep = new Set(before.pending.map((p) => p.id));
    for (const row of await d.execute<{ id: string }>(
      sql`select id from pending_transfers`,
    )) {
      if (!keep.has(row.id))
        await d.execute(
          sql`delete from pending_transfers where id = ${row.id}`,
        );
    }
    for (const p of before.pending) {
      await d.execute(sql`update pending_transfers
        set amount = ${p.amount}, done_at = ${p.done_at},
            deleted_at = ${p.deleted_at},
            transfer_transaction_id = ${p.transfer_transaction_id}
        where id = ${p.id}`);
    }
    const had = new Set(before.transactions);
    for (const row of await d.execute<{ id: string }>(
      sql`select id from transactions`,
    )) {
      if (had.has(row.id)) continue;
      await d.execute(
        sql`delete from transaction_tags where transaction_id = ${row.id}`,
      );
      await d.execute(sql`delete from transactions where id = ${row.id}`);
    }
    for (const a of before.accounts) {
      await d.execute(
        sql`update accounts set checked_on = ${a.checked_on} where id = ${a.id}`,
      );
    }
    for (const p of before.pots) {
      await d.execute(sql`update pots set target_amount = ${p.target_amount},
        target_month = ${p.target_month} where id = ${p.id}`);
    }
  } finally {
    await d.$client.end();
  }
}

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

let before: Snapshot;

test.beforeAll(async () => {
  before = await snapshot();
});

test.afterAll(async () => {
  await restore(before);
});

test("the seed figures", async ({ page }) => {
  await page.goto("/accounts");
  await expect(page).toHaveTitle(/Comptes/);
  await expect(main(page)).toContainText("Soldes au 10 déc.");

  const livret = section(page, "Comptes").getByRole("link", {
    name: /^Livret A,/,
  });
  await expect(livret).toContainText("6 200,00 €");
  // Its pots nested in its item, closed by Non attribué: the parts add up
  // to 6 200,00 € (accounts.md § Android layout).
  const livretItem = section(page, "Comptes")
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: /^Livret A,/ }) });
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
    "116,68 € sur 350 € (prélevé en juillet)",
  );
  const loans = section(page, "Prêts");
  await expect(loans).toContainText("216 € par mois, fin en mars 2028");
  await expect(loans).toContainText("33 paiements sur 48");
  await expect(loans).toContainText("95 € par mois, fin en décembre 2027");
  await expect(loans).toContainText("23 paiements sur 36");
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
  await livret.click();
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

test("250 € from Voyage, C’est fait with undo, edit and delete with undo", async ({
  page,
}) => {
  const { accounts } = (await (
    await page.request.get("/api/accounts")
  ).json()) as { accounts: { id: string; name: string }[] };
  const { pots } = (await (await page.request.get("/api/pots")).json()) as {
    pots: { id: string; name: string }[];
  };
  const courant = accounts.find((a) => a.name === "Compte courant");
  const voyage = pots.find((p) => p.name === "Voyage");
  const put = await page.request.put(`/api/transactions/${SPEND_ID}`, {
    data: {
      type: "expense",
      amount: 25000,
      date: "2026-12-10",
      accountId: courant?.id,
      paidFromPotId: voyage?.id,
      pendingTransferId: REPAY_ID,
      description: "Hôtel",
    },
  });
  expect(put.ok(), await put.text()).toBe(true);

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
  const removed = await page.request.delete(`/api/transactions/${SPEND_ID}`);
  expect(removed.ok(), await removed.text()).toBe(true);
});

test("Ignorer the 180 € repay, then Annuler restores it (round 2, item 9)", async ({
  page,
}) => {
  const start = await snapshot();
  expect(
    start.pending.find(
      (p) => p.id === exampleIds.pendingTransfers.voyageBilletsDeTrain,
    )?.deleted_at,
  ).toBeNull();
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

  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(pendingRow(page, "180 €")).toBeVisible();
  await expect(potRow(page, "Voyage")).toContainText("180 € à reprendre");
  await expect(comptesLink(page, 1)).toBeVisible();
  // Restored exactly as it was before Ignorer.
  const repay = (s: Snapshot) =>
    s.pending.find(
      (p) => p.id === exampleIds.pendingTransfers.voyageBilletsDeTrain,
    );
  expect(repay(await snapshot())).toEqual(repay(start));
  await expectAccessible(page, "Comptes, ignore undone");
});

test("correct the balance, undo, and C’est le même solde", async ({ page }) => {
  await page.goto("/accounts");
  const courant = section(page, "Comptes").getByRole("link", {
    name: /^Compte courant,/,
  });
  await expect(courant).toContainText("1 482,35 €");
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

// The database seed leaves Ordinateur out (`baselineExcludes`: it would move
// every baseline figure); this test adds its line and two payments, then
// takes them out again.
test("an instalment purchase under Prêts", async ({ page }) => {
  const d = db();
  const id = exampleIds.lines.ordinateur;
  const line = exampleWorld.lines.find((l) => l.id === id);
  const payments = exampleWorld.transactions.filter((t) => t.lineId === id);
  try {
    if (line) await d.insert(schema.lines).values(line);
    if (payments.length > 0)
      await d.insert(schema.transactions).values(payments);
    await page.goto("/accounts");
    const loans = section(page, "Prêts");
    await expect(loans).toContainText("Ordinateur : 2 paiements sur 4");
    await expect(loans).toContainText("Déjà payé 600,00 €");
    await expect(loans).toContainText("Reste à payer 600 €");
    await expect(loans).toContainText("Dernier paiement en février");
    await expectAccessible(page, "Comptes, instalment");
    await shoot(page, "instalment");
  } finally {
    for (const t of payments)
      await d.execute(sql`delete from transactions where id = ${t.id}`);
    await d.execute(sql`delete from line_overrides where line_id = ${id}`);
    await d.execute(sql`delete from lines where id = ${id}`);
    await d.$client.end();
  }
});

test("a loan added from Comptes: its start unknown, only the payments left", async ({
  page,
}) => {
  // + Ajouter > Prêt after setup: the line starts in the current month,
  // where Pocket learnt of the loan, so no bar and no _0 paiement sur 169_
  // (pocket-components § Loan row, start month unknown). Its _Jusqu’à_
  // reaches past 10 years (30).
  const d = db();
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
    await expect(row).toContainText("125 paiements restants");
    await expect(row).not.toContainText(" sur 169");
  } finally {
    const loans = await d.execute<{ id: string }>(
      sql`select id from accounts where name = 'Prêt immo'`,
    );
    for (const { id } of loans) {
      const lines = await d.execute<{ id: string }>(
        sql`select id from lines where loan_account_id = ${id}`,
      );
      for (const line of lines) {
        await d.execute(
          sql`delete from transactions where line_id = ${line.id}`,
        );
        await d.execute(sql`delete from lines where id = ${line.id}`);
      }
      await d.execute(sql`delete from transactions where account_id = ${id}`);
      await d.execute(sql`delete from accounts where id = ${id}`);
    }
    await d.$client.end();
  }
});

test("empty pots, no loans and a reached target", async ({ page }) => {
  const d = db();
  const archived = {
    pots: [] as string[],
    accounts: [] as string[],
    lines: [] as string[],
  };
  try {
    // A reached target: Voyage's 3 000 € lowered below what it holds
    // (restored by afterAll).
    await d.execute(
      sql`update pots set target_amount = 150000 where name = 'Voyage'`,
    );
    await page.goto("/accounts");
    await expect(potRow(page, "Voyage")).toContainText("Objectif atteint");
    await expectAccessible(page, "Comptes, target reached");
    await shoot(page, "target-reached");

    // No pots, no loans: archive them for the shot, then put them back.
    const ids = async (query: ReturnType<typeof sql>) =>
      (await d.execute<{ id: string }>(query)).map((r) => r.id);
    archived.pots = await ids(
      sql`update pots set archived_at = now() where archived_at is null returning id`,
    );
    archived.accounts = await ids(sql`update accounts set archived_at = now()
      where kind = 'loan' and archived_at is null returning id`);
    archived.lines = await ids(sql`update lines set archived_at = now()
      where name = 'Ordinateur' and archived_at is null returning id`);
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
      await d.execute(sql`update pots set archived_at = null where id = ${id}`);
    for (const id of archived.accounts)
      await d.execute(
        sql`update accounts set archived_at = null where id = ${id}`,
      );
    for (const id of archived.lines)
      await d.execute(
        sql`update lines set archived_at = null where id = ${id}`,
      );
    await d.$client.end();
  }
});
