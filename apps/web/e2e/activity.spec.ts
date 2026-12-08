// Activity (phase 2 plan, Task A4): two expenses logged through the API,
// found by amount, deleted from the row's menu and put back with Annuler.
//
// Files run in name order on one database, and plan.spec expects a fresh
// one (Premiers pas at step 1). This test leaves setup for later so the app
// opens on its screens, then puts the database back as it found it: the rows
// it wrote are removed and the settings row gets its setup state back.
import { randomUUID } from "node:crypto";
import { createDb, sql } from "@pocket/db";
import { POCKET_TIME_ZONE, todayIn } from "@pocket/shared";
import { expect, expectAccessible, test } from "./fixtures";

const ACCOUNT = randomUUID();
const CROQUETTES = randomUUID();
const PHARMACIE = randomUUID();

type SettingsRow = {
  setup_step: string | null;
  setup_done_at: string | null;
  default_account_id: string | null;
};

let before: SettingsRow | null = null;
let rulesBefore: string[] = [];

test.beforeAll(async ({ request }) => {
  const db = createDb(String(process.env.DATABASE_URL));
  try {
    const rows = await db.execute<SettingsRow>(
      sql`select setup_step, setup_done_at, default_account_id from settings`,
    );
    before = rows[0] ?? null;
    const rules = await db.execute<{ id: string }>(
      sql`select id from month_start_rules`,
    );
    rulesBefore = rules.map((r) => r.id);
  } finally {
    await db.$client.end();
  }

  // A budget month to count in (Premiers pas step 1), unless one is set.
  if (rulesBefore.length === 0) {
    const rule = await request.post("/api/settings/start-day", {
      data: { startDay: 1 },
    });
    expect(rule.ok(), await rule.text()).toBe(true);
  }
  // _Terminer plus tard_: the app stops sending the account to Premiers pas.
  expect(
    (await request.patch("/api/setup", { data: { step: null } })).ok(),
  ).toBe(true);

  const today = todayIn(POCKET_TIME_ZONE, new Date());
  const account = await request.post("/api/accounts", {
    data: {
      id: ACCOUNT,
      name: "Compte courant",
      kind: "current",
      startingBalance: 120000,
      startingDate: today,
    },
  });
  expect(account.status(), await account.text()).toBe(201);

  for (const [id, amount, description] of [
    [CROQUETTES, 1290, "Croquettes"],
    [PHARMACIE, 740, "Pharmacie"],
  ] as const) {
    const put = await request.put(`/api/transactions/${id}`, {
      data: {
        type: "expense",
        amount,
        date: today,
        accountId: ACCOUNT,
        description,
      },
    });
    expect(put.status(), await put.text()).toBe(201);
  }
});

test.afterAll(async () => {
  const db = createDb(String(process.env.DATABASE_URL));
  try {
    const ids = [CROQUETTES, PHARMACIE];
    if (before) {
      await db.execute(
        sql`update settings set setup_step = ${before.setup_step},
          setup_done_at = ${before.setup_done_at},
          default_account_id = ${before.default_account_id}`,
      );
    } else {
      await db.execute(sql`delete from settings`);
    }
    await db.execute(
      sql`delete from transaction_tags where transaction_id in (${sql.join(
        ids.map((id) => sql`${id}`),
        sql`, `,
      )})`,
    );
    await db.execute(
      sql`delete from transactions where id in (${sql.join(
        ids.map((id) => sql`${id}`),
        sql`, `,
      )})`,
    );
    await db.execute(sql`delete from accounts where id = ${ACCOUNT}`);
    const kept = rulesBefore.map((id) => sql`${id}`);
    await db.execute(
      kept.length === 0
        ? sql`delete from month_start_rules`
        : sql`delete from month_start_rules where id not in (${sql.join(kept, sql`, `)})`,
    );
  } finally {
    await db.$client.end();
  }
});

test("search by amount, delete, then Annuler puts the row back", async ({
  page,
}) => {
  await page.goto("/activity");
  await expect(page).toHaveURL(/\/activity$/);
  const list = page.getByRole("region", { name: "Liste" });
  const rows = list.locator('[role="option"][aria-keyshortcuts="Delete"]');
  await expect(rows).toHaveCount(2);
  await expectAccessible(page, "Activity, the month");

  // The amount as typed in French; the field waits 250 ms, then the URL holds it.
  await page
    .getByRole("searchbox", { name: "Rechercher une opération" })
    .fill("12,9");
  await expect(page).toHaveURL(/[?&]q=12%2C9/);
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAccessibleName(/12 euros 90, Croquettes/);
  await expect(list.getByRole("status")).toHaveText(
    "1 opération, 12,90 € au total",
  );
  await expectAccessible(page, "Activity, search results");

  // No confirmation: the menu's Supprimer deletes at once.
  await list.getByRole("button", { name: /^Plus d’actions pour / }).click();
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  const snackbar = page.getByText("Dépense supprimée");
  await expect(snackbar).toBeVisible();
  await expect(rows).toHaveCount(0);

  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAccessibleName(/12 euros 90, Croquettes/);

  // Back in the month: both rows, the restored one where it was.
  const restored = await page.request.get("/api/transactions?q=12%2C9");
  expect(restored.ok()).toBe(true);
  const body = (await restored.json()) as { transactions: { id: string }[] };
  expect(body.transactions.map((t) => t.id)).toEqual([CROQUETTES]);
});
