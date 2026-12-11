// The Phase 2 gate's checks that had no test (hardening plan, Task W6):
// axe on Activity's detail and with a snackbar, Add's interaction count on
// the compact keypad, a manual Compte pour kept through an edit, editing a
// before-Pocket entry, undoing Add from Activity, and the write controls
// offline. Runs on the example plan plan.spec.ts left; removes what it wrote.
import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { createDb, sql } from "@pocket/db";
import { POCKET_TIME_ZONE, todayIn } from "@pocket/shared";
import { expect, expectAccessible, test } from "./fixtures";

const WORD = "Gatew";
const ROWS = [randomUUID(), randomUUID()];
/** Rows the tests write through Add: removed at the end. */
const written = new Set<string>(ROWS);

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

async function list(page: Page, q = ""): Promise<Tx[]> {
  const r = await page.request.get(
    `/api/transactions${q ? `?q=${encodeURIComponent(q)}` : ""}`,
  );
  expect(r.ok()).toBe(true);
  const { transactions } = (await r.json()) as { transactions: Tx[] };
  return transactions.filter((t) => t.deletedAt === null);
}

/** The one expense whose amount is `cents` among those written here. */
async function newest(page: Page, cents: number): Promise<Tx> {
  let found: Tx | undefined;
  await expect
    .poll(async () => {
      found = (await list(page)).find(
        (t) => t.amount === cents && !t.beforePocket,
      );
      return found !== undefined;
    })
    .toBe(true);
  if (!found) throw new Error(`no ${cents}`);
  written.add(found.id);
  return found;
}

test.beforeAll(async ({ request }) => {
  const r = await request.get("/api/accounts");
  const { accounts } = (await r.json()) as {
    accounts: { id: string; kind: string }[];
  };
  const account = accounts.find((a) => a.kind !== "loan");
  if (!account) throw new Error("no account");
  const today = todayIn(POCKET_TIME_ZONE, new Date());
  for (const [i, id] of ROWS.entries()) {
    const put = await request.put(`/api/transactions/${id}`, {
      data: {
        type: "expense",
        amount: 1111 * (i + 1),
        date: today,
        accountId: account.id,
        description: `${WORD} ${i}`,
      },
    });
    expect(put.status(), await put.text()).toBe(201);
  }
});

test.afterAll(async () => {
  const db = createDb(String(process.env.DATABASE_URL));
  try {
    const ids = sql.join(
      [...written].map((id) => sql`${id}`),
      sql`, `,
    );
    await db.execute(
      sql`delete from transaction_tags where transaction_id in (${ids})`,
    );
    await db.execute(sql`delete from transactions where id in (${ids})`);
  } finally {
    await db.$client.end();
  }
});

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
  const saved = await newest(page, 642);
  expect(saved.lineId).not.toBeNull();
});

test("a manual Compte pour is kept through an edit", async ({ page }) => {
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
  const saved = await newest(page, 731);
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
  const after = (await list(page)).find((t) => t.id === saved.id);
  expect(after).toMatchObject({ amount: 831, countsFor: next });
});

test("a before-Pocket entry: only its amount and line can change", async ({
  page,
}) => {
  const r = await page.request.post("/api/setup/before-pocket", {
    data: { lines: [], spent: [{ lineId: null, amount: 27670 }] },
  });
  expect(r.ok(), await r.text()).toBe(true);
  const [entry] = ((await r.json()) as { transactions: Tx[] }).transactions;
  if (!entry) throw new Error("no before-Pocket entry");
  written.add(entry.id);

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
  const after = (await list(page)).find((t) => t.id === entry.id);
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
  written.add((await newest(page, 913)).id);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(rows).toHaveCount(2);
});

test("offline: the banner, and Add's and Activity's writes are off", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`/activity?q=${WORD}&tx=${ROWS[0]}`);
  const detail = page.getByRole("region", { name: "Détail" });
  await expect(detail.getByRole("link", { name: "Modifier" })).toBeVisible();
  const banner = page.getByText(
    "Pas de connexion. Les modifications ne sont pas enregistrées.",
  );

  await context.setOffline(true);
  try {
    await expect(banner).toBeVisible();
    await expect(
      detail.getByRole("button", { name: "Modifier" }),
    ).toBeDisabled();
    await detail.getByRole("button", { name: "Plus d’actions" }).click();
    await expect(
      page.getByRole("menuitem", { name: "Supprimer" }),
    ).toHaveAttribute("aria-disabled", "true");
    await page.keyboard.press("Escape");
    // Delete on a row does nothing offline.
    await rowOf(page, ROWS[1] as string).focus();
    await page.keyboard.press("Delete");
    await page.waitForTimeout(300);
    await expect(page.getByText("Dépense supprimée")).toHaveCount(0);
  } finally {
    await context.setOffline(false);
  }
  await expect(banner).toBeHidden();

  // Add opened online, then the connection drops: the rows don't save.
  const dialog = await openAdd(page);
  await context.setOffline(true);
  try {
    await page.keyboard.type("5");
    await expect(
      dialog
        .getByRole("listbox", { name: "C’était quoi ?" })
        .getByRole("option", { name: /^Sans nom, hors plan/ }),
    ).toHaveAttribute("aria-disabled", "true");
    await expect(dialog.getByText(/Pas de connexion\./)).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});
