// Add (quick add, Task W2): the amount, then _C’était quoi ?_ where a row
// saves. The dialog's keyboard path (amount, Tab, Enter), the compact two
// steps, a new name with its guessed emoji, a remembered name, a transfer,
// no future date, an edit where a row selects, and a save offline. Axe on
// each state (R38).
//
// Local-first (plan, Task WT1): every test's browser holds its own Pocket's
// store, seeded through the relay with the example world's plan and one
// expense to edit (`quietWorld`), the clock pinned to 10 December 2026. What
// a save wrote is read back from the relay once the browser synced.
import type { Locator, Page } from "@playwright/test";
import { EXPENSE_EMOJIS } from "@pocket/shared";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import {
  expect,
  expectAccessible,
  shotsDir,
  skipShots,
  tabTo,
  test,
} from "./fixtures";
import { quietWorld, relayState, runOnRelay, worldTransaction } from "./store";

/** 09-content § Snackbars, Saved offline (web, after local-first). */
const SAVED_OFFLINE = "Enregistrée dans ce navigateur. Envoi dès que possible.";

/** Today, as the seeded project pins it. */
const today = "2026-12-10";
const tomorrow = "2026-12-11";

/** 12,90 € on Courses, yesterday: the expense the edit test opens. */
const COURSES_1290 = "0000e2e3-0000-4000-8000-000000000001";

test.use({
  seed: quietWorld([
    worldTransaction({
      id: COURSES_1290,
      amount: 1290,
      date: "2026-12-09" as never,
      lineId: exampleIds.lines.courses,
    }),
  ]),
});

type Tx = {
  id: string;
  type: string;
  amount: number;
  date: string;
  lineId: string | null;
  toPotId: string | null;
  name: string | null;
  emoji: string | null;
};

/** The live transactions the relay holds for `pocketId`, the seeded one left out. */
async function transactions(pocketId: string): Promise<Tx[]> {
  return (await relayState(pocketId))
    .all("transaction")
    .filter((t) => t.deletedAt === null && t.id !== COURSES_1290);
}

/** The relay's live transactions once they pass `ready` (this browser synced). */
async function synced(
  pocketId: string,
  ready: (txs: Tx[]) => boolean,
): Promise<Tx[]> {
  let txs: Tx[] = [];
  await expect
    .poll(
      async () => {
        txs = await transactions(pocketId);
        return ready(txs);
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  return txs;
}

function lineId(name: string): string {
  const line = exampleWorld.lines.find((l) => l.name === name);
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
  const dir = shotsDir("web-add");
  if (!dir) return skipShots(page);
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${dir}/${name}-${scheme}.png` });
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test.describe("Add", () => {
  test("the dialog: 12,90, Tab to C’était quoi ?, typing filters, Enter saves on Courses", async ({
    app: page,
    account,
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

    const saved = (
      await synced(account.pocketId, (txs) =>
        txs.some((t) => t.amount === 1290),
      )
    ).filter((t) => t.type === "expense" && t.amount === 1290);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({
      date: today,
      lineId: lineId("Courses"),
      name: null,
    });
  });

  // Keyboard only (WA1): from the page to the saved expense, never a click.
  test("keyboard only: Tab to Ajouter une dépense, 5,55, Tab, cour, Enter saves on Courses", async ({
    app: page,
    account,
  }) => {
    await page.goto("/plan");
    await tabTo(page, page.getByRole("link", { name: "Ajouter une dépense" }));
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/add$/);
    const dialog = page.getByRole("dialog");
    await expect(
      dialog.getByRole("textbox", { name: /^Montant/ }),
    ).toBeFocused();
    await page.keyboard.type("5,55");
    await page.keyboard.press("Tab");
    await expect(search(dialog)).toBeFocused();
    await page.keyboard.type("cour");
    await expect(
      dialog
        .getByRole("listbox", { name: "C’était quoi ?" })
        .getByRole("option")
        .first(),
    ).toHaveAccessibleName(/^Courses, /);
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    const saved = (
      await synced(account.pocketId, (txs) => txs.some((t) => t.amount === 555))
    ).filter((t) => t.type === "expense" && t.amount === 555);
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ lineId: lineId("Courses") });
  });

  test("Annuler in the snackbar deletes what was just saved", async ({
    app: page,
    account,
  }) => {
    const dialog = await openAdd(page);
    await page.keyboard.type("3");
    await row(dialog, NONE).click();
    await expect(page.getByText("Dépense enregistrée")).toBeVisible();
    await synced(account.pocketId, (txs) => txs.some((t) => t.amount === 300));
    await page.getByRole("button", { name: "Annuler" }).click();
    await synced(account.pocketId, (txs) => !txs.some((t) => t.amount === 300));
  });

  test("a refund: with Remboursement on, every row says so before a tap saves it", async ({
    app: page,
    account,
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
    const saved = (
      await synced(account.pocketId, (txs) => txs.some((t) => t.amount === 420))
    ).filter((t) => t.amount === 420 && t.type === "refund");
    expect(saved).toHaveLength(1);
    expect(saved[0]?.lineId).toBe(lineId("Courses"));
  });

  test("a row tapped twice saves once", async ({ app: page, account }) => {
    const dialog = await openAdd(page);
    await page.keyboard.type("3,33");
    // The save is local: the first tap saves and leaves at once.
    await row(dialog, NONE).dblclick();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/plan$/);
    await expect(page.getByText("Dépense enregistrée")).toHaveCount(1);
    const saved = await synced(account.pocketId, (txs) =>
      txs.some((t) => t.amount === 333),
    );
    await page.waitForTimeout(1_000);
    expect(saved.filter((t) => t.amount === 333)).toHaveLength(1);
    expect(
      (await transactions(account.pocketId)).filter((t) => t.amount === 333),
    ).toHaveLength(1);
  });

  test("Forward to Add after a save opens a fresh Add, leaving nothing twice", async ({
    app: page,
    account,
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
    await expect(dialog.getByRole("textbox", { name: /^Montant/ })).toHaveValue(
      "",
    );
    await page.waitForTimeout(1_000);
    await expect(page).toHaveURL(/\/add$/);
    await expect(dialog).toBeVisible();
    await expect(page.getByText("Dépense enregistrée")).toHaveCount(1);
    const saved = (
      await synced(account.pocketId, (txs) => txs.some((t) => t.amount === 222))
    ).filter((t) => t.amount === 222);
    expect(saved).toHaveLength(1);

    await dialog.getByRole("button", { name: "Fermer" }).click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/plan$/);
  });

  test("offline, a save lands in this browser, then reaches the relay back online", async ({
    app: page,
    context,
    account,
  }) => {
    const dialog = await openAdd(page);
    await context.setOffline(true);
    await page.keyboard.type("4,44");
    await row(dialog, NONE).click();
    // 09-content § Snackbars, Saved offline (web, after local-first).
    await expect(dialog).toBeHidden();
    await expect(page.getByText(SAVED_OFFLINE)).toBeVisible();
    await expectAccessible(page, "Add, saved offline");
    await shoot(page, "add-saved-offline");
    expect(
      (await transactions(account.pocketId)).some((t) => t.amount === 444),
    ).toBe(false);

    await context.setOffline(false);
    const saved = await synced(account.pocketId, (txs) =>
      txs.some((t) => t.amount === 444),
    );
    expect(saved.filter((t) => t.amount === 444)).toHaveLength(1);
  });

  // LG-30: the notice offline undoes as the one online does.
  test("offline, Annuler takes the save back before it is ever sent", async ({
    app: page,
    context,
    account,
  }) => {
    const dialog = await openAdd(page);
    await context.setOffline(true);
    await page.keyboard.type("4,46");
    await row(dialog, NONE).click();
    await expect(page.getByText(SAVED_OFFLINE)).toBeVisible();
    await page.getByRole("button", { name: "Annuler" }).click();
    await expect(page.getByText(SAVED_OFFLINE)).toBeHidden();
    await context.setOffline(false);
    // Another save reaches the relay; the undone one never shows there.
    await openAdd(page);
    await page.keyboard.type("4,47");
    await row(page.getByRole("dialog"), NONE).click();
    const live = await synced(account.pocketId, (txs) =>
      txs.some((t) => t.amount === 447),
    );
    expect(live.some((t) => t.amount === 446)).toBe(false);
  });

  // Ledger Y11 (Phase 7, WA2): a sync while Add is open changes the figures
  // in place; what was typed stays, the dialog stays open.
  test("a sync while typing keeps the typed amount and the open dialog", async ({
    app: page,
    account,
  }) => {
    const dialog = await openAdd(page);
    await page.keyboard.type("7,77");
    const courses = row(dialog, /^Courses, .*enregistrer$/);
    const before = await courses
      .getAttribute("aria-label")
      .then(async (label) => label ?? (await courses.textContent()));
    // 10 € on Courses, from another device; back online, this tab syncs.
    await runOnRelay(
      account.pocketId,
      {
        type: "transaction.upsert",
        id: "0000e2e3-0000-4000-8000-0000000000aa" as never,
        body: {
          type: "expense",
          amount: 1000,
          date: today,
          accountId: exampleIds.accounts.compteCourant,
          lineId: exampleIds.lines.courses,
        },
      } as never,
      today as never,
    );
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect
      .poll(async () =>
        courses
          .getAttribute("aria-label")
          .then(async (label) => label ?? (await courses.textContent())),
      )
      .not.toBe(before);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("textbox", { name: /^Montant/ })).toHaveValue(
      "7,77",
    );
  });

  test("a transfer from Compte courant into Voyage", async ({
    app: page,
    account,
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
    const turn = dialog.getByRole("button", { name: "Inverser le sens" });
    await expect(turn).toBeDisabled();
    const voyage = await to
      .locator("option", { hasText: "Voyage" })
      .getAttribute("value");
    expect(voyage).toMatch(/^pot:/);
    await to.selectOption(voyage ?? "");
    // One press turns the two round, another turns them back (LG-28).
    const from = dialog.getByRole("combobox", { name: "De" });
    const current = await from.inputValue();
    await turn.click();
    await expect(from).toHaveValue(voyage ?? "");
    await expect(to).toHaveValue(current);
    await turn.click();
    await expect(from).toHaveValue(current);
    await expect(to).toHaveValue(voyage ?? "");
    await expectAccessible(page, "Add, transfer");
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Virement enregistré")).toBeVisible();

    const transfer = (
      await synced(account.pocketId, (txs) =>
        txs.some((t) => t.amount === 5000),
      )
    ).find((t) => t.type === "transfer" && t.amount === 5000);
    expect(transfer?.toPotId).toBe(voyage?.slice("pot:".length));
  });

  for (const reducedMotion of ["no-preference", "reduce"] as const)
    test(`Add fades out whole before the page takes its URL back (WR9, ${reducedMotion})`, async ({
      app: page,
    }) => {
      await page.emulateMedia({ reducedMotion });
      const dialog = await openAdd(page);
      await page.keyboard.type("8");
      await page.evaluate(() => {
        const add = document.querySelector("dialog[open]") as HTMLElement;
        const seen: { path: string; opacity: number; there: boolean }[] = [];
        const look = () => {
          seen.push({
            path: location.pathname,
            opacity: Number(getComputedStyle(add).opacity),
            there: add.isConnected,
          });
          if (add.isConnected) requestAnimationFrame(look);
        };
        requestAnimationFrame(look);
        Object.assign(window, { seen });
      });
      await dialog.getByRole("button", { name: "Fermer" }).click();
      await page.getByRole("button", { name: "Abandonner" }).click();
      await expect(page).toHaveURL(/\/plan/);
      await expect(dialog).toBeHidden();
      const seen = await page.evaluate(
        () =>
          (
            window as unknown as {
              seen: { path: string; opacity: number; there: boolean }[];
            }
          ).seen,
      );
      // The last frame it was drawn on, it had all but gone, still on /add.
      const last = seen.filter((f) => f.there && f.path === "/add").at(-1);
      expect(last?.opacity).toBeLessThan(0.2);
    });

  test("a future date can't be chosen", async ({ app: page, account }) => {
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
    expect(
      (await transactions(account.pocketId)).some((t) => t.amount === 800),
    ).toBe(false);
    await dialog.getByRole("button", { name: "Fermer" }).click();
    await page.getByRole("button", { name: "Abandonner" }).click();
    await expect(dialog).toBeHidden();
  });

  test("an edit: its own row first and selected, a row selects, no snackbar", async ({
    app: page,
    account,
  }) => {
    const expense = { id: COURSES_1290, lineId: lineId("Courses") };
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
    // Its own page says what Courses has left: only the notice stays away.
    await expect(page.getByRole("article")).toContainText(/Courses\s:/);
    await expect(page.locator(".pocket-snackbar")).toHaveCount(0);
    await expect
      .poll(
        async () =>
          (await relayState(account.pocketId)).get(
            "transaction",
            expense.id as never,
          )?.amount,
      )
      .toBe(1350);
    expect(
      (await relayState(account.pocketId)).get(
        "transaction",
        expense.id as never,
      )?.lineId,
    ).toBe(expense.lineId);
  });

  test("an unnamed hors plan expense keeps its own emoji", async ({
    app: page,
    account,
  }) => {
    const dialog = await openAdd(page);
    await page.keyboard.type("6,11");
    // Its avatar is the button, its picker says what the emoji is for (D14.7).
    await dialog
      .getByRole("button", {
        name: "Émoji de cette dépense, Sans nom, hors plan",
      })
      .click();
    const picker = page.getByRole("dialog", { name: "Émoji de cette dépense" });
    await expect(picker).toHaveAccessibleDescription(
      "Il s’affiche dans Activité. Il n’est pas retenu.",
    );
    const shots = shotsDir("xv-web-rest");
    if (shots) {
      // The picker's entry done, not mid-way (the X1 shot was).
      await animationsDone(page);
      await page.screenshot({ path: `${shots}/add-sans-nom-picker.png` });
    }
    await picker.getByRole("radio", { name: "🥐" }).click();
    await expect(picker).toBeHidden();
    await expect(row(dialog, NONE)).toContainText("Hors plan · avec 🥐");
    const dir = shotsDir("x-web-misc");
    for (const scheme of dir ? (["light", "dark"] as const) : []) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.screenshot({ path: `${dir}/add-sans-nom-${scheme}.png` });
    }
    await row(dialog, NONE).click();
    const saved = await synced(account.pocketId, (txs) =>
      txs.some((t) => t.amount === 611),
    );
    expect(saved.filter((t) => t.amount === 611)).toMatchObject([
      { name: null, emoji: "🥐", lineId: null },
    ]);
  });

  test("a manual emoji replaces the guess before saving hors plan", async ({
    app: page,
    account,
  }) => {
    const dialog = await openAdd(page);
    await page.keyboard.type("6,10");
    await search(dialog).fill("Pharmacie");
    await dialog.getByRole("button", { name: "Changer l’émoji" }).click();
    const picker = page.getByRole("dialog", { name: "Émoji" });
    await picker.getByRole("radio", { name: "🥐" }).click();
    await expect(picker).toBeHidden();
    await expect(dialog).toBeVisible();
    await row(dialog, /^Créer .*Pharmacie/).click();
    const saved = await synced(account.pocketId, (txs) =>
      txs.some((t) => t.amount === 610),
    );
    expect(saved.filter((t) => t.amount === 610)).toMatchObject([
      { name: "Pharmacie", emoji: "🥐", lineId: null },
    ]);
  });

  test("a new name keeps the lines under Créer, and saves on the one pressed (WB-59)", async ({
    app: page,
    account,
  }) => {
    const dialog = await openAdd(page);
    await page.keyboard.type("7,40");
    await page.keyboard.press("Tab");
    await page.keyboard.type("Pharmacie");
    await expect(row(dialog, /^Créer «\s?Pharmacie\s?»/)).toBeVisible();
    await expectAccessible(page, "Add, a new name over the lines");
    await shoot(page, "add-new-name-lines");
    await row(dialog, /^Courses, «\s?Pharmacie\s?», /).click();
    await expect(dialog).toBeHidden();
    const saved = (
      await synced(account.pocketId, (txs) => txs.some((t) => t.amount === 740))
    ).find((t) => t.amount === 740);
    expect(saved).toMatchObject({
      name: "Pharmacie",
      emoji: "💊",
      lineId: exampleIds.lines.courses,
    });
  });

  test("a new name: Créer « Pharmacie » with 💊, then remembered, in Activity and search", async ({
    app: page,
    account,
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
    await expect(create.locator('img[src="/emoji/1f48a.webp"]')).toBeVisible();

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
    const saved = (
      await synced(account.pocketId, (txs) => txs.some((t) => t.amount === 740))
    ).find((t) => t.amount === 740 && t.name === "Pharmacie");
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
    const second = (
      await synced(account.pocketId, (txs) => txs.some((t) => t.amount === 310))
    ).find((t) => t.amount === 310);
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
    await sheet.getByRole("option", { name: /^Courses/ }).click();
    await expect(sheet).toBeHidden();
    await expect(
      row(page, /^Créer «\s?Pharmacie de garde\s?», Courses/),
    ).toHaveAttribute("aria-selected", "true");
    await page
      .getByRole("button", { name: "Enregistrer les modifications" })
      .click();
    await expect(page).not.toHaveURL(/\/add/);
    expect(
      (
        await synced(account.pocketId, (txs) =>
          txs.some((t) => t.name === "Pharmacie de garde"),
        )
      ).find((t) => t.id === saved.id),
    ).toMatchObject({
      name: "Pharmacie de garde",
      emoji: "💊",
      lineId: lineId("Courses"),
    });
    await page.goto("/activity");
    await expect(
      list.getByRole("option", {
        name: /^Pharmacie de garde, 7 euros 40, Courses, /,
      }),
    ).toBeVisible();
  });

  test("an edit that isn't an id is an HTTP 404, one this browser doesn't hold says so; the page is titled Ajouter", async ({
    page,
  }) => {
    expect((await page.request.get("/add?edit=not-an-id")).status()).toBe(404);
    // Any id reaches the page: only this browser's store knows it.
    expect((await page.request.get(`/add?edit=${COURSES_1290}`)).status()).toBe(
      200,
    );
    await page.goto("/add?edit=00000000-0000-4000-8000-0000000000ff");
    await expect(page.getByText("Cette page n’existe pas.")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Aller au plan" }),
    ).toHaveAttribute("href", "/plan");
    await page.goto("/add");
    await expect(page).toHaveTitle("Ajouter – Pocket");
  });

  test("compact: two screens, the amount then C’était quoi ?", async ({
    app: page,
    account,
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
    await discard.getByRole("button", { name: "Continuer l’édition" }).click();
    await expect(discard).toBeHidden();
    await expect(amount).toBeVisible();

    // Screen 2: ← and the amount, the search not focused, the rows.
    await next.click();
    const field = search(dialog);
    await expect(field).toBeVisible();
    await expect(field).not.toBeFocused();
    await expect(dialog.getByRole("button", { name: "Retour" })).toBeFocused();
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
    await dialog
      .getByRole("button", { name: /Émoji, Créer .*Boulangerie/ })
      .click();
    await expect(page.getByRole("dialog", { name: "Émoji" })).toBeVisible();
    await expectAccessible(page, "Add, compact, the emoji picker");
    await shoot(page, "add-emoji-compact");
    await page.keyboard.press("Escape");
    await expectAccessible(page, "Add, compact, a new name");
    await shoot(page, "add-create-compact");
    await dialog.getByRole("button", { name: "Ligne…" }).click();
    await page
      .getByRole("dialog", { name: "Toutes les lignes" })
      .getByRole("option", { name: /^Courses/ })
      .click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(/^Courses\s:\s/)).toBeVisible();
    const saved = (
      await synced(account.pocketId, (txs) =>
        txs.some((t) => t.amount === 4250),
      )
    ).find((t) => t.amount === 4250);
    expect(saved).toMatchObject({
      name: "Boulangerie",
      lineId: lineId("Courses"),
    });
  });

  test("compact direct load: + → digits → Suivant → one row; Plan usable after", async ({
    page,
    account,
  }) => {
    // A new tab: no referrer, no history to go back to.
    await page.setViewportSize({ width: 375, height: 812 });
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
    await synced(account.pocketId, (txs) => !txs.some((t) => t.amount === 400));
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
  await expect(page.locator(".month-header h1")).toHaveAccessibleName(
    /^Décembre, .*en cours\. Choisir un mois\.$/,
  );
  expect(
    await page.evaluate(
      () =>
        // Add's exit plays on an inert picture of it, which is no modal.
        document.querySelector("dialog:modal") !== null,
    ),
  ).toBe(false);
  const button = page.getByRole("button", {
    name: "Ajouter une ligne au plan",
  });
  await button.focus();
  await expect(button).toBeFocused();
  await button.click({ timeout: 5_000 });
  await page.getByRole("menuitem", { name: "Revenu", exact: true }).click();
  await expect(page.getByLabel("Nom", { exact: true })).toBeVisible();
}

for (const reduced of [false, true])
  test(`rapid correction keeps the latest amount visible and focused, reduced motion ${reduced}`, async ({
    app: page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 840 });
    await page.emulateMedia({
      reducedMotion: reduced ? "reduce" : "no-preference",
      colorScheme: reduced ? "dark" : "light",
    });
    const dialog = await openAdd(page);
    const field = dialog.getByRole("textbox", { name: /^Montant/ });

    await page.keyboard.type("4,20");
    await expect(field).toHaveValue("4,20");
    await page.keyboard.press("Backspace");
    await expect(field).toHaveValue("4,2");
    await page.keyboard.type("5");
    await page.keyboard.press("Backspace");
    await page.keyboard.type("0");
    await expect(field).toHaveValue("4,20");
    await expect(field).toBeFocused();
    await expect
      .poll(() =>
        field.evaluate((n) => getComputedStyle(n).webkitTextFillColor),
      )
      .not.toBe("rgba(0, 0, 0, 0)");
    await expect(dialog.locator("[inert][aria-hidden=true]")).toHaveCount(0);

    await page.keyboard.press("Tab");
    await expect(search(dialog)).toBeFocused();
    await expect(field).toHaveValue("4,20");
  });

/** Light and dark into the lane's folder (E2E_SHOTS=1). */
async function shootLane(page: Page, name: string) {
  const dir = shotsDir("web-today");
  if (!dir) return;
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${dir}/${name}-${scheme}.png` });
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test.describe("Add's options and its dialog (polish round)", () => {
  test("WC1: Tab past the last control, then one Escape closes Add", async ({
    app: page,
  }) => {
    const dialog = await openAdd(page);
    for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/\/plan$/);
  });

  test("WT3 at 1280: the options are one-line pick rows", async ({
    app: page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    const dialog = await openAdd(page);
    await page.keyboard.type("8");
    const rows = dialog.locator(".obj-pick");
    await expect(rows).toHaveCount(4);
    // The lock's .pick: 50 high, each row the same (offsetHeight: the
    // dialog's opening scale doesn't count).
    expect(
      await rows.evaluateAll((all) =>
        all.map((el) => (el as HTMLElement).offsetHeight),
      ),
    ).toEqual([50, 50, 50, 50]);
    await expect(dialog.getByRole("combobox", { name: "Compte" })).toHaveValue(
      exampleIds.accounts.compteCourant,
    );
    await dialog
      .getByRole("combobox", { name: "Date" })
      .selectOption({ label: "Hier" });
    await dialog
      .getByRole("textbox", { name: "Note (facultatif)" })
      .fill("Pain");
    await expect(
      dialog.getByRole("textbox", { name: "Note (facultatif)" }),
    ).toHaveValue("Pain");
    await expectAccessible(page, "Add, option rows");
    await shootLane(page, "add-rows-1280");
  });

  test("WT3 at 360: the chip row, each chip opens its sheet", async ({
    app: page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/add");
    const dialog = page.getByRole("dialog", { name: "Nouvelle dépense" });
    await dialog.getByRole("button", { name: "8", exact: true }).click();
    await dialog.getByRole("button", { name: "Suivant" }).click();
    await expect(dialog.locator(".obj-pick")).toHaveCount(0);
    const date = dialog.getByRole("button", { name: "Date : Aujourd’hui" });
    await expect(
      dialog.getByRole("button", { name: "Compte : Compte courant" }),
    ).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Note" })).toBeVisible();
    await expect(
      dialog.getByRole("button", { name: "Étiquettes" }),
    ).toBeVisible();
    // Nothing runs past the window.
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await expectAccessible(page, "Add, compact, the chip row");
    await shootLane(page, "add-chips-360");
    await date.click();
    const sheet = page.getByRole("dialog", { name: "Date" });
    await expect(sheet).toBeVisible();
    await shootLane(page, "add-chips-date-sheet-360");
    // One press is the answer (WB-58): no list to open, no OK.
    await expect(
      sheet.getByRole("button", { name: "Aujourd’hui" }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(sheet.getByRole("button", { name: "OK" })).toBeHidden();
    await expectAccessible(page, "Add, the Date sheet");
    await sheet.getByRole("button", { name: "Hier" }).click();
    await expect(sheet).toBeHidden();
    await expect(
      dialog.getByRole("button", { name: "Date : Hier" }),
    ).toBeVisible();
    // Escape in a sheet closes the sheet only.
    await dialog.getByRole("button", { name: "Note" }).click();
    const more = page.getByRole("dialog", { name: "Plus d’options" });
    await expect(
      more.getByRole("textbox", { name: "Note (facultatif)" }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(more).toBeHidden();
    await expect(dialog).toBeVisible();
  });
});

test.describe("Add on a phone: an invalid save shows its error at the field (WT3)", () => {
  async function phoneAdd(page: Page) {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/add");
    const dialog = page.getByRole("dialog", { name: "Nouvelle dépense" });
    await dialog.getByRole("button", { name: "4", exact: true }).click();
    await dialog.getByRole("button", { name: "2", exact: true }).click();
    await dialog.getByRole("button", { name: "Suivant" }).click();
    return dialog;
  }

  test("a day past today keeps the Date sheet open, its error shown", async ({
    page,
  }) => {
    const dialog = await phoneAdd(page);
    await dialog.getByRole("button", { name: "Date : Aujourd’hui" }).click();
    const sheet = page.getByRole("dialog", { name: "Date" });
    await sheet.getByRole("button", { name: "Autre date…" }).click();
    const field = sheet.getByLabel("Date", { exact: true });
    await field.fill(tomorrow);
    await expect(
      sheet.getByText("La date ne peut pas être dans le futur"),
    ).toBeVisible();
    // OK refuses the day: the sheet stays, the field holds the focus.
    await sheet.getByRole("button", { name: "OK" }).click();
    await expect(sheet).toBeVisible();
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await shootLane(page, "add-refused-day-360");
    // Leaving the sheet drops the refused day: the kept one saves.
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
    const chip = dialog.getByRole("button", { name: "Date : Aujourd’hui" });
    await expect(chip).toBeVisible();
    await expect(chip).toBeFocused();
    // _OK_ gives the focus back to it too (WB-47).
    await chip.click();
    await sheet.getByRole("button", { name: "Autre date…" }).click();
    await field.fill("2026-12-08");
    await sheet.getByRole("button", { name: "OK" }).click();
    await expect(sheet).toBeHidden();
    await expect(
      dialog.getByRole("button", { name: /^Date : / }),
    ).toBeFocused();
    await dialog.getByRole("button", { name: /^Date : / }).click();
    await sheet.getByRole("button", { name: "Aujourd’hui" }).click();
    await expect(sheet).toBeHidden();
    await expect(chip).toBeFocused();
    await row(dialog, NONE).click();
    await expect(page.getByText("Dépense enregistrée")).toBeVisible();
  });

  test("a note too long opens its sheet with the error and the focus", async ({
    page,
  }) => {
    const dialog = await phoneAdd(page);
    await dialog.getByRole("button", { name: "Note" }).click();
    const more = page.getByRole("dialog", { name: "Plus d’options" });
    const note = more.getByRole("textbox", { name: "Note (facultatif)" });
    await note.fill("a".repeat(201));
    await more.getByRole("button", { name: "OK" }).click();
    await expect(more).toBeHidden();
    await row(dialog, NONE).click();
    await expect(more).toBeVisible();
    await expect(note).toBeFocused();
    await expect(note).toHaveAttribute("aria-invalid", "true");
    await expect(dialog).toBeVisible();
  });
});

/** Every finite animation on the page finished, two quiet frames in a row. */
async function animationsDone(page: Page) {
  await page.evaluate(async () => {
    const frame = () =>
      new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    for (let quiet = 0; quiet < 2; ) {
      await frame();
      const running = document
        .getAnimations()
        .filter(
          (a) =>
            a.effect?.getTiming().iterations !== Infinity &&
            a.playState !== "finished",
        );
      if (running.length === 0) quiet++;
      else {
        quiet = 0;
        await Promise.all(running.map((a) => a.finished.catch(() => null)));
      }
    }
  });
}

for (const reducedMotion of ["reduce", "no-preference"] as const) {
  test(`Add rejects malformed whole amounts, keeps grouping editable and persists exact cents (${reducedMotion})`, async ({
    app: page,
    account,
  }) => {
    await page.emulateMedia({ reducedMotion });
    const dialog = await openAdd(page);
    const input = dialog.getByRole("textbox", { name: /^Montant/ });
    await input.fill("42");
    await input.fill("1.234,56,89");
    const dir = shotsDir("web-add");
    if (dir)
      await page.screenshot({ path: `${dir}/malformed-${reducedMotion}.png` });
    await expect(input).toHaveValue("42");
    await input.fill("12 5");
    await expect(input).toHaveValue("42");
    // Exercise the guard before a single-line input strips newlines.
    // Never read or overwrite the user's clipboard.
    const allowed = await input.evaluate((field) => {
      return ["1\n234", "1 234,50"].map((text) => {
        const clipboardData = new DataTransfer();
        clipboardData.setData("text/plain", text);
        return field.dispatchEvent(
          new ClipboardEvent("paste", {
            bubbles: true,
            cancelable: true,
            clipboardData,
          }),
        );
      });
    });
    expect(allowed).toEqual([false, true]);
    await expect(input).toBeFocused();
    await input.fill("");
    await input.pressSequentially("12345");
    await expect(input).toHaveValue("12 345");
    await input.press("Backspace");
    await expect(input).toHaveValue("1 234");
    await input.fill("€1.234,50");
    await expect(input).toHaveValue("1 234,50");
    await row(dialog, NONE).click();
    await expect(dialog).toBeHidden();
    const saved = await synced(account.pocketId, (txs) => txs.length > 0);
    expect(saved).toMatchObject([
      { type: "expense", amount: 123450, lineId: null },
    ]);
  });
}

// The fields' bug row: a key refused in the middle joined what was left.
for (const [typed, shown, cents] of [
  ["12+3,50", "12+3,50", 1550],
  ["1.234,56", "1\u202f234,56", 123456],
] as const) {
  test(`Add reads ${typed} typed key by key, whole`, async ({
    app: page,
    account,
  }) => {
    const dialog = await openAdd(page);
    const input = dialog.getByRole("textbox", { name: /^Montant/ });
    await input.pressSequentially(typed);
    await expect(input).toHaveValue(shown);
    await row(dialog, NONE).click();
    await expect(dialog).toBeHidden();
    const saved = await synced(account.pocketId, (txs) => txs.length > 0);
    expect(saved).toMatchObject([{ type: "expense", amount: cents }]);
  });
}

test("Add never joins what is typed around a key it refuses", async ({
  app: page,
  account,
}) => {
  const dialog = await openAdd(page);
  const input = dialog.getByRole("textbox", { name: /^Montant/ });
  for (const typed of ["15-2,5", "12x34", "12,3456", "12,5,6"]) {
    await input.fill("");
    await input.pressSequentially(typed);
    await expect(input).toHaveValue(typed);
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await row(dialog, NONE).click();
    await expect(input).toBeFocused();
  }
  expect(await transactions(account.pocketId)).toHaveLength(0);
});

test("Add keeps the logical caret through regrouping", async ({
  app: page,
}) => {
  const dialog = await openAdd(page);
  const input = dialog.getByRole("textbox", { name: /^Montant/ });
  for (const key of ["Delete", "Backspace"]) {
    await input.fill("1234,56");
    await input.evaluate((field: HTMLInputElement) =>
      field.setSelectionRange(1, 2),
    );
    await input.press(key);
    await expect(input).toHaveValue("1\u202f234,56");
    // The caret crosses the separator. A second key now reaches a digit.
    await input.press(key);
    await expect(input).toHaveValue(key === "Delete" ? "134,56" : "234,56");
  }
  await input.fill("1234");
  await input.evaluate((field: HTMLInputElement) =>
    field.setSelectionRange(2, 2),
  );
  await input.press("9");
  await expect(input).toHaveValue("19 234");
  await input.press("Backspace");
  await expect(input).toHaveValue("1 234");
});

test("Add refuses to submit a previous amount after an invalid replacement", async ({
  app: page,
  account,
}) => {
  const dialog = await openAdd(page);
  const input = dialog.getByRole("textbox", { name: /^Montant/ });
  await input.fill("42");
  await input.fill("1.234");
  await expect(input).toHaveAccessibleDescription(
    "Deux chiffres après la virgule au maximum",
  );
  await row(dialog, NONE).click();
  await expect(input).toBeFocused();
  expect(await transactions(account.pocketId)).toHaveLength(0);
  await input.fill("21,04");
  await row(dialog, NONE).click();
  const saved = await synced(account.pocketId, (txs) => txs.length > 0);
  expect(saved).toMatchObject([{ amount: 2104 }]);
});

test("Add identifies the closed budget month without preventing a late entry", async ({
  app: page,
  account,
}) => {
  const dialog = await openAdd(page);
  await page.keyboard.type("8,37");
  await dialog
    .getByRole("combobox", { name: "Date" })
    .selectOption({ label: "Autre date…" });
  const date = dialog.getByLabel("Date", { exact: true });
  await date.fill("2026-11-04");
  const notice = dialog.getByText(/^Octobre est clôturé\./);
  await expect(notice).toBeVisible();
  await date.fill("2026-12-07");
  await expect(notice).toBeHidden();
  await date.fill("2026-10-31");
  await expect(notice).toBeVisible();
  await row(dialog, NONE).click();
  await expect(dialog).toBeHidden();
  const txs = await synced(account.pocketId, (rows) =>
    rows.some((tx) => tx.amount === 837),
  );
  expect(txs.filter((tx) => tx.amount === 837)).toMatchObject([
    { date: "2026-10-31", countsFor: "2026-10" },
  ]);
});

test("Add rejects trusted multiline drops before a single-line input can join them", async ({
  app: page,
  account,
}) => {
  const dialog = await openAdd(page);
  const input = dialog.getByRole("textbox", { name: /^Montant/ });
  await dialog.evaluate((host) => {
    const source = document.createElement("span");
    source.textContent = "Montants";
    source.draggable = true;
    source.style.cssText = "position:absolute;bottom:15px;left:8px;z-index:100";
    source.ondragstart = (event) => {
      event.dataTransfer?.setData("text/plain", "12\n345");
    };
    host.append(source);
  });
  const drag = dialog.getByText("Montants", { exact: true });
  for (const before of ["", "42"]) {
    await input.fill(before);
    await drag.dragTo(input);
    await expect(input).toHaveValue(before);
    await expect(input).toHaveAccessibleDescription("Indique un montant");
    await row(dialog, NONE).click();
    await expect(input).toBeFocused();
    expect(await transactions(account.pocketId)).toHaveLength(0);
  }
  await input.fill("12,34");
  await row(dialog, NONE).click();
  const saved = await synced(account.pocketId, (txs) => txs.length > 0);
  expect(saved).toMatchObject([{ amount: 1234 }]);
});

test("Add keeps the caret in front of a normalized leading zero", async ({
  app: page,
  account,
}) => {
  const dialog = await openAdd(page);
  const input = dialog.getByRole("textbox", { name: /^Montant/ });
  await input.fill("102,3");
  await input.evaluate((field: HTMLInputElement) =>
    field.setSelectionRange(0, 0),
  );
  await input.press("Delete");
  await expect(input).toHaveValue("2,3");
  await input.press("9");
  await expect(input).toHaveValue("92,3");
  await row(dialog, NONE).click();
  const saved = await synced(account.pocketId, (txs) => txs.length > 0);
  expect(saved).toMatchObject([{ amount: 9230 }]);
});

test.describe("Add makes, moves and pays back (actions round)", () => {
  const CARREFOUR = "0000e2e3-0000-4000-8000-000000000002";
  const OLD = "0000e2e3-0000-4000-8000-000000000003";
  const LOOSE = "0000e2e3-0000-4000-8000-000000000004";
  test.use({
    viewport: { width: 1280, height: 900 },
    seed: quietWorld([
      worldTransaction({
        id: CARREFOUR,
        amount: 4590,
        date: "2026-12-09" as never,
        name: "Carrefour",
        emoji: "\u{1F6D2}",
        lineId: exampleIds.lines.courses,
        accountId: exampleIds.accounts.livretA,
      }),
      worldTransaction({
        id: LOOSE,
        amount: 1500,
        date: "2026-12-08" as never,
        lineId: null,
      }),
      worldTransaction({
        id: OLD,
        amount: 2000,
        date: "2026-08-20" as never,
        lineId: exampleIds.lines.courses,
      }),
    ]),
  });
  // By its name: another dialog may still be leaving over it.
  const add = (page: Page) =>
    page.getByRole("dialog", { name: /^Nouve(lle dépense|au remboursement)$/ });
  const lines = (page: Page) =>
    page.getByRole("dialog", { name: "Toutes les lignes" });
  const lineSearch = (page: Page) =>
    lines(page).getByRole("combobox", { name: "Rechercher une ligne" });

  test("LG-14: right click on a known name, Ligne…, puts this one on another line", async ({
    app: page,
    account,
  }) => {
    const dialog = await openAdd(page);
    await page.keyboard.type("6,66");
    const known = row(dialog, /^Carrefour, /);
    await known.click({ button: "right" });
    await expect(
      page.getByRole("menuitem", { name: "Changer l’émoji" }),
    ).toBeVisible();
    await shoot(page, "row-menu-1280");
    await page.getByRole("menuitem", { name: "Ligne…" }).click();
    // Its line now is the one marked, in view (LG-19).
    const courses = lines(page).getByRole("option", { name: /^Courses/ });
    await expect(courses).toHaveAttribute("aria-selected", "true");
    await expect(courses).toBeInViewport();
    await expectAccessible(page, "Add, the line sheet");
    await shoot(page, "lines-1280");
    // Typed, then Enter: the first one found (LG-18).
    await lineSearch(page).fill("sorties");
    await page.keyboard.press("Enter");
    await expect(add(page)).toBeHidden();
    const saved = await synced(account.pocketId, (txs) =>
      txs.some((t) => t.amount === 666),
    );
    expect(saved.find((t) => t.amount === 666)).toMatchObject({
      name: "Carrefour",
      lineId: exampleIds.lines.sorties,
    });
  });

  test("LG-17: a line that isn't there is made over the expense, which goes on it", async ({
    app: page,
    account,
  }) => {
    const dialog = await openAdd(page);
    await page.keyboard.type("7,77");
    await search(dialog).fill("Pressing du coin");
    await dialog.getByRole("button", { name: "Ligne…" }).click();
    await lineSearch(page).fill("Pressing");
    await expect(
      lines(page).getByText(/^Aucune ligne pour «\s?Pressing\s?»$/),
    ).toBeVisible();
    await shoot(page, "lines-create-1280");
    await page.keyboard.press("Enter");
    const editor = page.getByRole("dialog", { name: "Nouvelle ligne" });
    const name = editor.getByRole("textbox", { name: "Nom" });
    await expect(name).toHaveValue("Pressing");
    await expectAccessible(page, "Add, a new line over it");
    await shoot(page, "new-line-1280");
    // Cancelled, the expense is as it was.
    await page.keyboard.press("Escape");
    await expect(editor).toBeHidden();
    await expect(dialog.getByRole("textbox", { name: /^Montant/ })).toHaveValue(
      "7,77",
    );
    await dialog.getByRole("button", { name: "Ligne…" }).click();
    await lineSearch(page).fill("Pressing");
    await page.keyboard.press("Enter");
    await editor.getByRole("textbox", { name: /^Montant/ }).fill("30");
    await editor.getByRole("button", { name: "Ajouter au plan" }).click();
    await expect(editor).toBeHidden();
    await expect(add(page)).toBeHidden();
    const saved = await synced(account.pocketId, (txs) =>
      txs.some((t) => t.amount === 777),
    );
    const made = (await relayState(account.pocketId))
      .all("line")
      .find((l) => l.name === "Pressing");
    expect(made).toBeDefined();
    expect(saved.find((t) => t.amount === 777)).toMatchObject({
      name: "Pressing du coin",
      lineId: made?.id,
    });
  });

  test("LG-57: Rembourser in the operation's menu opens Add on its refund", async ({
    app: page,
    account,
  }) => {
    await page.goto("/activity");
    await page.locator(`#operation-${CARREFOUR}`).click();
    await page.getByRole("button", { name: "Plus d’actions" }).click();
    await page.getByRole("menuitem", { name: "Rembourser" }).click();
    await expect(page).toHaveURL(new RegExp(`/add\\?refund=${CARREFOUR}`));
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("textbox", { name: /^Montant/ })).toHaveValue(
      "45,90",
    );
    await expect(row(dialog, /^Carrefour/)).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(dialog.getByRole("combobox", { name: "Compte" })).toHaveValue(
      exampleIds.accounts.livretA,
    );
    await expectAccessible(page, "Add, a refund");
    await shoot(page, "refund-1280");
    await dialog
      .getByRole("button", { name: "Enregistrer", exact: true })
      .click();
    await expect(add(page)).toBeHidden();
    const saved = await synced(account.pocketId, (txs) =>
      txs.some((t) => t.type === "refund"),
    );
    expect(saved.find((t) => t.type === "refund")).toMatchObject({
      amount: 4590,
      name: "Carrefour",
      date: today,
      lineId: exampleIds.lines.courses,
    });
  });

  test("a refund on a phone opens on what it is, the amount above", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/add?refund=${CARREFOUR}`);
    await expect(row(page, /^Carrefour/)).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expectAccessible(page, "Add, a refund, compact");
    await shoot(page, "refund-390");
    // Untouched, closing asks nothing.
    await page.getByRole("button", { name: "Fermer" }).click();
    await expect(page).not.toHaveURL(/\/add/);
  });

  test("AC-45: Add opens on a given account, for an income too", async ({
    page,
  }) => {
    for (const type of ["expense", "income"]) {
      await page.goto(`/add?type=${type}&from=${exampleIds.accounts.livretA}`);
      await expect(page.getByRole("combobox", { name: "Compte" })).toHaveValue(
        exampleIds.accounts.livretA,
      );
    }
  });

  test("WB-45: Escape leaves Add opened as a page, and asks once typed in", async ({
    page,
  }) => {
    await page.goto("/add");
    const amount = page.getByRole("textbox", { name: /^Montant/ });
    await amount.fill("5");
    await page.keyboard.press("Escape");
    const discard = page.getByRole("alertdialog");
    await expect(discard).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(discard).toBeHidden();
    await expect(amount).toHaveValue("5");
    await page.keyboard.press("Escape");
    await discard.getByRole("button", { name: "Abandonner" }).click();
    await expect(page).not.toHaveURL(/\/add/);
  });

  test("LG-23, LG-24: tags as typed; Backspace in the empty field takes the last off", async ({
    app: page,
  }) => {
    const dialog = await openAdd(page);
    const field = dialog.getByRole("textbox", { name: /^Étiquettes/ });
    await field.fill("cadeau");
    await field.press("Enter");
    await field.fill("vacances");
    await field.press("Enter");
    const off = (name: string) =>
      dialog.getByRole("button", { name: new RegExp(`^Retirer.*${name}`) });
    await expect(off("vacances")).toBeVisible();
    await field.press("Backspace");
    await expect(off("vacances")).toHaveCount(0);
    await expect(off("cadeau")).toBeVisible();
  });

  test("LG-58: an edit reaches the months around its day, a closed one named so", async ({
    page,
  }) => {
    await page.goto(`/add?edit=${OLD}`);
    await page.getByRole("button", { name: "Plus d’options" }).click();
    const month = page.getByRole("combobox", { name: /^Compte pour/ });
    const labels = await month.getByRole("option").allTextContents();
    expect(labels.length).toBeGreaterThan(2);
    await expect(month.locator("option:checked")).toHaveCount(1);
  });

  test("LG-60, LG-61: the editor makes a line and offers known names", async ({
    page,
    account,
  }) => {
    await page.goto("/activity");
    await page.locator(`#operation-${CARREFOUR}`).click();
    const form = page.getByRole("article");
    await form.getByRole("textbox", { name: "Nom", exact: true }).fill("Carr");
    await form.getByRole("button", { name: "Carrefour", exact: true }).click();
    await expect(
      form.getByRole("textbox", { name: "Nom", exact: true }),
    ).toHaveValue("Carrefour");
    await form
      .getByRole("combobox", { name: "Ligne", exact: true })
      .selectOption({ label: "Nouvelle ligne…" });
    const editor = page.getByRole("dialog", { name: "Nouvelle ligne" });
    await editor.getByRole("textbox", { name: "Nom" }).fill("Drive");
    await editor.getByRole("textbox", { name: /^Montant/ }).fill("30");
    await editor.getByRole("button", { name: "Ajouter au plan" }).click();
    await expect(editor).toBeHidden();
    await expect(
      form
        .getByRole("combobox", { name: "Ligne", exact: true })
        .locator("option:checked"),
    ).toHaveText("Drive");
    await shoot(page, "editor-new-line-1280");
    await form.getByRole("button", { name: /^Enregistrer/ }).click();
    await expect
      .poll(async () => {
        const state = await relayState(account.pocketId);
        const made = state.all("line").find((l) => l.name === "Drive");
        const tx = state.get("transaction", CARREFOUR as never);
        return made !== undefined && tx?.lineId === made.id;
      })
      .toBe(true);
  });

  test("Changer de ligne: a purchase with no line, from its menu", async ({
    page,
    account,
  }) => {
    await page.goto("/activity");
    await page.locator(`#operation-${LOOSE}`).click();
    await page.getByRole("button", { name: "Plus d’actions" }).click();
    await page.getByRole("menuitem", { name: "Changer de ligne" }).click();
    await expect(
      lines(page).getByRole("option", { name: "Hors plan" }),
    ).toHaveAttribute("aria-selected", "true");
    await lineSearch(page).fill("cadeaux");
    await page.keyboard.press("Enter");
    await expect(lines(page)).toBeHidden();
    await page
      .getByRole("article")
      .getByRole("button", { name: /^Enregistrer/ })
      .click();
    await expect
      .poll(async () => {
        const state = await relayState(account.pocketId);
        return state.get("transaction", LOOSE as never)?.lineId;
      })
      .toBe(lineId("Cadeaux"));
  });

  test("LG-18, LG-19: the line list opens again on the line chosen since", async ({
    page,
    account,
  }) => {
    // The list scrolls: Cadeaux is under its fold.
    await page.setViewportSize({ width: 1280, height: 560 });
    await page.goto("/activity");
    await page.locator(`#operation-${LOOSE}`).click();
    const change = async () => {
      await page.getByRole("button", { name: "Plus d’actions" }).click();
      await page.getByRole("menuitem", { name: "Changer de ligne" }).click();
      await expect(lines(page)).toBeVisible();
    };
    await change();
    await lineSearch(page).fill("cadeaux");
    await page.keyboard.press("Enter");
    await expect(lines(page)).toBeHidden();
    await change();
    const chosen = lines(page).getByRole("option", { name: /^Cadeaux/ });
    await expect(chosen).toHaveAttribute("aria-selected", "true");
    await expect(lineSearch(page)).toHaveAttribute(
      "aria-activedescendant",
      (await chosen.getAttribute("id")) ?? "",
    );
    await expect(chosen).toBeInViewport({ ratio: 1 });
    // Enter keeps it: it isn't Hors plan that is highlighted.
    await page.keyboard.press("Enter");
    await expect(lines(page)).toBeHidden();
    await page
      .getByRole("article")
      .getByRole("button", { name: /^Enregistrer/ })
      .click();
    await expect
      .poll(async () => {
        const state = await relayState(account.pocketId);
        return state.get("transaction", LOOSE as never)?.lineId;
      })
      .toBe(lineId("Cadeaux"));
  });
});
