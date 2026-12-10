// Add (phase plan, Task W4), on the example plan plan.spec.ts entered by
// hand (the config runs it first): log 12,90 € on Courses from the sidebar
// in at most three interactions after the amount, a transfer into the
// Voyage pot, no future date, and an edit with no snackbar after it.
import { mkdirSync } from "node:fs";
import type { Page } from "@playwright/test";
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
    test("12,90 on Courses from the sidebar: three interactions at most", async ({
      app: page,
    }) => {
      const dialog = await openAdd(page);
      await page.keyboard.type("12,90");
      await expect(
        dialog.getByRole("textbox", { name: /^Montant\s:\s12 euros 90$/ }),
      ).toHaveValue("12,90");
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
      await expect(
        dialog.getByRole("textbox", { name: /^Montant/ }),
      ).toHaveValue("12,90");

      let interactions = 0;
      const line = dialog
        .getByRole("group", { name: "Ligne" })
        .getByRole("button", { name: /^Courses/ });
      await line.click();
      interactions++;
      await expect(line).toHaveAttribute("aria-pressed", "true");
      await dialog.getByRole("button", { name: "Enregistrer" }).click();
      interactions++;
      expect(interactions).toBeLessThanOrEqual(3);

      // Back on the page underneath, with the snackbar.
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL(/\/plan$/);
      await expect(page.getByText("Dépense enregistrée")).toBeVisible();

      const saved = (await transactions(page)).filter(
        (t) => t.type === "expense" && t.amount === 1290,
      );
      expect(saved).toHaveLength(1);
      expect(saved[0]?.date).toBe(today);
      expect(saved[0]?.lineId).not.toBeNull();
    });

    test("Annuler in the snackbar deletes what was just saved", async ({
      app: page,
    }) => {
      const dialog = await openAdd(page);
      await page.keyboard.type("3");
      await dialog.getByRole("button", { name: "Enregistrer" }).click();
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

    test("nothing leaves while the save is in flight", async ({
      app: page,
    }) => {
      // The server holds the save until the test lets it go.
      let release = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      await page.route("**/api/transactions/*", async (route) => {
        if (route.request().method() === "PUT") await held;
        await route.continue();
      });
      const dialog = await openAdd(page);
      await page.keyboard.type("3,33");
      await dialog.getByRole("button", { name: "Enregistrer" }).click();
      await expect(dialog.locator('button[aria-busy="true"]')).toBeVisible();

      // Read-only while saving (patterns § Saving states): Fermer, Annuler
      // and Escape do nothing, nothing asks to abandon.
      await dialog.getByRole("button", { name: "Fermer" }).click();
      await dialog.getByRole("button", { name: "Annuler" }).click();
      await page.keyboard.press("Escape");
      await page.waitForTimeout(300);
      await expect(dialog).toBeVisible();
      await expect(page.getByRole("alertdialog")).toHaveCount(0);
      await expect(page).toHaveURL(/\/add$/);

      release();
      await expect(dialog).toBeHidden();
      await expect(page).toHaveURL(/\/plan$/);
      await expect(page.getByText("Dépense enregistrée")).toBeVisible();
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
      await dialog.getByRole("button", { name: "Enregistrer" }).click();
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
      await dialog.getByRole("button", { name: "Enregistrer" }).click();
      await expect(dialog.locator('button[aria-busy="true"]')).toBeVisible();
      // patterns § Saving states: the form stays, with its values, and says so.
      await expect(
        dialog.getByText("Le serveur ne répond pas. Réessaie dans un moment."),
      ).toBeVisible({ timeout: 20_000 });
      await expect(dialog.locator('button[aria-busy="true"]')).toHaveCount(0);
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
      // Saving keeps the dialog open on the refused day; nothing is written.
      await dialog.getByRole("button", { name: "Enregistrer" }).click();
      await expect(dialog).toBeVisible();
      await expect(date).toBeFocused();
      expect((await transactions(page)).some((t) => t.amount === 800)).toBe(
        false,
      );
      await dialog.getByRole("button", { name: "Fermer" }).click();
      await page.getByRole("button", { name: "Abandonner" }).click();
      await expect(dialog).toBeHidden();
    });

    test("an edit: pre-filled, Hors plan first, no snackbar", async ({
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
      const chips = page
        .getByRole("group", { name: "Ligne" })
        .getByRole("button");
      await expect(chips.first()).toHaveText("Hors plan");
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
      await page
        .getByRole("button", { name: "Enregistrer", exact: true })
        .click();
      await expect(page).not.toHaveURL(/\/add/);
      await expect(page.getByText("Dépense enregistrée")).toHaveCount(0);
      expect(
        (await transactions(page)).find((t) => t.id === expense.id)?.amount,
      ).toBe(1350);
    });

    test("a named expense: Pharmacie and 💊, from Add to Activity, its detail and search", async ({
      app: page,
    }) => {
      const dialog = await openAdd(page);
      await page.keyboard.type("7,40");
      // Dépense, no line: the row Nom (facultatif), its emoji button first.
      const name = dialog.getByRole("textbox", { name: "Nom (facultatif)" });
      await expect(name).toBeVisible();
      await expect(name).toHaveAttribute("placeholder", "Ajouter un nom");
      await expect(name).toHaveAttribute("maxlength", "60");
      const emojiButton = dialog.getByRole("button", {
        name: "Choisir un émoji",
      });
      // Tab order: … the line chips, the emoji button, the name, Compte.
      await emojiButton.focus();
      await page.keyboard.press("Tab");
      await expect(name).toBeFocused();

      // The picker: a radio grid, Aucun émoji first and checked.
      await emojiButton.click();
      const picker = page.getByRole("dialog", { name: "Émoji" });
      await expect(picker).toBeVisible();
      const none = picker.getByRole("radio", { name: "Aucun émoji" });
      await expect(none).toBeFocused();
      await expect(none).toHaveAttribute("aria-checked", "true");
      // _Aucun émoji_, then the set.
      await expect(picker.getByRole("radio")).toHaveCount(
        EXPENSE_EMOJIS.length + 1,
      );
      await expectAccessible(page, "Add, the emoji picker");
      await shoot(page, "add-emoji-expanded");
      // Arrow keys move without picking; Escape closes, Add stays.
      await page.keyboard.press("ArrowRight");
      await expect(picker.getByRole("radio", { name: "🥖" })).toBeFocused();
      await page.keyboard.press("Escape");
      await expect(picker).toBeHidden();
      await expect(dialog).toBeVisible();
      await expect(emojiButton).toBeFocused();
      // Enter picks and closes: 💊 is in the third row, first column.
      await emojiButton.click();
      // The picker focuses its checked cell on open: wait, or a key is lost.
      await expect(none).toBeFocused();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await expect(picker.getByRole("radio", { name: "💊" })).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(picker).toBeHidden();
      const changeEmoji = dialog.getByRole("button", {
        name: "Changer l’émoji",
      });
      await expect(changeEmoji).toBeFocused();
      // 💊 drawn as its Fluent image (quick add § Emoji).
      await expect(
        changeEmoji.locator('img[src="/emoji/1f48a.webp"]'),
      ).toBeVisible();

      // Enter in the name field saves.
      await name.fill("Pharmacie");
      await expectAccessible(page, "Add, a named expense");
      await shoot(page, "add-named-expanded");
      await name.press("Enter");
      await expect(dialog).toBeHidden();
      await expect(page.getByText("Dépense enregistrée")).toBeVisible();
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

      // Activity: titled by its name, Hors plan under it, the emoji in the
      // dashed circle; spoken name, amount, then hors plan.
      await page.goto("/activity");
      const list = page.getByRole("region", { name: "Liste" });
      const row = list.getByRole("option", {
        name: /^Pharmacie, 7 euros 40, hors plan, /,
      });
      await expect(row).toBeVisible();
      await expect(row.locator('img[src="/emoji/1f48a.webp"]')).toBeVisible();
      await expect(row).toContainText("Hors plan");
      await row.click();
      await expect(page).toHaveURL(new RegExp(`[?&]tx=${saved.id}`));
      await expect(
        page.getByRole("heading", { name: "Pharmacie", level: 2 }),
      ).toBeVisible();
      await expect(
        page.getByText("Dépense hors plan, aujourd’hui"),
      ).toBeVisible();
      await expectAccessible(page, "Activity, a named expense");
      await shoot(page, "activity-named-expanded");

      // Search finds it by its name, highlighted.
      await page
        .getByRole("searchbox", { name: "Rechercher une opération" })
        .fill("pharm");
      await expect(page).toHaveURL(/[?&]q=pharm(&|$)/);
      await expect(list.getByRole("option")).toHaveCount(1);
      await expect(list.locator("mark").first()).toHaveText("Pharm");
      await expectAccessible(page, "Activity, search by name");
      await shoot(page, "activity-named-search-expanded");

      // Given a line later: the line's row, the name under it.
      // Loaded directly, /add is a full page, not the dialog.
      await page.goto(`/add?edit=${saved.id}`);
      const edit = page;
      await expect(
        edit.getByRole("textbox", { name: "Nom (facultatif)" }),
      ).toHaveValue("Pharmacie");
      await expect(
        edit.getByRole("button", { name: "Changer l’émoji" }),
      ).toBeVisible();
      await edit
        .getByRole("group", { name: "Ligne" })
        .getByRole("button", { name: /^Courses/ })
        .click();
      // Choosing a line hides the row and keeps what was typed.
      await expect(
        edit.getByRole("textbox", { name: "Nom (facultatif)" }),
      ).toHaveCount(0);
      await edit
        .getByRole("button", { name: "Enregistrer", exact: true })
        .click();
      await expect(page).not.toHaveURL(/\/add/);
      const withLine = (await transactions(page)).find(
        (t) => t.id === saved.id,
      );
      expect(withLine).toMatchObject({ name: "Pharmacie", emoji: "💊" });
      expect(withLine?.lineId).not.toBeNull();
      await page.goto("/activity");
      // Quick add: titled by its name, the line under it, 💊 on the group's
      // fill. (W2 rewrites this spec for the two-step Add.)
      const onLine = list.getByRole("option", {
        name: /^Pharmacie, 7 euros 40, Courses, /,
      });
      await expect(onLine).toBeVisible();

      // An expense with only an amount: a plain Hors plan row.
      const plain = await openAdd(page);
      await page.keyboard.type("2,15");
      await page.keyboard.press("Enter");
      await expect(plain).toBeHidden();
      await page.goto("/activity");
      const plainRow = list.getByRole("option", {
        name: /^Hors plan, 2 euros 15, /,
      });
      await expect(plainRow).toBeVisible();
      await expect(plainRow).not.toContainText("💊");
      const plainSaved = (await transactions(page)).find(
        (t) => t.amount === 215,
      );
      expect(plainSaved).toMatchObject({ name: null, emoji: null });

      // Compact: the same row above the keypad, and the picker.
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/add");
      const compact = page.getByRole("dialog", { name: "Nouvelle dépense" });
      await compact.getByRole("button", { name: "7", exact: true }).click();
      await compact
        .getByRole("textbox", { name: "Nom (facultatif)" })
        .fill("Boulangerie");
      await expectAccessible(page, "Add, compact, a named expense");
      await shoot(page, "add-named-compact");
      await compact.getByRole("button", { name: "Choisir un émoji" }).click();
      await expect(page.getByRole("dialog", { name: "Émoji" })).toBeVisible();
      await expectAccessible(page, "Add, compact, the emoji picker");
      await shoot(page, "add-emoji-compact");
      await page.keyboard.press("Escape");
      await compact.getByRole("button", { name: "Fermer" }).click();
      await page.getByRole("button", { name: "Abandonner" }).click();
      await expect(compact).toBeHidden();
      await page.goto(`/activity?tx=${saved.id}`);
      // Its name titles the detail; the line is its first row.
      await expect(
        page.getByRole("heading", { name: "Pharmacie", level: 2 }),
      ).toBeVisible();
      await shoot(page, "activity-named-line-compact");

      // Leave the plan's figures as the next specs expect them.
      for (const id of [saved.id, plainSaved?.id]) {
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

    test("compact: a full page with the keypad", async ({ app: page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/add");
      const dialog = page.getByRole("dialog", { name: "Nouvelle dépense" });
      await expect(dialog).toBeVisible();
      for (const key of ["4", "2", "Virgule", "5"]) {
        await dialog.getByRole("button", { name: key, exact: true }).click();
      }
      const amount = dialog.getByRole("textbox", {
        name: /^Montant\s:\s42 euros 50$/,
      });
      await expect(amount).toBeVisible();
      await expectAccessible(page, "Add, compact");
      await shoot(page, "add-compact");

      // Escape (or Android's back gesture, the same `cancel`) with changes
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
      await expect(dialog).toBeVisible();
      await expect(amount).toBeVisible();
      await expect(page).toHaveURL(/\/add$/);
    });

    test("compact direct load: saving leaves Plan usable", async ({ page }) => {
      // A new tab: no referrer, no history to go back to.
      await page.setViewportSize({ width: 375, height: 812 });
      const before = (await transactions(page)).filter(
        (t) => t.amount === 400,
      ).length;
      await page.goto("/add");
      const dialog = page.getByRole("dialog", { name: "Nouvelle dépense" });
      await expect(dialog).toBeVisible();
      await dialog.getByRole("button", { name: "4", exact: true }).click();
      await dialog
        .getByRole("button", { name: "Enregistrer", exact: true })
        .click();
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
