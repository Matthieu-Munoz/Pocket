// Add (quick add, Task W2), on the example plan plan.spec.ts entered by
// hand (the config runs it first): the amount, then _C’était quoi ?_ where
// a row saves. The dialog's keyboard path (amount, Tab, Enter), the compact
// two steps, a new name with its guessed emoji, a remembered name, a
// transfer, no future date, and an edit where a row selects. Axe on each
// state (R38).
import { mkdirSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { EXPENSE_EMOJIS } from "@pocket/shared";
import { expect, expectAccessible, test } from "./fixtures";

const SHOTS = process.env.E2E_SHOTS ?? "/private/tmp/pocket-shots/web-add";

/** Today in Pocket's time zone, as the app reads it. */
const today = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
}).format(new Date());
const tomorrow = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Paris",
}).format(new Date(Date.now() + 86_400_000));

type Tx = {
  id: string;
  type: string;
  amount: number;
  date: string;
  lineId: string | null;
  toPotId: string | null;
  name: string | null;
  emoji: string | null;
  deletedAt: string | null;
};

async function transactions(page: Page): Promise<Tx[]> {
  const response = await page.request.get("/api/transactions");
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { transactions: Tx[] };
  return body.transactions.filter((t) => t.deletedAt === null);
}

/** An account to write on: the first one that isn't a loan. */
async function firstAccount(page: Page): Promise<string> {
  const response = await page.request.get("/api/accounts");
  const { accounts } = (await response.json()) as {
    accounts: { id: string; kind: string }[];
  };
  const account = accounts.find((a) => a.kind !== "loan");
  if (!account) throw new Error("no account");
  return account.id;
}

async function lineId(page: Page, name: string): Promise<string> {
  const response = await page.request.get("/api/lines");
  const { lines } = (await response.json()) as {
    lines: { id: string; name: string }[];
  };
  const line = lines.find((l) => l.name === name);
  if (!line) throw new Error(`no line ${name}`);
  return line.id;
}

async function openAdd(page: Page) {
  await page.goto("/plan");
  await page.getByRole("link", { name: "Ajouter une dépense" }).click();
  await expect(page).toHaveURL(/\/add$/);
  await expect(
    page.getByRole("dialog", { name: "Nouvelle dépense" }),
  ).toBeVisible();
  // Its name follows the type (_Nouveau virement_): held by role alone.
  const dialog = page.getByRole("dialog");
  // The amount is focused on open (add.md § Accessibility).
  await expect(dialog.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
  return dialog;
}

/** _C’était quoi ?_: the search, a combobox over the rows. */
const search = (scope: Locator | Page) =>
  scope.getByRole("combobox", { name: "C’était quoi ?" });
/** A row of _C’était quoi ?_, by its spoken name. */
const row = (scope: Locator | Page, name: RegExp) =>
  scope.getByRole("listbox", { name: "C’était quoi ?" }).getByRole("option", {
    name,
  });
const NONE = /^Sans nom, hors plan/;

async function shoot(page: Page, name: string) {
  mkdirSync(SHOTS, { recursive: true });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/${name}-${scheme}.png` });
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test.describe
  .serial("Add", () => {
    test("the dialog: 12,90, Tab to C’était quoi ?, typing filters, Enter saves on Courses", async ({
      app: page,
    }) => {
      const dialog = await openAdd(page);
      await page.keyboard.type("12,90");
      await expect(
        dialog.getByRole("textbox", { name: /^Montant\s:\s12 euros 90$/ }),
      ).toHaveValue("12,90");
      // The suggestions under the amount, Sans nom, hors plan last; the
      // remaining figure on each line (quick add § Screen 2).
      const options = dialog
        .getByRole("listbox", { name: "C’était quoi ?" })
        .getByRole("option");
      await expect(options.last()).toHaveAccessibleName(
        "Sans nom, hors plan, enregistrer",
      );
      expect(await options.count()).toBeLessThanOrEqual(9);
      await expect(row(dialog, /^Courses, .*enregistrer$/)).toBeVisible();
      await expectAccessible(page, "Add dialog");
      await shoot(page, "add-expanded");

      // Escape with changes asks first; Escape on that question only
      // dismisses it (_Continuer l’édition_), Add stays with the amount.
      await page.keyboard.press("Escape");
      const discard = page.getByRole("alertdialog", {
        name: /^Abandonner les modifications/,
      });
      await expect(discard).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(discard).toBeHidden();
      await expect(dialog).toBeVisible();
      const amount = dialog.getByRole("textbox", { name: /^Montant/ });
      await expect(amount).toHaveValue("12,90");

      // Tab from the amount: C’était quoi ? (add.md § Web layout).
      await amount.focus();
      await page.keyboard.press("Tab");
      const field = search(dialog);
      await expect(field).toBeFocused();
      // ↓ moves the highlight (aria-activedescendant), ↑ comes back.
      const first = await field.getAttribute("aria-activedescendant");
      await page.keyboard.press("ArrowDown");
      await expect(field).not.toHaveAttribute(
        "aria-activedescendant",
        first ?? "",
      );
      await page.keyboard.press("ArrowUp");
      await expect(field).toHaveAttribute("aria-activedescendant", first ?? "");

      // Typing filters, without case or accents; Enter picks the first row.
      await page.keyboard.type("cour");
      await expect(options.first()).toHaveAccessibleName(/^Courses, /);
      await expect(row(dialog, /^Sorties/)).toHaveCount(0);
      // A new name is offered under the matches.
      await expect(row(dialog, /^Créer «\s?cour\s?»/)).toBeVisible();
      await expectAccessible(page, "Add dialog, searching");
      await shoot(page, "add-search-expanded");
      await page.keyboard.press("Enter");

      // Back on the page underneath; the snackbar says where it went.
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL(/\/plan$/);
      await expect(
        page.getByText(/^Courses\s:\s(reste .*|.* de dépassement)$/),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Annuler" })).toBeVisible();

      const saved = (await transactions(page)).filter(
        (t) => t.type === "expense" && t.amount === 1290,
      );
      expect(saved).toHaveLength(1);
      expect(saved[0]).toMatchObject({
        date: today,
        lineId: await lineId(page, "Courses"),
        name: null,
      });
    });

    test("Annuler in the snackbar deletes what was just saved", async ({
      app: page,
    }) => {
      const dialog = await openAdd(page);
      await page.keyboard.type("3");
      await row(dialog, NONE).click();
      await expect(page.getByText("Dépense enregistrée")).toBeVisible();
      await expect
        .poll(async () =>
          (await transactions(page)).some((t) => t.amount === 300),
        )
        .toBe(true);
      await page.getByRole("button", { name: "Annuler" }).click();
      await expect
        .poll(async () =>
          (await transactions(page)).some((t) => t.amount === 300),
        )
        .toBe(false);
    });

    test("a refund: with Remboursement on, every row says so before a tap saves it", async ({
      app: page,
    }) => {
      const dialog = await openAdd(page);
      await page.keyboard.type("4,20");
      // An expense's rows don't say Remboursement.
      await expect(row(dialog, /^Courses, /)).not.toHaveAccessibleName(
        /Remboursement/,
      );
      await dialog.getByRole("button", { name: "Plus d’options" }).click();
      await dialog.getByRole("switch", { name: "Remboursement" }).click();
      // Quick add § Types: rows read _Remboursement · Courses_, seen and heard.
      const courses = row(dialog, /^Courses, Remboursement\b/);
      await expect(courses).toBeVisible();
      await expect(courses).toContainText("Remboursement");
      await expect(row(dialog, NONE)).toHaveAccessibleName(
        "Sans nom, hors plan, Remboursement, enregistrer",
      );
      await expectAccessible(page, "Add dialog, refund");
      await courses.scrollIntoViewIfNeeded();
      await shoot(page, "add-refund-expanded");
      await courses.click();

      await expect(dialog).toBeHidden();
      await expect(page.getByRole("button", { name: "Annuler" })).toBeVisible();
      const saved = (await transactions(page)).filter(
        (t) => t.amount === 420 && t.type === "refund",
      );
      expect(saved).toHaveLength(1);
      expect(saved[0]?.lineId).toBe(await lineId(page, "Courses"));
    });

    test("a row tapped twice while the save is in flight saves once; nothing leaves meanwhile", async ({
      app: page,
    }) => {
      // The server holds the save until the test lets it go.
      let release = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      let puts = 0;
      await page.route("**/api/transactions/*", async (route) => {
        if (route.request().method() === "PUT") {
          puts++;
          await held;
        }
        await route.continue();
      });
      const dialog = await openAdd(page);
      await page.keyboard.type("3,33");
      const none = row(dialog, NONE);
      await none.click();
      await expect(none).toHaveAttribute("aria-disabled", "true");
      // A second tap, and Enter from the search, do nothing.
      await none.click({ force: true });
      await search(dialog).focus();
      await page.keyboard.press("Enter");

      // Read-only while saving (patterns § Saving states): Fermer and
      // Escape do nothing, nothing asks to abandon.
      await dialog.getByRole("button", { name: "Fermer" }).click();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      await expect(dialog).toBeVisible();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      await expect(page).toHaveURL(/\/add$/);

      release();
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL(/\/plan$/);
      await expect(page.getByText("Dépense enregistrée")).toBeVisible();
      expect(puts).toBe(1);
      expect(
        (await transactions(page)).filter((t) => t.amount === 333),
      ).toHaveLength(1);
      await page.unroute("**/api/transactions/*");
      await page.getByRole("button", { name: "Annuler" }).click();
      await expect
        .poll(async () =>
          (await transactions(page)).some((t) => t.amount === 333),
        )
        .toBe(false);
    });

    test("Forward to Add after a save opens a fresh Add, leaving nothing twice", async ({
      app: page,
    }) => {
      const dialog = await openAdd(page);
      await page.keyboard.type("2,22");
      await row(dialog, NONE).click();
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL(/\/plan$/);
      await expect(page.getByText("Dépense enregistrée")).toHaveCount(1);

      await page.goForward();
      await expect(page).toHaveURL(/\/add$/);
      await expect(dialog).toBeVisible();
      await expect(
        dialog.getByRole("textbox", { name: /^Montant/ }),
      ).toHaveValue("");
      await page.waitForTimeout(1_000);
      await expect(page).toHaveURL(/\/add$/);
      await expect(dialog).toBeVisible();
      await expect(page.getByText("Dépense enregistrée")).toHaveCount(1);
      const saved = (await transactions(page)).filter((t) => t.amount === 222);
      expect(saved).toHaveLength(1);

      await dialog.getByRole("button", { name: "Fermer" }).click();
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL(/\/plan$/);
      for (const t of saved) {
        await page.request.delete(`/api/transactions/${t.id}`);
      }
    });

    test("a save the server never answers gives up after 15 s", async ({
      app: page,
    }) => {
      test.setTimeout(60_000);
      // The PUT never gets an answer.
      await page.route("**/api/transactions/*", async (route) => {
        if (route.request().method() === "PUT") return;
        await route.continue();
      });
      const dialog = await openAdd(page);
      await page.keyboard.type("4,44");
      await row(dialog, NONE).click();
      await expect(row(dialog, NONE)).toHaveAttribute("aria-disabled", "true");
      // patterns § Saving states: the form stays, with its values, and says so.
      await expect(
        dialog.getByText("Le serveur ne répond pas. Réessaie dans un moment."),
      ).toBeVisible({ timeout: 20_000 });
      await expect(row(dialog, NONE)).not.toHaveAttribute(
        "aria-disabled",
        "true",
      );
      await expect(
        dialog.getByRole("textbox", { name: /^Montant/ }),
      ).toHaveValue("4,44");
      await page.unroute("**/api/transactions/*");
      // Fermer works again.
      await dialog.getByRole("button", { name: "Fermer" }).click();
      await page.getByRole("button", { name: "Abandonner" }).click();
      await expect(dialog).toBeHidden();
    });

    test("a transfer from Compte courant into Voyage", async ({
      app: page,
    }) => {
      const dialog = await openAdd(page);
      await dialog.getByRole("radio", { name: "Virement" }).click();
      await expect(
        page.getByRole("heading", { name: "Nouveau virement" }),
      ).toBeVisible();
      // No names for a transfer: De and Vers instead of C’était quoi ?
      await expect(search(dialog)).toHaveCount(0);
      await dialog.getByRole("textbox", { name: /^Montant/ }).fill("50");
      await expect(dialog.getByRole("combobox", { name: "De" })).toHaveValue(
        /^account:/,
      );
      await expect(
        dialog.getByRole("combobox", { name: "De" }).locator("option:checked"),
      ).toHaveText("Compte courant");
      const to = dialog.getByRole("combobox", { name: "Vers" });
      const voyage = await to
        .locator("option", { hasText: "Voyage" })
        .getAttribute("value");
      expect(voyage).toMatch(/^pot:/);
      await to.selectOption(voyage ?? "");
      await expectAccessible(page, "Add, transfer");
      await dialog.getByRole("button", { name: "Enregistrer" }).click();
      await expect(dialog).toBeHidden();
      await expect(page.getByText("Virement enregistré")).toBeVisible();

      const transfer = (await transactions(page)).find(
        (t) => t.type === "transfer" && t.amount === 5000,
      );
      expect(transfer?.toPotId).toBe(voyage?.slice("pot:".length));
    });

    test("a future date can't be chosen", async ({ app: page }) => {
      const dialog = await openAdd(page);
      await page.keyboard.type("8");
      await dialog
        .getByRole("combobox", { name: "Date" })
        .selectOption({ label: "Autre date…" });
      const date = dialog.getByLabel("Date", { exact: true });
      await expect(date).toHaveAttribute("type", "date");
      await expect(date).toHaveAttribute("max", today);
      await date.fill(tomorrow);
      await expect(
        dialog.getByText("La date ne peut pas être dans le futur"),
      ).toBeVisible();
      // A row keeps the dialog open on the refused day; nothing is written.
      await row(dialog, NONE).click();
      await expect(dialog).toBeVisible();
      await expect(date).toBeFocused();
      expect((await transactions(page)).some((t) => t.amount === 800)).toBe(
        false,
      );
      await dialog.getByRole("button", { name: "Fermer" }).click();
      await page.getByRole("button", { name: "Abandonner" }).click();
      await expect(dialog).toBeHidden();
    });

    test("an edit: its own row first and selected, a row selects, no snackbar", async ({
      app: page,
    }) => {
      const expense = (await transactions(page)).find((t) => t.amount === 1290);
      if (!expense) throw new Error("no 12,90 expense");
      await page.goto(`/add?edit=${expense.id}`);
      await expect(
        page.getByRole("heading", { name: "Modifier la dépense" }),
      ).toBeVisible();
      const amount = page.getByRole("textbox", { name: /^Montant/ });
      await expect(amount).toHaveValue("12,90");
      const options = page
        .getByRole("listbox", { name: "C’était quoi ?" })
        .getByRole("option");
      // Courses first, selected; selecting is not saving: no action spoken.
      await expect(options.first()).toHaveAccessibleName(/^Courses, /);
      await expect(options.first()).toHaveAttribute("aria-selected", "true");
      await expect(options.first()).not.toHaveAccessibleName(/enregistrer$/);

      // Enter on a row selects it; Add stays. (↓ to the last row.)
      await search(page).focus();
      const count = await options.count();
      for (let i = 1; i < count; i++) await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await expect(row(page, NONE)).toHaveAttribute("aria-selected", "true");
      await expect(page).toHaveURL(/\/add\?edit=/);
      // And back to Courses with a click.
      await page.keyboard.press("Escape");
      await options.first().click();
      await expect(options.first()).toHaveAttribute("aria-selected", "true");

      // Leaving with a change asks first.
      await amount.fill("13,50");
      await page.getByRole("button", { name: "Fermer" }).click();
      await expect(
        page.getByRole("alertdialog", {
          name: /^Abandonner les modifications/,
        }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Continuer l’édition" }).click();
      await expect(amount).toHaveValue("13,50");
      await expectAccessible(page, "Add, edit");
      await shoot(page, "add-edit-expanded");
      await page
        .getByRole("button", { name: "Enregistrer les modifications" })
        .click();
      await expect(page).not.toHaveURL(/\/add/);
      await expect(page.getByText(/Courses\s:/)).toHaveCount(0);
      expect(
        (await transactions(page)).find((t) => t.id === expense.id),
      ).toMatchObject({ amount: 1350, lineId: expense.lineId });
    });

    test("a new name: Créer « Pharmacie » with 💊, then remembered, in Activity and search", async ({
      app: page,
    }) => {
      const dialog = await openAdd(page);
      await page.keyboard.type("7,40");
      await page.keyboard.press("Tab");
      await page.keyboard.type("Pharmacie");
      const create = row(
        dialog,
        /^Créer «\s?Pharmacie\s?», Hors plan, enregistrer$/,
      );
      await expect(create).toBeVisible();
      // Its guessed emoji, drawn as the Fluent image (quick add § Emoji).
      await expect(
        create.locator('img[src="/emoji/1f48a.webp"]'),
      ).toBeVisible();

      // The row's emoji button: the picker, a radio grid, 💊 checked.
      const emojiButton = dialog.getByRole("button", {
        name: "Changer l’émoji",
      });
      await expect(emojiButton).toHaveCount(1);
      await emojiButton.click();
      const picker = page.getByRole("dialog", { name: "Émoji" });
      await expect(picker).toBeVisible();
      await expect(picker.getByRole("radio", { name: "💊" })).toBeFocused();
      await expect(picker.getByRole("radio")).toHaveCount(
        EXPENSE_EMOJIS.length + 1,
      );
      await expectAccessible(page, "Add, the emoji picker");
      await shoot(page, "add-emoji-expanded");
      // Escape closes the picker, not Add.
      await page.keyboard.press("Escape");
      await expect(picker).toBeHidden();
      await expect(dialog).toBeVisible();
      await expect(emojiButton).toBeFocused();
      await expectAccessible(page, "Add, a new name");
      await shoot(page, "add-create-expanded");

      // Enter in the search saves the first row: the new name.
      await search(dialog).focus();
      await page.keyboard.press("Enter");
      await expect(dialog).toBeHidden();
      await expect(page.getByText("Pharmacie enregistrée")).toBeVisible();
      const saved = (await transactions(page)).find(
        (t) => t.amount === 740 && t.name === "Pharmacie",
      );
      expect(saved).toMatchObject({
        type: "expense",
        lineId: null,
        name: "Pharmacie",
        emoji: "💊",
      });
      if (!saved) throw new Error("not saved");

      // Remembered: the next Add offers it, with its emoji, outside the plan.
      const again = await openAdd(page);
      await page.keyboard.type("3,10");
      const remembered = row(again, /^Pharmacie, Hors plan, enregistrer$/);
      await expect(remembered).toBeVisible();
      await expect(
        remembered.locator('img[src="/emoji/1f48a.webp"]'),
      ).toBeVisible();
      await remembered.click();
      await expect(again).toBeHidden();
      const second = (await transactions(page)).find((t) => t.amount === 310);
      expect(second).toMatchObject({
        name: "Pharmacie",
        emoji: "💊",
        lineId: null,
      });

      // Activity: titled by its name, Hors plan under it, the emoji in the
      // dashed circle; spoken name, amount, then hors plan.
      await page.goto("/activity");
      const list = page.getByRole("region", { name: "Liste" });
      const activityRow = list.getByRole("option", {
        name: /^Pharmacie, 7 euros 40, hors plan, /,
      });
      await expect(activityRow).toBeVisible();
      await expect(
        activityRow.locator('img[src="/emoji/1f48a.webp"]'),
      ).toBeVisible();
      await activityRow.click();
      await expect(page).toHaveURL(new RegExp(`[?&]tx=${saved.id}`));
      await expect(
        page.getByRole("heading", { name: "Pharmacie", level: 2 }),
      ).toBeVisible();
      await expectAccessible(page, "Activity, a named expense");

      // Search finds it by its name, highlighted.
      await page
        .getByRole("searchbox", { name: "Rechercher une opération" })
        .fill("pharm");
      await expect(page).toHaveURL(/[?&]q=pharm(&|$)/);
      await expect(list.getByRole("option")).toHaveCount(2);
      await expect(list.locator("mark").first()).toHaveText("Pharm");

      // An edit gives it a line: a new name with Ligne…, picked in the
      // sheet, selected; Enregistrer les modifications saves it.
      // Loaded directly, /add is a full page, not the dialog.
      await page.goto(`/add?edit=${saved.id}`);
      const options = page
        .getByRole("listbox", { name: "C’était quoi ?" })
        .getByRole("option");
      await expect(options.first()).toHaveAccessibleName(/^Pharmacie, /);
      await expect(options.first()).toHaveAttribute("aria-selected", "true");
      await search(page).fill("Pharmacie de garde");
      await page.getByRole("button", { name: "Ligne…" }).click();
      const sheet = page.getByRole("dialog", { name: "Toutes les lignes" });
      await expect(sheet).toBeVisible();
      await expectAccessible(page, "Add, Ligne… on a new name");
      await sheet.getByRole("button", { name: /^Courses/ }).click();
      await expect(sheet).toBeHidden();
      await expect(
        row(page, /^Créer «\s?Pharmacie de garde\s?», Courses/),
      ).toHaveAttribute("aria-selected", "true");
      await page
        .getByRole("button", { name: "Enregistrer les modifications" })
        .click();
      await expect(page).not.toHaveURL(/\/add/);
      expect(
        (await transactions(page)).find((t) => t.id === saved.id),
      ).toMatchObject({
        name: "Pharmacie de garde",
        emoji: "💊",
        lineId: await lineId(page, "Courses"),
      });
      await page.goto("/activity");
      await expect(
        list.getByRole("option", {
          name: /^Pharmacie de garde, 7 euros 40, Courses, /,
        }),
      ).toBeVisible();

      // Leave the plan's figures as the next specs expect them.
      for (const id of [saved.id, second?.id]) {
        if (id) await page.request.delete(`/api/transactions/${id}`);
      }
    });

    test("an unknown edit is an HTTP 404; the page is titled Ajouter", async ({
      page,
    }) => {
      for (const edit of [
        "00000000-0000-4000-8000-0000000000ff",
        "not-an-id",
      ]) {
        const response = await page.request.get(`/add?edit=${edit}`);
        expect(response.status(), edit).toBe(404);
      }
      const known = await page.request.put(
        "/api/transactions/00000000-0000-4000-8000-0000000000fe",
        {
          data: {
            type: "expense",
            amount: 101,
            date: today,
            accountId: await firstAccount(page),
          },
        },
      );
      expect(known.ok(), await known.text()).toBe(true);
      expect(
        (
          await page.request.get(
            "/add?edit=00000000-0000-4000-8000-0000000000fe",
          )
        ).status(),
      ).toBe(200);
      await page.request.delete(
        "/api/transactions/00000000-0000-4000-8000-0000000000fe",
      );
      await page.goto("/add");
      await expect(page).toHaveTitle("Ajouter – Pocket");
    });

    test("compact: two screens, the amount then C’était quoi ?", async ({
      app: page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/add");
      const dialog = page.getByRole("dialog", { name: "Nouvelle dépense" });
      await expect(dialog).toBeVisible();
      // Screen 1: the amount and the keypad, nothing else.
      await expect(search(dialog)).toHaveCount(0);
      const next = dialog.getByRole("button", { name: "Suivant" });
      // Suivant with no amount stays, and says why.
      await next.click();
      await expect(dialog.getByText("Indique un montant")).toBeVisible();
      await expect(search(dialog)).toHaveCount(0);
      for (const key of ["4", "2", "Virgule", "5"]) {
        await dialog.getByRole("button", { name: key, exact: true }).click();
      }
      const amount = dialog.getByRole("textbox", {
        name: /^Montant\s:\s42 euros 50$/,
      });
      await expect(amount).toBeVisible();
      await expectAccessible(page, "Add, compact, screen 1");
      await shoot(page, "add-compact");

      // Escape (or Android's back gesture, the same `cancel`) with an amount
      // asks first, on a direct load too (patterns § Leaving unsaved changes).
      await page.keyboard.press("Escape");
      const discard = page.getByRole("alertdialog", {
        name: /^Abandonner les modifications/,
      });
      await expect(discard).toBeVisible();
      await discard
        .getByRole("button", { name: "Continuer l’édition" })
        .click();
      await expect(discard).toBeHidden();
      await expect(amount).toBeVisible();

      // Screen 2: ← and the amount, the search not focused, the rows.
      await next.click();
      const field = search(dialog);
      await expect(field).toBeVisible();
      await expect(field).not.toBeFocused();
      await expect(
        dialog.getByRole("button", { name: "Retour" }),
      ).toBeFocused();
      await expect(
        dialog.getByRole("button", { name: /^Montant\s:\s42 euros 50$/ }),
      ).toHaveText(/42,50/);
      await expect(row(dialog, NONE)).toBeVisible();
      await expectAccessible(page, "Add, compact, screen 2");
      await shoot(page, "add-compact-what");
      // Escape (back) returns to screen 1 with the amount kept.
      await page.keyboard.press("Escape");
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      await expect(amount).toBeVisible();
      await expect(amount).toBeFocused();
      await next.click();

      // A new name, its emoji button, then Ligne… saves it on a line.
      await field.fill("Boulangerie");
      const create = row(dialog, /^Créer «\s?Boulangerie\s?»/);
      await expect(create).toBeVisible();
      await dialog.getByRole("button", { name: /émoji$/ }).click();
      await expect(page.getByRole("dialog", { name: "Émoji" })).toBeVisible();
      await expectAccessible(page, "Add, compact, the emoji picker");
      await shoot(page, "add-emoji-compact");
      await page.keyboard.press("Escape");
      await expectAccessible(page, "Add, compact, a new name");
      await shoot(page, "add-create-compact");
      await dialog.getByRole("button", { name: "Ligne…" }).click();
      await page
        .getByRole("dialog", { name: "Toutes les lignes" })
        .getByRole("button", { name: /^Courses/ })
        .click();
      await expect(dialog).toBeHidden();
      await expect(page.getByText(/^Courses\s:\s/)).toBeVisible();
      const saved = (await transactions(page)).find((t) => t.amount === 4250);
      expect(saved).toMatchObject({
        name: "Boulangerie",
        lineId: await lineId(page, "Courses"),
      });
      if (saved) await page.request.delete(`/api/transactions/${saved.id}`);
    });

    test("compact direct load: + → digits → Suivant → one row; Plan usable after", async ({
      page,
    }) => {
      // A new tab: no referrer, no history to go back to.
      await page.setViewportSize({ width: 375, height: 812 });
      const before = (await transactions(page)).filter(
        (t) => t.amount === 400,
      ).length;
      await page.goto("/add");
      const dialog = page.getByRole("dialog", { name: "Nouvelle dépense" });
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "4", exact: true }).click();
      // After the digits: Suivant, then one row (quick add § Goals).
      let taps = 0;
      await dialog.getByRole("button", { name: "Suivant" }).click();
      taps++;
      await row(dialog, NONE).click();
      taps++;
      expect(taps).toBe(2);
      await expect(page).toHaveURL(/\/plan$/);
      await expect(page.getByText("Dépense enregistrée")).toBeVisible();
      // The snackbar's undo is reachable: it deletes the expense.
      await page
        .getByRole("button", { name: "Annuler" })
        .click({ timeout: 5_000 });
      await expect
        .poll(
          async () =>
            (await transactions(page)).filter((t) => t.amount === 400).length,
        )
        .toBe(before);
      await expectPlanUsable(page);
    });

    test("compact direct load: Fermer then Abandonner leaves Plan usable", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto("/add");
      const dialog = page.getByRole("dialog", { name: "Nouvelle dépense" });
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "4", exact: true }).click();
      await dialog.getByRole("button", { name: "Fermer" }).click();
      await page.getByRole("button", { name: "Abandonner" }).click();
      await expect(page).toHaveURL(/\/plan$/);
      await expectPlanUsable(page);
    });
  });

/**
 * Plan after Add left: nothing modal is left behind (a hidden `<dialog>`
 * opened with showModal() makes the whole page inert). A Plan control takes
 * focus and a click.
 */
async function expectPlanUsable(page: Page) {
  await expect(page.getByRole("heading", { name: "Plan" })).toBeVisible();
  expect(
    await page.evaluate(() =>
      [...document.querySelectorAll("dialog")].some((d) => d.open),
    ),
  ).toBe(false);
  const button = page.getByRole("button", {
    name: "Ajouter une ligne dans Logement",
  });
  await button.focus();
  await expect(button).toBeFocused();
  await button.click({ timeout: 5_000 });
  await expect(page.getByLabel("Nom", { exact: true })).toBeVisible();
}
