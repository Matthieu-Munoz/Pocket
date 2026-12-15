// The month close on the example world (month-close.md; Phase 5's gate),
// the clock pinned to Thursday 10 December 2026, on its own copy of the
// seed (the seeded project, e2e/world.ts; closing novembre again moves
// décembre's figures): the seed's closed novembre, reopened from its
// summary; closed in order, step 1 with Électricité at 71,20 €, the lines,
// _Mettre dans une poche_ Voyage, the snackbar and the banner switching to
// the transfers; reopened and closed again, keeping only the difference;
// then a 12 € expense dated 3 décembre, added after the close. Axe on each
// state, screenshots at 390 and 1280, light and dark. Décembre's close on
// 6 January is close-january.spec.ts (its own clock).
//
// The close is played on a novembre with none of its own operations (only
// its stored close, and the 12 € hors plan dated 3 décembre): the seed
// stores novembre's rows (so a late change recomputes to −12 €), and this
// file removes them first. Reopened, every bill, income and saving of
// novembre is then still to validate, and the done 126,40 € to Voyage is
// subtracted first (_Déjà mis dans la poche Voyage : 126,40 €_).
//
// On the browser's store (local-first plan, Task WM1): the relay holds the
// sealed world without novembre's rows, the transfers are counted on the
// relay, and the late 12 € comes from another device.
import type { Locator, Page } from "@playwright/test";
import { exportDataFrom, type Id, type IsoDate } from "@pocket/shared";
import {
  exampleIds,
  exampleNovembreTransactions,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import {
  dueRow,
  expectDueBody,
  expectEquation,
  expectNoSidewaysScroll,
  expectStackedRows,
  shoot,
} from "./close-kit";
import { checkByKeys, pressTo, tabTo } from "./fixtures";
import {
  expect,
  expectAccessible,
  relayState,
  runOnRelay,
  synced,
  test,
} from "./store-world";

const NOV = "/close/2026-11";

test.describe.configure({ mode: "serial" });

// The seed's novembre rows out: the scenario below starts from an empty novembre.
const novembre = new Set<string>(exampleNovembreTransactions.map((t) => t.id));
test.use({
  storeWorld: {
    ...exampleWorld,
    transactions: exampleWorld.transactions.filter((t) => !novembre.has(t.id)),
  },
});

function hero(page: Page, label = "Reste à dépenser"): Locator {
  return page
    .getByRole("heading", { name: label, exact: true })
    .locator("xpath=..");
}

/** Décembre's _Reste à dépenser_ on Home, in cents (its spoken label). */
async function heroCents(page: Page): Promise<number> {
  await page.goto("/");
  const label = await hero(page)
    .getByText(/^Reste à dépenser\s?: /)
    .textContent();
  const match = label?.match(/: (moins )?(\d+) euros?(?: (\d+))?/);
  if (!match) throw new Error(`No hero figure in ${label}`);
  const cents = Number(match[2]) * 100 + Number(match[3] ?? 0);
  return match[1] ? -cents : cents;
}

function snackbar(page: Page): Locator {
  return page.getByRole("status").filter({ hasText: /\S/ }).last();
}

const homeBanner = (page: Page) =>
  page.getByRole("region", {
    name: /est terminé|à reprendre de la poche|virements? à faire/,
  });

/** The transfers still to make, on the relay once this browser's writes are on it. */
async function pendingCount(page: Page, pocketId: Id): Promise<number> {
  // A fresh load of the close pushes what this browser wrote, then pulls.
  const since = Date.now();
  await page.goto(NOV);
  await synced(page, since);
  const { pendingTransfers } = exportDataFrom(await relayState(pocketId));
  return pendingTransfers.filter(
    (t) => t.doneAt === null && t.deletedAt === null,
  ).length;
}

const transfersText = (n: number) =>
  n === 1 ? "1 virement à faire" : `${n} virements à faire`;

/**
 * Step 1's rows (audit C6): below 600 px every row puts _Pas ce mois-ci_
 * and _Valider_ on their own line under the name, end-aligned, as on
 * Android, so the meta never wraps a word per line; from 600 px they sit at
 * the row's end, level with the name.
 */
async function expectDueRowLayouts(page: Page) {
  const rows = page
    .getByRole("region", { name: /Toujours à valider/ })
    .getByRole("listitem");
  const size = page.viewportSize();
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    for (const row of await rows.all()) {
      const name =
        (await row.getByRole("button").first().getAttribute("aria-label")) ??
        "row";
      const box = (l: Locator) =>
        l.evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect);
      const [item, meta, skip, validate] = await Promise.all([
        box(row),
        // The name column's second line.
        box(
          row.locator(":scope > span").nth(1).locator(":scope > span").nth(1),
        ),
        box(row.getByRole("button").nth(0)),
        box(row.getByRole("button").nth(1)),
      ]);
      // The meta on one line (bodyMedium: under 30 px).
      expect(meta.height, `${name}: meta at ${width}px`).toBeLessThan(30);
      if (width < 600) {
        expect(
          skip.top,
          `${name}: own line at ${width}px`,
        ).toBeGreaterThanOrEqual(meta.bottom);
        expect(validate.top).toBe(skip.top);
        expect(item.right - validate.right).toBeLessThanOrEqual(8 + 1);
      } else {
        expect(skip.top, `${name}: inline at ${width}px`).toBeLessThan(
          meta.bottom,
        );
      }
    }
  }
  if (size) await page.setViewportSize(size);
}

/** _Valider_ a due item in step 1, at its planned amount or another. */
async function validate(page: Page, name: string, amount?: string) {
  await dueRow(page, name)
    .getByRole("button", { name: /^Valider/ })
    .click();
  const dialog = page.getByRole("dialog", { name: /Valider/ });
  if (amount) await dialog.getByLabel("Montant réel").fill(amount);
  await dialog.getByRole("button", { name: "Valider" }).click();
  await expect(dialog).toBeHidden();
  await expect(snackbar(page)).toContainText(`${name} validée`);
  await expect(dueRow(page, name)).toHaveCount(0);
}

/**
 * The overflow's _Rouvrir_, then the dialog's; `keys`, from the keyboard
 * alone (WS-A7).
 */
async function reopen(page: Page, shot?: string, keys = false) {
  const more = page.getByRole("button", {
    name: "Plus d’actions pour novembre",
  });
  const item = page.getByRole("menuitem", { name: "Rouvrir" });
  if (keys) {
    await tabTo(page, more);
    await page.keyboard.press("Enter");
    await pressTo(page, item);
    await page.keyboard.press("Enter");
  } else {
    await more.click();
    await item.click();
  }
  const dialog = page.getByRole("alertdialog", { name: "Rouvrir novembre ?" });
  await expect(dialog).toContainText(
    "Tu pourras le clôturer à nouveau. Le reste du mois sera recalculé.",
  );
  if (shot) {
    await expectAccessible(page, "Close, Rouvrir novembre ?");
    await shoot(page, shot, false);
  }
  const confirm = dialog.getByRole("button", { name: "Rouvrir" });
  if (keys) {
    await tabTo(page, confirm, 5);
    await page.keyboard.press("Enter");
  } else await confirm.click();
  await expect(dialog).toBeHidden();
  const title = page.getByRole("heading", {
    level: 1,
    name: "Clôture de novembre",
  });
  await expect(title).toBeVisible();
  // The overflow is gone: focus on the steps' h1, the flag read once.
  await expect(title).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`${NOV}$`));
}

test("novembre's summary, as the seed closed it", async ({ page }) => {
  await page.goto(NOV);
  await expect(
    page.getByRole("heading", { level: 1, name: "Novembre" }),
  ).toBeVisible();
  await expect(page.getByText("Clôturé le 5 déc.")).toBeVisible();
  // The seed's 12 € dated 3 décembre, added on 8 décembre.
  await expect(page.getByText("Modifié après clôture : −12 €")).toBeVisible();
  await expect(
    page.getByText("Reste du mois de novembre : 126 euros 40."),
  ).toBeAttached();
  await expect(page.getByText("Mis dans la poche Voyage")).toBeVisible();
  // Step 3's block (C1): the month's one big figure, amount.display.
  const figure = page.locator(".text-amount-display");
  await expect(figure).toHaveText("126,40 €");
  expect(
    await figure.evaluate((el) =>
      Number.parseFloat(getComputedStyle(el).fontSize),
    ),
  ).toBeGreaterThanOrEqual(36);
  const table = page.getByRole("table");
  for (const header of ["Ligne", "Réel", "Prévu", "Différence"]) {
    await expect(
      table.getByRole("columnheader", { name: header }),
    ).toBeVisible();
  }
  await expect(
    table.getByRole("row").filter({ hasText: "Électricité" }),
  ).toContainText("3,20 € de plus que prévu");
  await expect(
    table.getByRole("row").filter({ hasText: "Cadeaux" }),
  ).toContainText("30 € reportés sur décembre");
  // Hors plan reads like the kinds (C3).
  await expect(
    table.getByRole("row").filter({ hasText: "Hors plan" }),
  ).toContainText("rien de prévu");
  await expectEquation(
    page,
    [
      ["Revenus", "2 580,00 €"],
      ["Dépenses à date fixe", "− 1 191,68 €"],
      ["Dépenses au fil du mois", "− 390,70 €"],
      ["Épargne", "− 329,17 €"],
      ["Hors plan", "− 512,05 €"],
      ["Reporté sur décembre", "− 30,00 €"],
      ["Reste du mois", "126,40 €"],
    ],
    "Revenus 2580 euros, moins dépenses à date fixe 1191 euros 68, moins dépenses au fil du mois 390 euros 70, moins épargne 329 euros 17, moins hors plan 512 euros 05, moins reporté sur décembre 30 euros, reste du mois 126 euros 40.",
  );
  await expectStackedRows(page, "Électricité", "3,20 € de plus que prévu");
  await expectAccessible(page, "Close, novembre's summary");
  await expectNoSidewaysScroll(page);
  await shoot(page, "summary-seed");

  // Home on novembre: _Voir la clôture_ leads here.
  await page.goto("/?month=2026-11");
  await hero(page, "Reste du mois")
    .getByRole("link", { name: "Voir la clôture" })
    .click();
  await expect(page).toHaveURL(new RegExp(`${NOV}$`));
});

/**
 * Activity on _Ajoutée après clôture_ (wave 5d, decision 1): the set chip,
 * the summary row and the seed's one late operation, the 12 € hors plan.
 */
async function expectAfterClose(page: Page) {
  await expect(page).toHaveURL(/\/activity\?month=2026-11&afterClose=1$/);
  await expect(
    page.getByRole("button", { name: "Ajoutée après clôture" }).first(),
  ).toBeVisible();
  await expect(page.getByText(/^1 opération, 12,00\s€/)).toBeVisible();
  await expect(page.getByText("12,00 €").first()).toBeVisible();
}

test("Modifié après clôture opens Activity on the operations added after the close", async ({
  page,
}) => {
  // From the summary's line.
  await page.goto(NOV);
  await page
    .getByRole("link", { name: "Modifié après clôture : −12 €" })
    .click();
  await expectAfterClose(page);
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    await expectAccessible(page, `Activity, Ajoutée après clôture at ${width}`);
  }
  // The chips scroll in their own row; the page itself never sideways.
  await page.setViewportSize({ width: 375, height: 812 });
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await shoot(page, "activity-after-close");

  // Removing the chip leaves novembre's month view.
  await page
    .getByRole("button", { name: /Retirer|Effacer|Supprimer/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/activity\?month=2026-11$/);

  // From the month strip's line, on Activity and on Plan.
  await page
    .getByRole("link", { name: "Modifié après clôture : −12 €" })
    .click();
  await expectAfterClose(page);
  await page.goto("/plan?month=2026-11");
  await page
    .getByRole("link", { name: "Modifié après clôture : −12 €" })
    .click();
  await expectAfterClose(page);

  // From Home's hero on novembre.
  await page.goto("/?month=2026-11");
  await hero(page, "Reste du mois")
    .getByRole("link", { name: /Modifié après clôture/ })
    .click();
  await expectAfterClose(page);
});

test("reopen novembre: the steps, Home's banner and Clôturer novembre", async ({
  page,
}) => {
  await page.goto(NOV);
  await reopen(page, "reopen-dialog");

  await expect(page.getByText("5 nov. → 4 déc.")).toBeVisible();
  await expect(
    page.getByRole("heading", {
      level: 2,
      name: "Étape 1 sur 3 : Toujours à valider",
    }),
  ).toBeVisible();
  await expect(dueRow(page, "Électricité")).toContainText(
    "Prévu le 10, à valider",
  );
  await expectDueBody(page);
  await expect(
    page.getByText("Déjà mis dans la poche Voyage : 126,40 €"),
  ).toBeVisible();
  await expectAccessible(page, "Close, novembre reopened");
  await expectDueRowLayouts(page);

  // Home: _Novembre est terminé_ (priority 2) leads to the close.
  await page.goto("/");
  const banner = homeBanner(page);
  await expect(banner).toContainText("Novembre est terminé");
  await expect(banner).toContainText("Clôture-le en 10 secondes.");
  await expectAccessible(page, "Home, Novembre est terminé");
  await shoot(page, "home-banner-close", false);
  await banner.getByRole("link", { name: /Clôturer/ }).click();
  await expect(page).toHaveURL(new RegExp(`${NOV}$`));

  // On novembre itself, the hero's _Clôturer novembre_.
  await page.goto("/?month=2026-11");
  await expect(
    page.getByRole("link", { name: "Clôturer novembre" }),
  ).toHaveAttribute("href", NOV);
});

test("close novembre: Électricité at 71,20 €, the lines, Mettre dans une poche Voyage", async ({
  page,
  store,
}) => {
  const pending = await pendingCount(page, store.pocketId);
  // Opened from Home on novembre: the close returns there (decision 5).
  await page.goto("/?month=2026-11");
  await page.getByRole("link", { name: "Clôturer novembre" }).click();
  await expect(page).toHaveURL(new RegExp(`${NOV}$`));
  const due = await expectDueBody(page);
  await validate(page, "Salaire");
  await validate(page, "Titres-restaurant");
  await validate(page, "Électricité", "71,20");
  expect(await expectDueBody(page)).toBe(due - 3);

  const table = page.getByRole("table");
  await expect(
    table.getByRole("row").filter({ hasText: "Revenus" }).first(),
  ).toContainText("2 580,00 €");
  const electricite = table.getByRole("row").filter({ hasText: "Électricité" });
  await expect(electricite).toContainText("71,20 €");
  await expect(electricite).toContainText("68 €");
  await expect(electricite).toContainText("3,20 € de plus que prévu");
  const coiffeur = table.getByRole("row").filter({ hasText: "Coiffeur" });
  await expect(coiffeur).toContainText("Rien dépensé");
  // Nothing spent reads 0,00 € (wave 5d, decision 6).
  await expect(coiffeur).toContainText("0,00 €");
  // Nothing spent on Cadeaux: its 120 € roll over.
  await expect(
    table.getByRole("row").filter({ hasText: "Cadeaux" }),
  ).toContainText("120 € reportés sur décembre");
  await expect(
    table.getByRole("row").filter({ hasText: "Hors plan" }),
  ).toContainText("12,00 €");

  // 2 580 − 71,20 − 12 = 2 496,80 € on 4 décembre, − 120 € for Cadeaux.
  await expect(
    page.getByText("Reste du mois de novembre : 2376 euros 80."),
  ).toBeAttached();
  await expect(
    page.getByText(
      "2 496,80 € restaient le 4 décembre, moins 120 € reportés sur Cadeaux.",
    ),
  ).toBeVisible();
  // 126,40 € already went to Voyage: only the rest is chosen.
  const choice = page.getByRole("radiogroup", {
    name: "Que faire des 2 250,40 € ?",
  });
  await expect(choice).toBeVisible();
  await expect(choice.getByRole("radio", { checked: true })).toHaveCount(0);
  await expectAccessible(page, "Close, novembre's steps");
  await expectNoSidewaysScroll(page);
  await shoot(page, "steps");

  // No choice: the error on the group, focus on it.
  const closeButton = page.getByRole("button", { name: "Clôturer novembre" });
  await closeButton.click();
  await expect(choice).toContainText("Choisis quoi faire du reste");
  await expect(
    choice.getByRole("radio", { name: /Mettre dans une poche/ }),
  ).toBeFocused();
  await expectAccessible(page, "Close, Choisis quoi faire du reste");

  // Keyboard: the radio group takes the arrows, the pot select follows.
  await page.keyboard.press("Space");
  await expect(
    choice.getByRole("radio", { name: /Mettre dans une poche/ }),
  ).toBeChecked();
  await expect(choice).not.toContainText("Choisis quoi faire du reste");
  await expect(choice).toContainText(
    "Un virement à faire du compte courant vers la poche.",
  );
  await expect(choice.getByRole("combobox", { name: "Poche" })).toContainText(
    "Voyage",
  );
  await expectAccessible(page, "Close, Mettre dans une poche");
  await shoot(page, "choice-pot");

  await closeButton.click();
  await expect(snackbar(page)).toContainText(
    "Novembre clôturé. Virement à faire : 2 250,40 €.",
  );
  await expect(page).toHaveURL(/\/\?month=2026-11$/);
  await expect(
    hero(page, "Reste du mois").getByRole("link", { name: "Voir la clôture" }),
  ).toBeVisible();
  // The close replaced its own entry: Back never lands on its steps.
  await page.goBack();
  await expect(page).not.toHaveURL(/\/close\//);
  await page.goto("/");
  // The close banner is gone; the transfers' one takes its place.
  await expect(homeBanner(page)).toContainText(transfersText(pending + 1));
  await expect(homeBanner(page)).not.toContainText("est terminé");
  await expectAccessible(page, "Home, after the close");

  await page.goto(NOV);
  await expect(
    page.getByRole("heading", { level: 1, name: "Novembre" }),
  ).toBeVisible();
  // Dated by the server's clock, not the pinned day.
  await expect(page.getByText(/^Clôturé le \d+ \S+\.$/)).toBeVisible();
  await expect(page.getByText(/Modifié après clôture/)).toHaveCount(0);
  await expect(
    page.getByText("Reste du mois de novembre : 2376 euros 80."),
  ).toBeAttached();
  await expect(page.getByText("Mis dans la poche Voyage")).toBeVisible();
  await expectAccessible(page, "Close, novembre closed again");
});

// Keyboard only (WS-A7): reopened, stepped through and closed again
// without a click.
test("reopen and close again: the undone transfer goes, only the difference is chosen", async ({
  page,
  store,
}) => {
  const pending = await pendingCount(page, store.pocketId);
  const before = await heroCents(page);

  await page.goto(NOV);
  await reopen(page, undefined, true);
  // The close's undone 2 250,40 € to Voyage is removed; the done 126,40 € stays.
  expect(await pendingCount(page, store.pocketId)).toBe(pending - 1);
  await expect(
    page.getByText("Déjà mis dans la poche Voyage : 126,40 €"),
  ).toBeVisible();
  // The close's skips are undone: what wasn't validated is back in step 1.
  await expect(dueRow(page, "Loyer")).toBeVisible();
  await expect(dueRow(page, "Électricité")).toHaveCount(0);
  await expectDueBody(page);

  // Compact: one step at a time, Continuer and the back arrow.
  await page.setViewportSize({ width: 375, height: 812 });
  const lines = page.getByRole("heading", {
    level: 2,
    name: "Étape 2 sur 3 : Lignes",
  });
  const due = page.getByRole("heading", {
    level: 2,
    name: "Étape 1 sur 3 : Toujours à valider",
  });
  await expect(due).toBeVisible();
  await expect(lines).toBeHidden();
  const next = page
    .getByRole("button", { name: "Continuer" })
    .filter({ visible: true });
  await tabTo(page, next);
  await page.keyboard.press("Enter");
  await expect(lines).toBeVisible();
  await expect(lines).toBeFocused();
  await expect(due).toBeHidden();
  await expect(page.getByText("Étape 2 sur 3", { exact: true })).toBeVisible();
  await expectAccessible(page, "Close, compact step 2");
  await tabTo(page, next);
  await page.keyboard.press("Enter");
  const leftover = page.getByRole("heading", {
    level: 2,
    name: "Étape 3 sur 3 : Reste du mois",
  });
  await expect(leftover).toBeFocused();
  await tabTo(page, page.getByRole("button", { name: "Retour" }));
  await page.keyboard.press("Enter");
  // Each step's heading takes the focus a frame after the step shows: a key
  // pressed before that would land on the heading.
  await expect(lines).toBeFocused();
  await tabTo(page, next);
  await page.keyboard.press("Enter");
  await expect(leftover).toBeFocused();

  const choice = page.getByRole("radiogroup", {
    name: "Que faire des 2 250,40 € ?",
  });
  await checkByKeys(
    page,
    choice,
    choice.getByRole("radio", { name: /Garder pour décembre/ }),
  );
  await expect(choice).toContainText(
    "2 250,40 € de plus à dépenser en décembre.",
  );
  await expectAccessible(page, "Close, compact step 3, Garder pour décembre");
  await shoot(page, "choice-carry", false);
  await page.setViewportSize({ width: 1280, height: 900 });

  // _Pas ce mois-ci_ on every item left (the close skips them anyway): the
  // last one takes step 1 away, and focus goes to the Lignes heading.
  const dueItems = page
    .getByRole("region", { name: /Toujours à valider/ })
    .getByRole("listitem");
  for (let n = await dueItems.count(); n > 0; n--) {
    await tabTo(
      page,
      dueItems.first().getByRole("button", { name: /^Pas ce mois-ci/ }),
    );
    await page.keyboard.press("Enter");
    await expect(dueItems).toHaveCount(n - 1);
  }
  await expect(
    page.getByRole("heading", { level: 2, name: "Étape 1 sur 2 : Lignes" }),
  ).toBeFocused();

  await tabTo(page, page.getByRole("button", { name: "Clôturer novembre" }));
  await page.keyboard.press("Enter");
  await expect(snackbar(page)).toContainText("Novembre clôturé");
  await expect(snackbar(page)).not.toContainText("Virement");
  await expect(page).toHaveURL(/\/$/);
  expect(await pendingCount(page, store.pocketId)).toBe(pending - 1);
  // Kept for décembre: Reste à dépenser rises by the difference.
  expect(await heroCents(page)).toBe(before + 225040);

  await page.goto(NOV);
  await expect(
    page.getByText("Gardé pour décembre : 2 250,40 €"),
  ).toBeVisible();
});

test("a 12 € expense dated 3 décembre, added after the close", async ({
  page,
  store,
}) => {
  const before = await heroCents(page);
  // Added on another device.
  await runOnRelay(
    store.pocketId,
    {
      type: "transaction.upsert",
      id: "0000e2e0-0000-4000-8000-0000000000c1" as Id,
      body: {
        type: "expense",
        amount: 1200,
        date: "2026-12-03",
        accountId: exampleIds.accounts.compteCourant,
        description: "Oubli",
      },
    },
    "2026-12-10" as IsoDate,
  );

  await page.goto(NOV);
  await expect(page.getByText("Modifié après clôture : −12 €")).toBeVisible();
  // The stored close doesn't change.
  await expect(
    page.getByText("Reste du mois de novembre : 2376 euros 80."),
  ).toBeAttached();
  await expectAccessible(page, "Close, Modifié après clôture");
  await shoot(page, "summary-late-change");

  // Carried into décembre: its Reste à dépenser moves by −12 €.
  expect(await heroCents(page)).toBe(before - 1200);
});
