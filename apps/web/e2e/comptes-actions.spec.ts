// Comptes' actions (actions round, lane act-comptes-web): the one menu of an
// account, a pocket and a loan, its past and planned rows, the amounts typed
// or held, and what each write says and takes back.
// Screenshots with E2E_SHOTS set: 390 and 1280 px, light and dark.
import type { Page } from "@playwright/test";
import type { Id } from "@pocket/shared";
import {
  exampleWorld,
  exampleIds as X,
} from "@pocket/shared/fixtures/example-world";
import { expect, expectAccessible, shotsDir, test } from "./fixtures";
import { relayRun, relayState } from "./relay";

const LARGE = { width: 1280, height: 900 };
const PHONE = { width: 390, height: 844 };
const { compteCourant, livretA, especes, pretAuto } = X.accounts;
const { voyage } = X.pots;

test.use({ seed: exampleWorld, viewport: LARGE });

const main = (page: Page) => page.getByRole("main");
const menu = (page: Page) => page.getByRole("menu");
const item = (page: Page, name: string) =>
  menu(page).getByRole("menuitem", { name, exact: true });
const region = (page: Page, name: string) =>
  main(page).getByRole("region", { name, exact: true });
const more = (page: Page, name: string) =>
  region(page, name)
    .getByRole("button", { name: "Plus d’actions", exact: true })
    .click();
const amount = (page: Page) =>
  page.getByRole("textbox", { name: "Montant en euros" });
const potLink = (page: Page, name: string) =>
  main(page).getByRole("link", { name: new RegExp(`^Poche ${name},`) });
const said = (page: Page, message: string | RegExp) =>
  page.getByRole("status").filter({ hasText: message });
const undo = async (page: Page, message: string | RegExp) => {
  const button = said(page, message).getByRole("button", { name: "Annuler" });
  // The snackbar before it can still be fading out in the same live region.
  await expect(button).toHaveCount(1);
  await button.click();
};
/** An item's text starts with its icon's name. */
const endings = (labels: string[]) => labels.map((l) => new RegExp(`${l}$`));

async function shoot(page: Page, name: string) {
  if (!process.env.E2E_SHOTS) return;
  for (const size of [PHONE, LARGE]) {
    await page.setViewportSize(size);
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      await page.waitForTimeout(400);
      await page.screenshot({
        path: `${shotsDir("comptes-actions")}/${name}-${size.width}-${colorScheme}.png`,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light", reducedMotion: null });
}

test("a pocket's right click is its page's menu: it moves, goes and comes back", async ({
  page,
}) => {
  await page.goto("/accounts");
  const pots = main(page).getByRole("link", { name: /^Poche / });
  await expect(pots).toHaveText([/Voyage/, /Épargne générale/, /Provision/]);
  await potLink(page, "Voyage").click({ button: "right" });
  const words = [
    "Virement",
    "Mettre de l’argent",
    "Reprendre de l’argent",
    "Payer avec cette poche",
    "Voir le virement à faire",
    "Modifier la ligne",
    "Les mois à venir",
    "Copier le solde",
    "Modifier",
    "Descendre",
    "Archiver",
    "Supprimer",
  ];
  await expect(menu(page).getByRole("menuitem")).toHaveText(endings(words));
  await expectAccessible(page, "a pocket's menu");
  await shoot(page, "pot-menu");

  // Not empty: it says why it stays.
  await item(page, "Supprimer").click();
  await expect(said(page, "Vide la poche d’abord.")).toBeVisible();
  await expect(potLink(page, "Voyage")).toBeFocused();

  await potLink(page, "Voyage").click({ button: "right" });
  await item(page, "Descendre").click();
  await expect(pots).toHaveText([/Épargne générale/, /Voyage/, /Provision/]);

  await potLink(page, "Voyage").click({ button: "right" });
  await item(page, "Archiver").click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Archiver" })
    .click();
  await expect(potLink(page, "Voyage")).toHaveCount(0);
  await undo(page, "Poche archivée");
  await expect(potLink(page, "Voyage")).toBeVisible();

  await potLink(page, "Voyage").click();
  await more(page, "Voyage");
  await expect(menu(page).getByRole("menuitem")).toHaveText(
    endings(words.flatMap((w) => (w === "Descendre" ? ["Monter", w] : [w]))),
  );
});

test("an account made by mistake is deleted after a question, and comes back", async ({
  page,
}) => {
  const id = "0000e2e8-0000-4000-8000-000000000001" as Id;
  await page.goto("/accounts");
  await expect(potLink(page, "Voyage")).toBeVisible();
  await relayRun(page, {
    type: "account.create",
    body: {
      id,
      name: "Doublon",
      kind: "savings",
      startingBalance: 0,
      startingDate: exampleWorld.today,
    },
  });
  await page.goto("/accounts");
  await main(page)
    .getByRole("link", { name: /^Doublon,/ })
    .click();
  // Nothing in it: a pocket is offered on its page (AC-52).
  await region(page, "Doublon")
    .getByRole("button", { name: "Créer une poche" })
    .click();
  await expect(
    page.getByRole("dialog").getByLabel("Dans le compte"),
  ).toHaveValue(id);
  await page.keyboard.press("Escape");
  await more(page, "Doublon");
  await item(page, "Supprimer").click();
  await page
    .getByRole("alertdialog", { name: /^Supprimer « Doublon »/ })
    .getByRole("button", { name: "Supprimer" })
    .click();
  await expect(page).toHaveURL(/\/accounts$/);
  await undo(page, "Compte supprimé");
  await expect(
    main(page).getByRole("link", { name: /^Doublon,/ }),
  ).toBeVisible();
});

test("a loan: its bar's right click, and the payment tried is kept", async ({
  page,
}) => {
  await page.goto("/accounts");
  const bar = main(page).getByRole("button", { name: /^Prêt auto, reste/ });
  await bar.click({ button: "right" });
  await expect(menu(page).getByRole("menuitem")).toHaveText(
    endings([
      "Corriger le reste",
      "Paiements",
      "Les mois à venir",
      "Modifier la mensualité",
      "Modifier",
      "Descendre",
      "Supprimer",
    ]),
  );
  await page.keyboard.press("Escape");
  await expect(bar).toBeFocused();
  await bar.click();
  const panel = main(page).getByRole("group", { name: "Prêt auto" });
  const keep = panel.getByRole("button", { name: "Garder 266 euros" });
  await expect(keep).toHaveCount(0);
  await panel.getByRole("radio", { name: "266 €" }).click();
  await shoot(page, "loan-keep");
  await keep.click();
  await expect(panel.getByRole("radio", { name: "266 €" })).toBeChecked();
  await expect(keep).toHaveCount(0);
  await undo(page, "266 € par mois");
  await expect(panel.getByRole("radio", { name: "216 €" })).toBeChecked();
});

test("a past row: its menu, and Suppr takes it out with Annuler", async ({
  page,
}) => {
  await page.goto(`/accounts#account=${compteCourant}`);
  const rows = region(page, "Compte courant").locator("[data-past]");
  await expect(rows.first()).toBeVisible();
  const [first, second] = await rows.evaluateAll((all) =>
    all.map((r) => r.getAttribute("data-past")),
  );
  const row = (id: string | null | undefined) =>
    page.locator(`[data-past="${id}"]`);
  await row(first).click({ button: "right" });
  await expect(
    item(page, "Refaire aujourd’hui").or(item(page, "Supprimer")),
  ).not.toHaveCount(0);
  // This page's own account is not somewhere to go.
  await expect(item(page, "Voir Compte courant")).toHaveCount(0);
  await shoot(page, "past-menu");
  await page.keyboard.press("Escape");
  await expect(row(first)).toBeFocused();
  await page.keyboard.press("Delete");
  await expect(row(first)).toHaveCount(0);
  await expect(row(second)).toBeFocused();
  await undo(page, /supprimée/);
  await expect(row(first)).toBeVisible();
});

test("Suppr held, or pressed again too soon, takes out one past row", async ({
  page,
}) => {
  await page.goto(`/accounts#account=${compteCourant}`);
  const rows = region(page, "Compte courant").locator("[data-past]");
  await expect(rows.first()).toBeVisible();
  const [first, second, third] = await rows.evaluateAll((all) =>
    all.map((r) => r.getAttribute("data-past")),
  );
  const row = (id: string | null | undefined) =>
    page.locator(`[data-past="${id}"]`);
  await row(first).focus();
  await page.keyboard.down("Delete");
  await expect(row(second)).toBeFocused();
  // Not released: each of these is the key repeating.
  for (let i = 0; i < 3; i++) await page.keyboard.down("Delete");
  await page.waitForTimeout(500);
  await page.keyboard.up("Delete");
  await expect(row(first)).toHaveCount(0);
  await expect(row(second)).toBeVisible();
  await expect(row(third)).toBeVisible();
  await undo(page, /supprimée/);
  await expect(row(first)).toBeVisible();

  // Two presses before the first is written: one deletion, said once.
  await row(second).evaluate((el) => {
    const messages = new Set<Node>();
    new MutationObserver((changes) => {
      for (const { addedNodes } of changes)
        for (const node of addedNodes)
          if (/supprimée/.test(node.textContent ?? "")) messages.add(node);
      document.body.dataset.said = String(messages.size);
    }).observe(document.querySelector(".pocket-snacks") as Element, {
      childList: true,
    });
    for (let i = 0; i < 2; i++)
      el.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Delete",
          bubbles: true,
          cancelable: true,
        }),
      );
  });
  await expect(row(second)).toHaveCount(0);
  await page.waitForTimeout(500);
  await expect(page.locator("body")).toHaveAttribute("data-said", "1");
  await undo(page, /supprimée/);
  await expect(row(second)).toBeVisible();
});

test("a past row on a phone: a short swipe comes back, a full one deletes it", async ({
  page,
}) => {
  await page.setViewportSize(PHONE);
  await page.goto(`/accounts#account=${compteCourant}`);
  const rows = region(page, "Compte courant").locator("[data-past]");
  await rows.first().scrollIntoViewIfNeeded();
  const id = await rows.first().getAttribute("data-past");
  const row = page.locator(`[data-past="${id}"]`);
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (distance: number, frame?: string) => {
    const box = await row.boundingBox();
    if (!box) throw new Error("Missing row");
    const y = box.y + box.height / 2;
    const from = box.x + box.width - 60;
    const touch = (type: string, x?: number) =>
      cdp.send("Input.dispatchTouchEvent", {
        type: type as "touchStart",
        touchPoints: x === undefined ? [] : [{ x, y }],
      });
    await touch("touchStart", from);
    for (let step = 1; step <= 6; step++)
      await touch("touchMove", from - (distance * step) / 6);
    if (frame && process.env.E2E_SHOTS)
      await page.screenshot({
        path: `${shotsDir("comptes-actions")}/${frame}-390-light.png`,
      });
    await touch("touchEnd");
  };
  await swipe(45);
  await expect(row).toBeVisible();
  await expect(row).toHaveCSS("translate", "none");
  await expect(page).toHaveURL(
    new RegExp(`/accounts#account=${compteCourant}$`),
  );
  await swipe(150, "past-swipe");
  await expect(row).toHaveCount(0);
  await undo(page, /supprimée/);
  await expect(row).toBeVisible();
});

test("a planned row opens its line at that month (AC-46)", async ({ page }) => {
  await page.goto(`/accounts#account=${compteCourant}`);
  const planned = region(page, "Compte courant").locator(
    'a[href^="/plan?month="]',
  );
  const href = await planned.first().getAttribute("href");
  expect(href).toMatch(/^\/plan\?month=\d{4}-\d\d#line=/);
  await planned.first().click();
  await expect(page).toHaveURL(/\/plan\?/);
  await page.goBack();
  await expect(planned.first()).toBeFocused();
});

test("a pocket's monthly amount: typed, or − held down", async ({ page }) => {
  await page.goto(`/accounts#pot=${voyage}`);
  const pot = region(page, "Voyage");
  const monthly = pot.getByRole("button", { name: /^Chaque mois, 200 euros/ });
  await monthly.click();
  const sheet = page.getByRole("dialog", { name: "Chaque mois" });
  await expect(amount(page)).toHaveValue("200");
  await amount(page).fill("5");
  await expect(sheet).toContainText("Indique au moins 10 €");
  await amount(page).fill("235,50");
  await expectAccessible(page, "the monthly sheet");
  await shoot(page, "monthly");
  await sheet.getByRole("button", { name: /^Garder 235,50/ }).click();
  await expect(sheet).toBeHidden();
  await expect(pot).toContainText("Chaque mois, 235 euros 50");
  await undo(page, "235,50 € par mois");
  await expect(monthly).toBeVisible();

  const less = pot
    .getByRole("button", { name: /^Passer à|^Diminuer|moins/ })
    .first();
  await less.hover();
  await page.mouse.down();
  await expect(pot.getByRole("button", { name: /^Garder/ })).toBeVisible();
  await page.waitForTimeout(600);
  await page.mouse.up();
  const kept = await pot.getByRole("button", { name: /^Garder/ }).innerText();
  expect(Number(kept.replace(/\D/g, ""))).toBeLessThanOrEqual(180);
  // Let go, it stays where it was.
  await page.waitForTimeout(400);
  await expect(pot.getByRole("button", { name: /^Garder/ })).toHaveText(kept);
});

test("a typed amount asks before it goes: Escape, × and Back", async ({
  page,
}) => {
  await page.goto("/accounts");
  await main(page)
    .getByRole("link", { name: /^Compte courant,/ })
    .click();
  await expect(page).toHaveURL(/\/accounts#(account|loan)=[0-9a-f-]+$/);
  // The figure itself opens it (AC-36).
  await region(page, "Compte courant")
    .getByRole("button", { name: "1482 euros 35", exact: true })
    .click();
  const sheet = page.getByRole("dialog", { name: "Solde à ta banque" });
  // Untouched, it just goes.
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await region(page, "Compte courant")
    .getByRole("button", { name: "Corriger le solde" })
    // A second press lands on the sheet, never through it.
    .dblclick();
  await amount(page).fill("1500");
  const asks = page.getByRole("alertdialog", {
    name: /^Abandonner les modifications/,
  });
  // Gone before the next: the sheet's question and the browser's are two.
  const stay = async () => {
    await expect(asks).toHaveCount(1);
    await asks.getByRole("button", { name: "Continuer l’édition" }).click();
    await expect(asks).toHaveCount(0);
  };
  await page.keyboard.press("Escape");
  await stay();
  await expect(amount(page)).toHaveValue("1500");
  await sheet.getByRole("button", { name: "Fermer" }).click();
  await stay();
  await page.evaluate(() => history.back());
  await stay();
  await expect(amount(page)).toHaveValue("1500");
  await page.keyboard.press("Escape");
  await expect(asks).toHaveCount(1);
  await asks.getByRole("button", { name: "Abandonner", exact: true }).click();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/\/accounts#(account|loan)=[0-9a-f-]+$/);
  await expect(region(page, "Compte courant")).toContainText("1 482,35 €");
});

test("a pot's transfer puts money in, and turns round by its button or a place", async ({
  page,
}) => {
  await page.goto(`/accounts#pot=${voyage}`);
  await more(page, "Voyage");
  await item(page, "Virement").click();
  const sheet = page.getByRole("dialog", { name: "Virement" });
  const from = sheet.locator("select").first();
  const to = sheet.locator("select").last();
  await expect(from).toHaveValue(compteCourant);
  await expect(to).toHaveValue(voyage);
  await amount(page).fill("50");
  await sheet.getByRole("button", { name: "Inverser le sens" }).click();
  await expect(from).toHaveValue(voyage);
  await expect(to).toHaveValue(compteCourant);
  await expect(amount(page)).toHaveValue("50");
  await expectAccessible(page, "Comptes, a transfer turned round");
  await to.selectOption(voyage);
  await expect(from).toHaveValue(compteCourant);
  await expect(to).toHaveValue(voyage);
  // Emptied by holding _Effacer_ (AC-70).
  await amount(page).fill("123,45");
  await page.setViewportSize(PHONE);
  await sheet.getByRole("button", { name: "Effacer" }).hover();
  await page.mouse.down();
  await expect(amount(page)).toHaveValue("");
  await page.mouse.up();
  await expect(amount(page)).toHaveValue("");
});

test("an edit says what it did; its type and its name come back together", async ({
  page,
}) => {
  await page.goto(`/accounts#account=${especes}`);
  await more(page, "Espèces");
  await item(page, "Modifier").click();
  const form = page.getByRole("dialog", { name: "Modifier le compte" });
  await form.getByLabel("Nom").fill("Portefeuille");
  await form.getByLabel("Type").selectOption("Compte courant");
  await shoot(page, "account-edit");
  await form.getByRole("button", { name: "Enregistrer" }).click();
  await expect(region(page, "Portefeuille")).toBeVisible();
  await undo(page, "Compte modifié");
  await expect(region(page, "Espèces")).toBeVisible();
  const stored = (await relayState(page)).get("account", especes);
  expect(stored).toMatchObject({ name: "Espèces", kind: "cash" });
});

test("a type an account can't take: the refused save goes to it", async ({
  page,
}) => {
  await page.goto(`/accounts#account=${livretA}`);
  await more(page, "Livret A");
  await item(page, "Modifier").click();
  const form = page.getByRole("dialog", { name: "Modifier le compte" });
  await form.getByLabel("Type").selectOption("Compte courant");
  await form.getByRole("button", { name: "Enregistrer" }).click();
  await expect(form.getByLabel("Type")).toBeFocused();
  await expect(form).toBeVisible();
});

test("the archives: each row's operations, both back at once, and an old address", async ({
  page,
}) => {
  await page.goto("/accounts");
  await expect(potLink(page, "Voyage")).toBeVisible();
  for (const id of Object.values(X.pots))
    await relayRun(page, { type: "pot.archive", id });
  await relayRun(page, { type: "account.archive", id: livretA });

  // The browser knows of it first: an address asked for, not a page closed.
  await page.goto("/accounts");
  await expect(
    main(page).getByRole("button", { name: "Comptes archivés" }),
  ).toBeVisible();
  await expect(potLink(page, "Voyage")).toHaveCount(0);
  await page.goto(`/accounts#pot=${voyage}`);
  await expect(page).toHaveURL(/\/accounts\?archived=1$/);
  const list = page.getByRole("dialog", { name: "Comptes archivés" });
  await expect(list).toBeVisible();
  await expectAccessible(page, "the archives");
  await shoot(page, "archives");
  await list.getByRole("button", { name: "Désarchiver Voyage" }).click();
  // Back, both of them; the list went, so _Annuler_ is in reach.
  await expect(list).toBeHidden();
  await expect(potLink(page, "Voyage")).toBeVisible();
  await undo(page, "Compte désarchivé");
  await main(page).getByRole("button", { name: "Comptes archivés" }).click();
  await expect(
    list.getByRole("button", { name: "Désarchiver Livret A" }),
  ).toBeVisible();
  await list.getByRole("link", { name: /^Livret A/ }).click();
  await expect(page).toHaveURL(
    new RegExp(`/activity\\?period=all#account=${livretA}`),
  );
  await page.goto(`/accounts#account=${pretAuto}`);
  await expect(page).toHaveURL(new RegExp(`/accounts#loan=${pretAuto}$`));
  await expect(
    main(page).getByRole("button", { name: /^Prêt auto, reste/ }),
  ).toHaveAttribute("aria-expanded", "true");
});
