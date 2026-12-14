// The Phase 2 gate's checks that had no test (hardening plan, Task W6):
// axe on Activity's detail and with a snackbar, Add's interaction count on
// the compact keypad, a manual Compte pour kept through an edit, editing a
// before-Pocket entry, undoing Add from Activity, and the write controls
// offline. On the example world in the browser's store (local-first, Task
// WT1): each test's own Pocket, seeded with the rows it reads; what the
// browser writes is read back from the relay.
import type { Page } from "@playwright/test";
import { expect, expectAccessible, test } from "./fixtures";
import { quietWorld, relayState, worldTransaction } from "./store";

const WORD = "Gatew";
const ROWS = [
  "0000e2e6-0000-4000-8000-000000000001",
  "0000e2e6-0000-4000-8000-000000000002",
];
/** 276,70 € spent before Pocket, on no line (setup's step 5). */
const BEFORE_POCKET = "0000e2e6-0000-4000-8000-000000000003";

test.use({
  seed: quietWorld([
    ...ROWS.map((id, i) =>
      worldTransaction({
        id,
        amount: 1111 * (i + 1),
        description: `${WORD} ${i}`,
      }),
    ),
    worldTransaction({
      id: BEFORE_POCKET,
      amount: 27670,
      // As setup leaves it: today, counting for the budget month (the
      // example world's month starts on the 5th).
      date: "2026-12-10",
      countsFor: "2026-12",
      beforePocket: true,
    }),
  ]),
});

type Tx = {
  id: string;
  type: string;
  amount: number;
  date: string;
  countsFor: string | null;
  lineId: string | null;
  beforePocket: boolean;
  deletedAt: string | null;
};

/** The live transactions the relay holds for `pocketId`. */
async function list(pocketId: string): Promise<Tx[]> {
  return (await relayState(pocketId))
    .all("transaction")
    .filter((t) => t.deletedAt === null);
}

/** The relay's transaction `id` once this browser has sent `ready` of it. */
async function synced(
  pocketId: string,
  id: string,
  ready: (tx: Tx) => boolean,
): Promise<Tx> {
  let found: Tx | undefined;
  await expect
    .poll(
      async () => {
        found = (await list(pocketId)).find((t) => t.id === id);
        return found !== undefined && ready(found);
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  if (!found) throw new Error(`no ${id}`);
  return found;
}

/** The one expense whose amount is `cents`, once this browser sent it. */
async function newest(pocketId: string, cents: number): Promise<Tx> {
  let found: Tx | undefined;
  await expect
    .poll(
      async () => {
        found = (await list(pocketId)).find(
          (t) => t.amount === cents && !t.beforePocket,
        );
        return found !== undefined;
      },
      { timeout: 15_000 },
    )
    .toBe(true);
  if (!found) throw new Error(`no ${cents}`);
  return found;
}

/** Add over the current page, from the navigation, its amount focused. */
async function openAdd(page: Page) {
  await page.getByRole("link", { name: "Ajouter une dépense" }).click();
  const dialog = page.getByRole("dialog", { name: "Nouvelle dépense" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
  return dialog;
}

const rowOf = (page: Page, id: string) =>
  page.locator(`[id="operation-${id}"]`);

test("axe: the detail pane, the compact detail page, a snackbar", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/activity?q=${WORD}`);
  await rowOf(page, ROWS[0] as string).click();
  const detail = page.getByRole("region", { name: "Détail" });
  await expect(detail.getByRole("link", { name: "Modifier" })).toBeVisible();
  await expectAccessible(page, "Activity, the detail pane (1280)");

  // Deleting shows the snackbar with Annuler.
  await rowOf(page, ROWS[1] as string).focus();
  await page.keyboard.press("Delete");
  await expect(page.getByText("Dépense supprimée")).toBeVisible();
  await expectAccessible(page, "Activity, a snackbar showing");
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(rowOf(page, ROWS[1] as string)).toBeVisible();

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(`/activity?q=${WORD}`);
  await rowOf(page, ROWS[0] as string).click();
  await expect(page).toHaveURL(/[?&]tx=/);
  await expect(page.getByRole("button", { name: "Retour" })).toBeVisible();
  await expectAccessible(page, "Activity, the compact detail page");
});

test("compact keypad: at most three interactions after the amount", async ({
  page,
  account,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  // The dock's Add shows on Activity (and Home).
  await page.goto("/activity");
  const dialog = await openAdd(page);
  for (const key of ["6", "Virgule", "4", "2"]) {
    await dialog.getByRole("button", { name: key, exact: true }).click();
  }
  let interactions = 0;
  // Suivant, then a row of C’était quoi ? saves (quick add § Goals).
  await dialog.getByRole("button", { name: "Suivant" }).click();
  interactions++;
  await dialog
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Courses, / })
    .click();
  interactions++;
  expect(interactions).toBeLessThanOrEqual(3);
  await expect(dialog).toBeHidden();
  await expect(page.getByText(/^Courses\s:\s/)).toBeVisible();
  const saved = await newest(account.pocketId, 642);
  expect(saved.lineId).not.toBeNull();
});

test("a manual Compte pour is kept through an edit", async ({
  page,
  account,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/plan");
  const dialog = await openAdd(page);
  await page.keyboard.type("7,31");
  await dialog.getByRole("button", { name: "Plus d’options" }).click();
  const countsFor = dialog.getByRole("combobox", { name: "Compte pour" });
  // The next month: the date's own month comes first.
  const next = await countsFor.locator("option").nth(1).getAttribute("value");
  if (!next) throw new Error("no next month offered");
  await countsFor.selectOption(next);
  await dialog
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Sans nom, hors plan/ })
    .click();
  await expect(dialog).toBeHidden();
  const saved = await newest(account.pocketId, 731);
  expect(saved.countsFor).toBe(next);

  // Edited later: the month chosen by hand shows and stays.
  await page.goto(`/add?edit=${saved.id}`);
  const edit = page.getByRole("combobox", { name: "Compte pour" });
  await expect(edit).toHaveValue(next);
  await page.getByRole("textbox", { name: /^Montant/ }).fill("8,31");
  await page
    .getByRole("button", { name: "Enregistrer les modifications" })
    .click();
  await expect(page).not.toHaveURL(/\/add/);
  const after = await synced(
    account.pocketId,
    saved.id,
    (t) => t.amount === 831,
  );
  expect(after).toMatchObject({ amount: 831, countsFor: next });
});

test("a before-Pocket entry: only its amount and line can change", async ({
  page,
  account,
}) => {
  const entry = (await list(account.pocketId)).find(
    (t) => t.id === BEFORE_POCKET,
  );
  if (!entry) throw new Error("no before-Pocket entry");

  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/add?edit=${entry.id}`);
  await expect(
    page.getByRole("heading", { name: "Modifier la dépense" }),
  ).toBeVisible();
  const amount = page.getByRole("textbox", { name: /^Montant/ });
  await expect(amount).toHaveValue("276,70");
  // Amount and line only (add.md § Edit mode).
  await expect(page.getByRole("radiogroup", { name: "Type" })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Compte" })).toHaveCount(0);
  await expect(page.getByRole("combobox", { name: "Date" })).toHaveCount(0);
  await expect(
    page.getByRole("textbox", { name: "Note (facultatif)" }),
  ).toHaveCount(0);
  // Lines only: no name to give it.
  const what = page.getByRole("listbox", { name: "C’était quoi ?" });
  await page.getByRole("combobox", { name: "C’était quoi ?" }).fill("Cour");
  await expect(what.getByRole("option", { name: /^Créer/ })).toHaveCount(0);
  await amount.fill("250");
  await what.getByRole("option", { name: /^Courses, / }).click();
  await page
    .getByRole("button", { name: "Enregistrer les modifications" })
    .click();
  await expect(page).not.toHaveURL(/\/add/);
  const after = await synced(
    account.pocketId,
    entry.id,
    (t) => t.amount === 25000,
  );
  expect(after).toMatchObject({
    amount: 25000,
    beforePocket: true,
    date: entry.date,
    countsFor: entry.countsFor,
  });
  expect(after?.lineId).not.toBeNull();
});

test("Annuler on Add's snackbar while on Activity removes the row", async ({
  page,
  account,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/activity?q=${WORD}`);
  const rows = page.getByRole("region", { name: "Liste" }).getByRole("option");
  await expect(rows).toHaveCount(2);
  const dialog = await openAdd(page);
  await page.keyboard.type("9,13");
  await dialog.getByLabel("Note (facultatif)").fill(`${WORD} annulée`);
  await dialog
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Sans nom, hors plan/ })
    .click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`/activity\\?q=${WORD}$`));
  await expect(rows).toHaveCount(3);
  const added = await newest(account.pocketId, 913);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(rows).toHaveCount(2);
  await expect
    .poll(async () =>
      (await list(account.pocketId)).some((t) => t.id === added.id),
    )
    .toBe(false);
});

test("offline: the banner, Modifier waits for the network, deleting and Add's save land in this browser", async ({
  page,
  context,
  account,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/activity?q=${WORD}&tx=${ROWS[0]}`);
  const detail = page.getByRole("region", { name: "Détail" });
  await expect(detail.getByRole("link", { name: "Modifier" })).toBeVisible();
  const banner = page.getByText(
    "Pas de connexion. Les modifications sont gardées dans ce navigateur et seront envoyées plus tard.",
  );

  await context.setOffline(true);
  try {
    await expect(banner).toBeVisible();
    // Modifier opens Add's page: a navigation, which needs the network.
    await expect(
      detail.getByRole("button", { name: "Modifier" }),
    ).toBeDisabled();
    await detail.getByRole("button", { name: "Plus d’actions" }).click();
    await expect(
      page.getByRole("menuitem", { name: "Supprimer" }),
    ).not.toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Escape");
    // Delete on a row lands in this browser's store (local-first, WT1).
    await rowOf(page, ROWS[1] as string).focus();
    await page.keyboard.press("Delete");
    await expect(page.getByText("Dépense supprimée")).toBeVisible();
    await expect(rowOf(page, ROWS[1] as string)).toHaveCount(0);
  } finally {
    await context.setOffline(false);
  }
  await expect(banner).toBeHidden();
  // Back online, the deletion reaches the relay.
  await expect
    .poll(
      async () => (await list(account.pocketId)).some((t) => t.id === ROWS[1]),
      { timeout: 15_000 },
    )
    .toBe(false);

  // Add opened offline (its button stays enabled, pocket-controls § Add
  // button): the save lands in this browser and goes once the network is
  // back (local-first; 09-content § Snackbars, Saved offline).
  await context.setOffline(true);
  try {
    await expect(banner).toBeVisible();
    const add = page.getByRole("link", { name: "Ajouter une dépense" });
    await expect(add).not.toHaveAttribute("aria-disabled", "true");
    const dialog = await openAdd(page);
    await page.keyboard.type("5");
    await dialog
      .getByRole("listbox", { name: "C’était quoi ?" })
      .getByRole("option", { name: /^Sans nom, hors plan/ })
      .click();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByText("Enregistrée dans ce navigateur. Envoi dès que possible."),
    ).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
  await newest(account.pocketId, 500);
});
