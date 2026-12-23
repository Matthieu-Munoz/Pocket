// Clôture as locked (month-close.md § As locked; D14) on the example
// world, the clock pinned to Thursday 10 December 2026, on its own copy of
// the seed (the seeded project, e2e/world.ts; closing novembre again moves
// décembre's figures): the seed's closed novembre as one pocket, closed
// with its yellow stroke, the money in Voyage and Novembre en détail;
// reopened from its menu; the bills' slip, the leftover's slip with no
// choice made in advance, shared between Voyage and décembre by 10 €, the
// pocket closing with the stroke and the transfer's _C’est fait_; reopened
// and closed again from the keyboard into décembre; then a 12 € expense
// dated 3 décembre added after the close, one line under the sum. Axe on
// each state, no sideways scroll at 375 and 188 px, screenshots at 320,
// 360, 390 and 1440, light and dark.
//
// The close is played on a novembre with none of its own operations (only
// its stored close, and the 12 € hors plan dated 3 décembre): the seed
// stores novembre's rows, and this file removes them first. Reopened,
// every bill, income and saving of novembre is then still to confirm.
//
// On the browser's store (local-first plan, Task WM1): the relay holds the
// sealed world without novembre's rows, the transfers are counted on the
// relay, and the late 12 € comes from another device.
import type { Locator, Page } from "@playwright/test";
import type { Id, IsoDate } from "@pocket/shared";
import {
  exampleIds,
  exampleNovembreTransactions,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import {
  expectDropped,
  expectNoSidewaysScroll,
  shoot,
  watchDrop,
} from "./close-kit";
import { forecastCents } from "./figures";
import { homePocket, pressTo, slipInFront, tabTo } from "./fixtures";
import { expect, expectAccessible, runOnRelay, test } from "./store-world";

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

async function decemberForecast(page: Page): Promise<number> {
  await page.goto("/");
  return forecastCents(page);
}

function snackbar(page: Page): Locator {
  return page.getByRole("status").filter({ hasText: /\S/ }).last();
}

const lock = (page: Page) => page.locator("[data-plan-detail]");
const pocket = (page: Page) => page.locator(".cl-pk");
const front = (page: Page) => page.locator(".cl-pk [data-slip-front]");

/**
 * The menu's _Rouvrir novembre_, then the dialog's _Rouvrir_; `keys`, from
 * the keyboard alone (WS-A7).
 */
async function reopen(page: Page, shot?: string, keys = false) {
  const more = page.getByRole("button", {
    name: "Plus d’actions pour novembre",
  });
  const item = page.getByRole("menuitem", { name: "Rouvrir novembre" });
  if (keys) {
    await tabTo(page, more);
    await page.keyboard.press("Enter");
    await pressTo(page, item);
    await page.keyboard.press("Enter");
  } else {
    await more.click();
    await item.click();
  }
  const dialog = page.getByRole("alertdialog", { name: /^Rouvrir novembre/ });
  await expect(dialog).toContainText("recalculé");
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
    name: "Clôturer novembre",
  });
  await expect(title).toBeVisible();
  await expect(title).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`${NOV}(\\?reopened=1)?$`));
}

/** The bills' slip: every one ticked, one button for all. */
async function confirmBills(page: Page) {
  await expect(
    front(page).getByRole("heading", { level: 2, name: /^Tu as bien payé ça/ }),
  ).toBeVisible();
  await expect(front(page)).toContainText("Décoche ce qui n’est pas passé");
  await front(page)
    .getByRole("button", { name: /^Valider les \d+$/ })
    .click();
  await expect(
    front(page).getByRole("heading", { level: 2, name: /^Où vont les / }),
  ).toBeVisible();
}

test.describe("complete November ledger", () => {
  const full = {
    ...exampleWorld,
    transactions: [
      ...exampleWorld.transactions.filter((t) => !novembre.has(t.id)),
      ...exampleNovembreTransactions,
    ],
  };
  test.use({ pocket: "test", storeWorld: full, seed: full });
  test("a complete reopened month is directly reachable from the Home pocket", async ({
    page,
  }) => {
    await page.goto(NOV);
    await reopen(page);
    // Home: the slip _Novembre est terminé_ leads to the close.
    await page.goto("/");
    const slip = await slipInFront(page, "Novembre est terminé");
    await slip.getByRole("button", { name: "Clôturer novembre" }).click();
    await expect(page).toHaveURL(new RegExp(`${NOV}$`));
  });
  test("novembre closed by the seed: the pocket shut, Voyage, the detail as one sum", async ({
    page,
  }) => {
    await page.goto(NOV);
    await expect(
      page.getByRole("heading", { level: 1, name: "Novembre" }),
    ).toBeVisible();
    await expect(lock(page).getByText(/^Clôturé le 5 décembre$/)).toBeVisible();
    await expect(pocket(page)).toHaveAttribute("data-shut", "done");
    await expect(pocket(page)).toContainText("Reste de novembre");
    await expect(pocket(page)).toContainText("126,40 €");
    await expect(pocket(page)).toContainText("Mis dans ta poche Voyage");
    // Plan's bar with what really happened, said once.
    await expect(
      pocket(page).getByRole("img", { name: /, sur 2 580 € de revenus$/ }),
    ).toBeAttached();
    const detail = page.locator("details");
    await expect(lock(page).getByText("Novembre en détail")).toBeVisible();
    await expect(detail.filter({ hasText: "Revenus" })).toContainText(
      "2 580 €",
    );
    await expect(detail.filter({ hasText: "Hors plan" })).toContainText(
      "512,05 €",
    );
    const purchases = detail.filter({ hasText: "Hors plan" });
    await purchases.locator("summary").click();
    const items = purchases.getByRole("listitem");
    await expect(items).toHaveCount(6);
    for (const [i, amount] of [
      "200 €",
      "120 €",
      "90 €",
      "50 €",
      "32,05 €",
      "20 €",
    ].entries()) {
      await expect(items.nth(i).locator("span").last()).toHaveText(amount);
    }
    await purchases.locator("summary").click();
    // Only the purchases outside the plan lead to Activité, and the late one
    // (HZ-65, 66): never the month's lines.
    const toActivity = page.locator('details a[href^="/activity"]');
    await expect(toActivity).toHaveCount(6);
    await expect(purchases.locator('a[href^="/activity"]')).toHaveCount(6);
    // The seed's 12 € dated 3 décembre, added on 8 décembre: one line.
    await expect(
      lock(page).getByText(
        /12\s€, ajoutée le 8 décembre\s:\scomptée en décembre\.$/,
      ),
    ).toBeVisible();
    await expectAccessible(page, "Close, novembre's summary");
    await expectNoSidewaysScroll(page);
    await shoot(page, "summary-seed");

    // The late one, the pot and the menu each lead to theirs (HZ-66, 73, 76).
    await lock(page)
      .getByRole("link", { name: /ajoutée le 8 décembre/ })
      .click();
    await expect(page).toHaveURL(/\/activity\?month=2026-11&tx=/);
    await page.goBack();
    await lock(page)
      .getByRole("link", { name: /Voyage/ })
      .click();
    await expect(page).toHaveURL(/\/accounts\/pots\//);
    await page.goBack();
    await page
      .getByRole("button", { name: "Plus d’actions pour novembre" })
      .click();
    await page
      .getByRole("menuitem", { name: "Voir dans les rapports" })
      .click();
    await expect(page).toHaveURL(/\/reports\?month=2026-11$/);
    await expect(page.locator("main")).toContainText("Épargné en novembre");

    // Home on novembre: its figure leads here.
    await page.goto("/?month=2026-11");
    await homePocket(page, "Il restait").getByRole("button").first().click();
    await expect(page).toHaveURL(new RegExp(`${NOV}$`));
  });
});

test.describe("no pot at all", () => {
  // Nor anything saved into one: the bills alone are left to confirm.
  const lines = exampleWorld.lines.filter(
    (l) => l.potId === null && l.paidFromPotId === null,
  );
  const kept = new Set<string | null>([null, ...lines.map((l) => l.id)]);
  const potless = {
    ...exampleWorld,
    lines,
    overrides: exampleWorld.overrides.filter((o) => kept.has(o.lineId)),
    pots: exampleWorld.pots.map((p) => ({ ...p, archivedAt: p.createdAt })),
    transactions: exampleWorld.transactions.filter(
      (t) => !novembre.has(t.id) && kept.has(t.lineId),
    ),
    closes: exampleWorld.closes.filter((c) => c.month !== "2026-11"),
    pendingTransfers: [],
  };
  test.use({ pocket: "test", storeWorld: potless, seed: potless });
  test("_Créer une poche_ in the leftover's slip, then it is the one chosen (HZ-59)", async ({
    page,
  }) => {
    await page.goto(NOV);
    await confirmBills(page);
    await front(page).getByRole("button", { name: "Créer une poche" }).click();
    const form = page.getByRole("dialog", { name: "Créer une poche" });
    await expect(form).toBeVisible();
    await expectAccessible(page, "Close, Créer une poche");
    await form.getByLabel("Nom").fill("Vélo");
    await form.getByRole("button", { name: /^(Créer|Enregistrer)/ }).click();
    await expect(form).toBeHidden();
    const velo = front(page).getByRole("radio", { name: /^Vélo/ });
    await expect(velo).toBeChecked();
    await expect(velo).toBeFocused();
    await shoot(page, "pot-made");
  });
});

test("a month that isn't over leads back to the one lived (HZ-70)", async ({
  page,
}) => {
  await page.goto("/close/2026-12");
  await page.getByRole("link", { name: "Voir le mois en cours" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("a snapshot without its original purchases has a static subtotal", async ({
  page,
}) => {
  await page.goto(NOV);
  await expect(lock(page).getByText("Novembre en détail")).toBeVisible();
  await expect(
    lock(page)
      .locator(".cl-calc > div")
      .filter({ hasText: "Hors plan" })
      .locator("b"),
  ).toHaveText("− 512,05 €");
  await expect(
    lock(page).locator("details").filter({ hasText: "Hors plan" }),
  ).toHaveCount(0);
  await expect(
    lock(page).getByText(
      /12\s€, ajoutée le 8 décembre\s:\scomptée en décembre\.$/,
    ),
  ).toBeVisible();
});

test("reopen novembre: the slips, and Home's slip on décembre", async ({
  page,
}) => {
  await page.goto(NOV);
  await reopen(page, "reopen-dialog");
  await expect(
    lock(page).getByText("Du 5 novembre au 4 décembre"),
  ).toBeVisible();
  await expect(lock(page).getByText(/Étape \d sur \d/)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Fermer" })).toBeHidden();
  await expect(pocket(page)).toContainText("Il devrait rester");
  await expect(page.locator(".cl-pk .obj-slip-behind")).toHaveText([
    "Le reste du mois",
  ]);
  await expect(
    front(page).getByRole("heading", { level: 2, name: /^Tu as bien payé ça/ }),
  ).toBeVisible();
  await expectAccessible(page, "Close, novembre reopened");
  await expectNoSidewaysScroll(page);
  await shoot(page, "slips");

  // The missing November rows are still outstanding. They precede
  // the close in Home, so it is in the complete À faire list.
  await page.goto("/");
  await homePocket(page)
    .getByRole("button", { name: "et 7 autres" })
    .click({ position: { x: 40, y: 12 } });
  const todo = page.getByRole("dialog", { name: "À faire" });
  await expect(todo.locator("li")).toHaveCount(9);
  await expect(todo.getByRole("button", { name: /^Valider/ })).toHaveCount(7);
  await expect(todo).toContainText("Novembre est terminé");
  await todo.getByRole("button", { name: "Clôturer novembre" }).click();
  await expect(page).toHaveURL(new RegExp(`${NOV}$`));
});

test("close novembre: the bills, then Voyage and décembre share the rest by 10 €; the pocket shuts", async ({
  page,
}) => {
  await page.goto(NOV);
  await expect(
    front(page).getByRole("heading", { level: 2, name: /^Tu as bien payé ça/ }),
  ).toBeVisible();
  // One bill was paid on another day: said with its amount (HZ-53).
  await front(page)
    .getByRole("button", { name: /^Électricité, .+, changer le montant$/ })
    .click();
  const paid = page.getByRole("dialog", { name: "Montant payé, Électricité" });
  await paid.getByText("Date et compte").click();
  await paid.getByLabel(/^Date/).fill("2026-11-12");
  await expect(paid.getByLabel("Compte")).toHaveValue(
    exampleIds.accounts.compteCourant,
  );
  await expectAccessible(page, "Close, Autre montant's date and account");
  await shoot(page, "paid-date");
  if (await paid.isVisible())
    await paid.getByRole("button", { name: "Valider" }).click();
  await expect(paid).toBeHidden();

  // One Annuler takes back the whole slip (HZ-52), its answers kept.
  await confirmBills(page);
  await expect(snackbar(page)).toContainText(/^Valider les \d+/);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(
    front(page).getByRole("heading", { level: 2, name: /^Tu as bien payé ça/ }),
  ).toBeVisible();

  // Full motion: the bills' slip falls in whole, then the leftover's rises.
  const dropped = await watchDrop(page);
  await confirmBills(page);
  expectDropped(await dropped());
  await expect(pocket(page)).toContainText("Reste de novembre");
  const choice = page.getByRole("radiogroup", { name: "Où va le reste" });
  await expect(choice.getByRole("radio", { checked: true })).toHaveCount(0);
  await expect(choice).toContainText("par jour");

  // No choice: it says so, focus on the first pot.
  const closeButton = front(page).getByRole("button", {
    name: "Clôturer novembre",
  });
  await closeButton.click();
  await expect(front(page).getByRole("alert")).toHaveText(
    "Choisis d’abord une poche ou décembre",
  );
  const voyage = choice.getByRole("radio", { name: /^Voyage/ });
  await expect(voyage).toBeFocused();
  await expectAccessible(page, "Close, no choice");

  await page.keyboard.press("Space");
  await expect(voyage).toBeChecked();
  await expect(front(page).getByRole("alert")).toHaveCount(0);
  const more = front(page).getByRole("button", { name: "Plus" });
  const less = front(page).getByRole("button", { name: "Moins" });
  // All of it to Voyage: no more.
  await expect(more).toBeDisabled();
  await less.click();
  // From the keyboard, + up to its end: the focus goes to −, as locked.
  await more.focus();
  await page.keyboard.press("Enter");
  await expect(more).toBeDisabled();
  await expect(less).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(less).toBeFocused();
  await expect(choice).toContainText(/€ de plus$/);
  await expectAccessible(page, "Close, Voyage and décembre");
  await shoot(page, "share");

  // Pressed, the share is typed, to the cent (HZ-57).
  await front(page)
    .getByRole("button", { name: /^Voyage, .+, changer le montant$/ })
    .click();
  const typed = page.getByRole("dialog", { name: "Montant pour la poche" });
  await expect(typed.getByRole("textbox")).toBeFocused();
  await expect(typed).toContainText(/sur .+€/);
  await page.keyboard.type("85,50");
  await expectAccessible(page, "Close, the share typed");
  await shoot(page, "share-typed");
  if (await typed.isVisible()) await page.keyboard.press("Enter");
  await expect(typed).toBeHidden();
  await expect(
    front(page).getByRole("button", {
      name: /^Voyage, 85,50\s€, changer le montant$/,
    }),
  ).toBeVisible();

  // Full motion: the leftover's slip falls in whole before the closed
  // month replaces the page (D15), the store's commit doesn't cut it.
  const closed = await watchDrop(page);
  await closeButton.click();
  expect((await closed()).fell).toBeGreaterThan(250);
  await expect(snackbar(page)).toContainText(/^Novembre clôturé, .+ à virer/);
  // It stays on the page: the pocket shuts with the stroke.
  await expect(
    page.getByRole("heading", { level: 1, name: "Novembre" }),
  ).toBeVisible();
  await expect(pocket(page)).toHaveAttribute("data-shut", "new");
  await expect(pocket(page)).toContainText(
    /Mis dans ta poche Voyage, .+ pour décembre/,
  );
  await expect(lock(page).getByText(/à virer dans la poche$/)).toBeVisible();
  await expectAccessible(page, "Close, novembre closed");
  await shoot(page, "closed");

  await page.getByRole("button", { name: "C’est fait" }).click();
  await expect(snackbar(page)).toContainText(/€ dans ta poche Voyage/);
  await expect(page.getByRole("button", { name: "C’est fait" })).toHaveCount(0);

  await page.goto("/activity?month=2026-11&q=%C3%89lectricit%C3%A9");
  await expect(page.locator("main")).toContainText("12 novembre");
});

// Keyboard only (WS-A7): reopened and closed again into décembre, with
// reduced motion.
test("reopen and close again into décembre, from the keyboard", async ({
  page,
}) => {
  await page.goto(NOV);
  await reopen(page, undefined, true);
  await expect(
    front(page).getByRole("heading", { level: 2, name: /^Où vont les / }),
  ).toBeVisible();
  const decembre = page.getByRole("radio", { name: /^En décembre/ });
  // Tab enters the group on its first pot; the arrows choose, wrapping.
  await tabTo(page, page.getByRole("radio", { name: /^Voyage/ }), 30);
  await page.keyboard.press("ArrowUp");
  await expect(decembre).toBeChecked();
  await tabTo(
    page,
    front(page).getByRole("button", { name: "Clôturer novembre" }),
  );
  // Reduced motion: no fall, the closed month replaces the page at once
  // (D14 XV2): the front slip is never animated.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.evaluate(() => {
    const w = window as unknown as { slipFell: number };
    w.slipFell = 0;
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args) {
      if (this.matches("[data-slip-front]")) w.slipFell += 1;
      return animate.apply(this, args);
    };
  });
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("heading", { level: 1, name: "Novembre" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => (window as unknown as { slipFell: number }).slipFell,
    ),
  ).toBe(0);
  await expect(snackbar(page)).toContainText(/^Novembre clôturé(?!,)/);
  await expect(pocket(page)).toContainText("Gardé pour décembre");
});

test("a 12 € expense dated 3 décembre, added after the close", async ({
  page,
  store,
}) => {
  const before = await decemberForecast(page);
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
  await expect(
    lock(page).getByText(
      /^Oubli, 12\s€, ajoutée le .+\s:\scomptée en décembre\.$/,
    ),
  ).toBeVisible();
  await expectAccessible(page, "Close, a late purchase");
  await shoot(page, "summary-late");

  // Carried into décembre: its Reste à dépenser moves by −12 €.
  expect(await decemberForecast(page)).toBe(before - 1200);
});
