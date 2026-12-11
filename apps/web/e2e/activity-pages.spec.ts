// Activity's search results after the first page (hardening plan, Task W2):
// the pages loaded as the list scrolls follow a refresh, so the list and
// its summary row always count the same rows. Runs on the example plan
// plan.spec.ts left (its accounts and start day) and removes what it wrote.
import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { createDb, sql } from "@pocket/db";
import { POCKET_TIME_ZONE, todayIn } from "@pocket/shared";
import { expect, test } from "./fixtures";

const WORD = "Pagew";
const COUNT = 60;

test.beforeAll(async ({ request }) => {
  const accounts = await request.get("/api/accounts");
  expect(accounts.ok()).toBe(true);
  const { accounts: list } = (await accounts.json()) as {
    accounts: { id: string; kind: string }[];
  };
  const account = list.find((a) => a.kind !== "loan");
  if (!account) throw new Error("no account to log on");
  const today = todayIn(POCKET_TIME_ZONE, new Date());
  for (let i = 0; i < COUNT; i++) {
    const put = await request.put(`/api/transactions/${randomUUID()}`, {
      data: {
        type: "expense",
        amount: 100 + i,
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
    const like = `${WORD}%`;
    await db.execute(
      sql`delete from transaction_tags where transaction_id in
        (select id from transactions where description like ${like})`,
    );
    await db.execute(
      sql`delete from transactions where description like ${like}`,
    );
  } finally {
    await db.$client.end();
  }
});

/** Scrolls the list until every result has loaded. */
async function loadAll(page: Page, expected: number) {
  const rows = page.getByRole("region", { name: "Liste" }).getByRole("option");
  await expect(async () => {
    await rows.last().scrollIntoViewIfNeeded();
    expect(await rows.count()).toBe(expected);
  }).toPass({ timeout: 10_000 });
}

test("pages after the first follow an add and an edit", async ({ page }) => {
  await page.goto(`/activity?q=${WORD}`);
  const list = page.getByRole("region", { name: "Liste" });
  const rows = list.getByRole("option");
  const summary = list.getByRole("status");
  await expect(summary).toHaveText(/^60 opérations,/);
  await expect(rows).toHaveCount(50);
  await loadAll(page, 60);

  // Selecting rows (a click, arrow keys from large) changes only `?tx=`:
  // the loaded pages stay, nothing is listed again.
  let lists = 0;
  page.on("request", (r) => {
    if (r.method() === "GET" && /\/api\/transactions\?/.test(r.url())) {
      lists++;
    }
  });
  const last = rows.last();
  await last.click();
  await expect(page).toHaveURL(/[?&]tx=/);
  await expect(last).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await rows.first().click();
  await expect(rows.first()).toHaveAttribute("aria-selected", "true");
  await page.waitForTimeout(1_000);
  expect(lists).toBe(0);
  await expect(rows).toHaveCount(60);

  // A matching expense logged from Add over the list: 61 everywhere.
  await page.getByRole("link", { name: "Ajouter une dépense" }).click();
  const add = page.getByRole("dialog", { name: "Nouvelle dépense" });
  await expect(add).toBeVisible();
  await page.keyboard.type("5");
  await add.getByLabel("Note (facultatif)").fill(`${WORD} neuve`);
  await add
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Sans nom, hors plan/ })
    .click();
  await expect(add).toBeHidden();
  await expect(summary).toHaveText(/^61 opérations,/);
  await expect(rows).toHaveCount(61);

  // A row from the second page, edited: its new amount shows.
  const first = await page.request.get(`/api/transactions?q=${WORD}`);
  const { nextCursor } = (await first.json()) as { nextCursor: string };
  const second = await page.request.get(
    `/api/transactions?q=${WORD}&cursor=${encodeURIComponent(nextCursor)}`,
  );
  const { transactions } = (await second.json()) as {
    transactions: { id: string }[];
  };
  const id = transactions.at(-1)?.id;
  if (!id) throw new Error("no second page");
  const row = page.locator(`[id="operation-${id}"]`);
  await row.scrollIntoViewIfNeeded();
  await row.click();
  await expect(page).toHaveURL(new RegExp(`[?&]tx=${id}`));
  await page.getByRole("link", { name: "Modifier" }).click();
  const edit = page.getByRole("dialog", { name: "Modifier la dépense" });
  await expect(edit).toBeVisible();
  await edit.getByRole("textbox", { name: /^Montant/ }).fill("77,77");
  await edit
    .getByRole("button", { name: "Enregistrer les modifications" })
    .click();
  await expect(edit).toBeHidden();
  // 100…159 cents, 5 € more, and 1 € become 77,77 €.
  await expect(summary).toHaveText(/159,47/);
  await expect(row).toHaveAccessibleName(/(^|, )77 euros 77, /);
  await expect(rows).toHaveCount(61);
});
