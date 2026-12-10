// Activity (phase 2 plan, Task A4): two expenses logged through the API,
// found by amount, deleted from the row's menu and put back with Annuler.
//
// Files run in name order on one database, and plan.spec expects a fresh
// one (Premiers pas at step 1). This test leaves setup for later so the app
// opens on its screens, then puts the database back as it found it: the rows
// it wrote are removed and the settings row gets its setup state back.
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import { createDb, sql } from "@pocket/db";
import { type Id, POCKET_TIME_ZONE, rowName, todayIn } from "@pocket/shared";
import { expect, expectAccessible, test } from "./fixtures";

const ACCOUNT = randomUUID();
const CROQUETTES = randomUUID();
const PHARMACIE = randomUUID();
const BAGUETTE = randomUUID();
// Quick add (Task W1): named rows, written by the last tests.
const BOULANGERIE = randomUUID();
const CARREFOUR = randomUUID();

type SettingsRow = {
  setup_step: string | null;
  setup_done_at: string | null;
  default_account_id: string | null;
};

let before: SettingsRow | null = null;
let rulesBefore: string[] = [];
let automaticBefore: string[] = [];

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
    // Home logs the automatic lines due so far once setup lands on it
    // (plan.spec): set them aside, deleted (so they aren't logged again),
    // and the month holds only this file's rows.
    const automatic = await db.execute<{ id: string }>(
      sql`update transactions set deleted_at = now()
        where source = 'automatic' and deleted_at is null returning id`,
    );
    automaticBefore = automatic.map((r) => r.id);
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
    [BAGUETTE, 310, "Baguette"],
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
    const ids = [CROQUETTES, PHARMACIE, BAGUETTE, BOULANGERIE, CARREFOUR];
    if (automaticBefore.length > 0) {
      await db.execute(
        sql`update transactions set deleted_at = null where id in (${sql.join(
          automaticBefore.map((id) => sql`${id}`),
          sql`, `,
        )})`,
      );
    }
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
  await expect(rows).toHaveCount(3);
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

  // Back in the month: every row, the restored one where it was.
  const restored = await page.request.get("/api/transactions?q=12%2C9");
  expect(restored.ok()).toBe(true);
  const body = (await restored.json()) as { transactions: { id: string }[] };
  expect(body.transactions.map((t) => t.id)).toEqual([CROQUETTES]);
});

/** Sets how an operation came to be, straight in the database. */
async function setSource(id: string, source: "manual" | "automatic") {
  const db = createDb(String(process.env.DATABASE_URL));
  try {
    await db.execute(
      sql`update transactions set source = ${source} where id = ${id}`,
    );
  } finally {
    await db.$client.end();
  }
}

const HIGHLIGHT = /(^|\s)bg-highlight(\s|$)/;

test("an automatic entry seen here for the first time is lit 2 s, then fades", async ({
  page,
}) => {
  await setSource(PHARMACIE, "automatic");
  try {
    await page.goto("/activity");
    const row = page.locator(`[id="operation-${PHARMACIE}"]`);
    await expect(row).toHaveClass(HIGHLIGHT);
    // pocket-components § Transaction row, States: held 2 s, then fades.
    await expect(row).not.toHaveClass(HIGHLIGHT, { timeout: 4_000 });
    // Seen on this device: not lit again.
    await page.reload();
    await expect(row).toBeVisible();
    await page.waitForTimeout(500);
    await expect(row).not.toHaveClass(HIGHLIGHT);
  } finally {
    await setSource(PHARMACIE, "manual");
  }
});

test("the highlight fades even when the device can't store what it saw", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await setSource(PHARMACIE, "automatic");
  try {
    await page.goto("/activity");
    const row = page.locator(`[id="operation-${PHARMACIE}"]`);
    await expect(row).toHaveClass(HIGHLIGHT);
    await expect(row).not.toHaveClass(HIGHLIGHT, { timeout: 4_000 });
  } finally {
    await setSource(PHARMACIE, "manual");
  }
});

test("multi-select filters apply live, each choice kept while the last one loads", async ({
  page,
}) => {
  await page.goto("/activity");
  const list = page.getByRole("region", { name: "Liste" });
  await expect(list.getByRole("option")).toHaveCount(3);
  // A slow network: every server render of the list takes 1.5 s.
  await page.route(
    (url) => url.pathname === "/activity",
    async (route) => {
      if (route.request().headers().rsc === "1") {
        await new Promise((resolve) => setTimeout(resolve, 1_500));
      }
      await route.continue();
    },
  );

  await list.getByRole("button", { name: /^Type/ }).click();
  const expense = page.getByRole("checkbox", { name: "Dépense" });
  const income = page.getByRole("checkbox", { name: "Revenu" });
  await expense.check();
  // The tick shows at once, before the list has loaded.
  await expect(expense).toBeChecked({ timeout: 500 });
  await income.check();
  await expect(income).toBeChecked({ timeout: 500 });
  await expect(expense).toBeChecked();
  await expect(page).toHaveURL(/[?&]type=expense&type=income(&|$)/, {
    timeout: 10_000,
  });
  await page.keyboard.press("Escape");

  // The search, applied while a chip's change is still loading, keeps it.
  await list.getByRole("button", { name: /^Type/ }).click();
  await page.getByRole("checkbox", { name: "Revenu" }).uncheck();
  await page.keyboard.press("Escape");
  await page
    .getByRole("searchbox", { name: "Rechercher une opération" })
    .fill("Croq");
  await expect(page).toHaveURL(/[?&]q=Croq(&|$)/, { timeout: 10_000 });
  await expect(page).toHaveURL(/[?&]type=expense(&|$)/);
  await expect(page).not.toHaveURL(/type=income/);
  await page.unroute((url) => url.pathname === "/activity");
  await expect(list.getByRole("option")).toHaveCount(1);
});

for (const [size, width] of [
  ["large", 1280],
  ["below large", 900],
] as const) {
  test(`Delete from the keyboard keeps focus in the list (${size})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/activity");
    const list = page.getByRole("region", { name: "Liste" });
    const rows = list.getByRole("option");
    await expect(rows).toHaveCount(3);
    const ids = await rows.evaluateAll((els) => els.map((el) => el.id));
    const row = (i: number) => page.locator(`[id="${ids[i]}"]`);

    await row(0).focus();
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowDown");
    await expect(row(2)).toBeFocused();
    await page.keyboard.press("Delete");
    await expect(page.getByText("Dépense supprimée")).toBeVisible();
    await expect(rows).toHaveCount(2);
    // The next row (the previous one at the end) takes the focus.
    await expect(row(1)).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(row(0)).toBeFocused();

    const id = String(ids[2]).replace(/^operation-/, "");
    expect(
      (await page.request.post(`/api/transactions/${id}/restore`)).ok(),
    ).toBe(true);
  });
}

test("Deleting the last row left moves focus to the search field", async ({
  page,
}) => {
  await page.goto("/activity?q=Pharmacie");
  const list = page.getByRole("region", { name: "Liste" });
  const rows = list.getByRole("option");
  await expect(rows).toHaveCount(1);
  await rows.first().focus();
  await page.keyboard.press("Delete");
  await expect(page.getByText("Dépense supprimée")).toBeVisible();
  await expect(rows).toHaveCount(0);
  await expect(page.getByRole("searchbox")).toBeFocused();

  expect(
    (await page.request.post(`/api/transactions/${PHARMACIE}/restore`)).ok(),
  ).toBe(true);
});

test("Supprimer in a row's menu moves focus to the next row", async ({
  page,
}) => {
  await page.goto("/activity");
  const list = page.getByRole("region", { name: "Liste" });
  const rows = list.getByRole("option");
  await expect(rows).toHaveCount(3);
  const ids = await rows.evaluateAll((els) => els.map((el) => el.id));
  const row = (i: number) => page.locator(`[id="${ids[i]}"]`);

  await row(0).focus();
  // The row's `more_vert` is the next tab stop.
  await page.keyboard.press("Tab");
  await expect(
    list.getByRole("button", { name: /^Plus d’actions pour / }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Supprimer" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Dépense supprimée")).toBeVisible();
  await expect(rows).toHaveCount(2);
  await expect(row(1)).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(row(2)).toBeFocused();

  const id = String(ids[0]).replace(/^operation-/, "");
  expect(
    (await page.request.post(`/api/transactions/${id}/restore`)).ok(),
  ).toBe(true);
});

test("Annuler after a later filter change keeps the current URL", async ({
  page,
}) => {
  await page.goto("/activity");
  const list = page.getByRole("region", { name: "Liste" });
  await expect(list.getByRole("option")).toHaveCount(3);
  await page.locator(`[id="operation-${CROQUETTES}"]`).focus();
  await page.keyboard.press("Delete");
  await expect(page.getByText("Dépense supprimée")).toBeVisible();

  // The search changes before the undo: the undo keeps it.
  await page
    .getByRole("searchbox", { name: "Rechercher une opération" })
    .fill("Pharm");
  await expect(page).toHaveURL(/\/activity\?q=Pharm$/);
  await expect(list.getByRole("option")).toHaveCount(1);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect
    .poll(async () => {
      const r = await page.request.get(`/api/transactions?q=Croquettes`);
      return ((await r.json()) as { transactions: unknown[] }).transactions
        .length;
    })
    .toBe(1);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/activity\?q=Pharm$/);
});

test("Annuler after leaving Activity restores without pulling you back", async ({
  page,
}) => {
  await page.goto("/activity");
  const list = page.getByRole("region", { name: "Liste" });
  await expect(list.getByRole("option")).toHaveCount(3);
  await page.locator(`[id="operation-${PHARMACIE}"]`).focus();
  await page.keyboard.press("Delete");
  await expect(page.getByText("Dépense supprimée")).toBeVisible();

  await page.getByRole("link", { name: "Plan", exact: true }).click();
  await expect(page).toHaveURL(/\/plan$/);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect
    .poll(async () => {
      const r = await page.request.get("/api/transactions?q=Pharmacie");
      return ((await r.json()) as { transactions: unknown[] }).transactions
        .length;
    })
    .toBe(1);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/plan$/);
});

// Quick add, Task W1: named rows and Fluent emojis in Activity. Screenshots,
// compact and expanded, light and dark, go to E2E_SHOTS when it is set.
const SHOTS = process.env.E2E_SHOTS;

async function shoot(page: Page, name: string) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  const size = page.viewportSize();
  await page.mouse.move(0, 0);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      await page.screenshot({
        path: `${SHOTS}/${name}-${width}-${scheme}.png`,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  if (size) await page.setViewportSize(size);
}

async function putNamed(
  page: Page,
  id: string,
  body: { amount: number; name: string; emoji: string; lineId: string | null },
) {
  const put = await page.request.put(`/api/transactions/${id}`, {
    data: {
      type: "expense",
      date: todayIn(POCKET_TIME_ZONE, new Date()),
      accountId: ACCOUNT,
      ...body,
    },
  });
  expect(put.status(), await put.text()).toBe(201);
}

test("a named expense with no line: its name, Hors plan, its Fluent emoji in the dashed circle", async ({
  page,
}) => {
  await putNamed(page, BOULANGERIE, {
    amount: 350,
    name: "Boulangerie",
    emoji: "🥐",
    lineId: null,
  });
  await page.goto("/activity");
  const list = page.getByRole("region", { name: "Liste" });
  // The seeded rows are as they were.
  await expect(
    list.getByRole("option", { name: /^Hors plan, 12 euros 90, Croquettes, / }),
  ).toBeVisible();
  const row = list.getByRole("option", {
    name: /^Boulangerie, 3 euros 50, hors plan, /,
  });
  await expect(row).toBeVisible();
  await expect(row).toContainText("Hors plan");
  // The emoji is its Fluent image, decorative: never the text, never spoken.
  const image = row.locator('img[src="/emoji/1f950.webp"]');
  await expect(image).toBeVisible();
  await expect(image).toHaveAttribute("alt", "");
  expect(
    await image.evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toBeGreaterThan(0);
  await expectAccessible(page, "Activity, a named row with its Fluent emoji");

  await row.click();
  await expect(
    page.getByRole("heading", { name: "Boulangerie", level: 2 }),
  ).toBeVisible();
  await expect(page.getByText("Dépense hors plan, aujourd’hui")).toBeVisible();
  await expect(
    page.locator("article").locator('img[src="/emoji/1f950.webp"]'),
  ).toBeVisible();
  await expectAccessible(page, "Activity, a named row's detail");
  await shoot(page, "activity-named-unplanned");
});

// rowName titles a named row by its name only from quick add's Task S2
// (lane shared-what), built alongside this lane: until it is on the branch,
// a line's row keeps the line as its title and this test waits.
const S2 =
  rowName({ lineId: "l" as Id, name: "Carrefour", emoji: null }, "Courses")
    .primary === "Carrefour";

test("Carrefour 🛒 on Courses: titled Carrefour, Courses under it, the cart on the group's fill", async ({
  page,
}) => {
  test.skip(!S2, "rowName's new meaning (Task S2) isn't on this branch yet");
  const lines = await page.request.get("/api/lines");
  const courses = (
    (await lines.json()) as { lines: { id: string; name: string }[] }
  ).lines.find((l) => l.name === "Courses");
  if (!courses) throw new Error("no Courses line");
  await putNamed(page, CARREFOUR, {
    amount: 420,
    name: "Carrefour",
    emoji: "🛒",
    lineId: courses.id,
  });
  await page.goto("/activity");
  const list = page.getByRole("region", { name: "Liste" });
  const row = list.getByRole("option", {
    name: /^Carrefour, 4 euros 20, Courses, /,
  });
  await expect(row).toBeVisible();
  await expect(row.locator('img[src="/emoji/1f6d2.webp"]')).toBeVisible();
  await expectAccessible(page, "Activity, a named row on a line");

  await row.click();
  await expect(
    page.getByRole("heading", { name: "Carrefour", level: 2 }),
  ).toBeVisible();
  await expect(page.getByText("Dépense, aujourd’hui")).toBeVisible();
  const article = page.locator("article");
  await expect(article.getByText("Ligne", { exact: true })).toBeVisible();
  await expect(article.getByText("Courses", { exact: true })).toBeVisible();
  await expectAccessible(page, "Activity, a named row on a line, its detail");
  await shoot(page, "activity-named-line");
});
