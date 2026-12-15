// Activity (phase 2 plan, Task A4): three expenses, found by amount,
// deleted from the row's menu and put back with Annuler.
//
// Local-first (plan, Task WT1): every test's browser holds its own Pocket's
// store, seeded through the relay with the example world's plan and only
// this file's expenses (`quietWorld`), the clock pinned to 10 December 2026.
// What the browser wrote is read back from the relay once it synced.
import type { Page } from "@playwright/test";
import {
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { expect, expectAccessible, shotsDir, tabTo, test } from "./fixtures";
import { quietWorld, relayState, worldTransaction } from "./store";

const CROQUETTES = "0000e2e1-0000-4000-8000-000000000001";
const PHARMACIE = "0000e2e1-0000-4000-8000-000000000002";
const BAGUETTE = "0000e2e1-0000-4000-8000-000000000003";
// Quick add (Task W1): named rows.
const BOULANGERIE = "0000e2e1-0000-4000-8000-000000000004";
const CARREFOUR = "0000e2e1-0000-4000-8000-000000000005";

const THREE = [
  worldTransaction({ id: CROQUETTES, amount: 1290, description: "Croquettes" }),
  worldTransaction({ id: PHARMACIE, amount: 740, description: "Pharmacie" }),
  worldTransaction({ id: BAGUETTE, amount: 310, description: "Baguette" }),
];

test.use({ seed: quietWorld(THREE) });

/** Whether the relay holds `id` live (not deleted): what this browser sent. */
async function liveOnRelay(pocketId: string, id: string): Promise<boolean> {
  const state = await relayState(pocketId);
  return state.get("transaction", id as never) !== null;
}

test("search by amount, delete, then Annuler puts the row back", async ({
  page,
  account,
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

  // Synced: the relay holds it, live again.
  await expect.poll(() => liveOnRelay(account.pocketId, CROQUETTES)).toBe(true);
});

test.describe("the filter chips at 390px", () => {
  test.use({ seed: exampleWorld, viewport: { width: 390, height: 844 } });

  test("show that they scroll, and where (G-2)", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/activity");
    const chip = (name: RegExp) => page.getByRole("button", { name }).first();
    await expect(chip(/^Ligne/)).toBeInViewport();
    const next = page.locator('button[aria-label="Suivant"]');
    const back = page.locator('button[aria-label="Précédent"]');
    await expect(back).toHaveCount(0);
    await next.click();
    // At the end: the last chip whole, and the way back.
    await expect(next).toHaveCount(0);
    await expect(chip(/^Type/)).toBeInViewport({ ratio: 1 });
    await back.click();
    await expect(next).toHaveCount(1);
  });
});

test.describe("the 5th, with its transfers and its income, at 390px", () => {
  test.use({ seed: exampleWorld, viewport: { width: 390, height: 844 } });

  test("a transfer's row reads whole, and the day's two figures stay apart", async ({
    page,
  }) => {
    await page.goto("/activity");
    const list = page.getByRole("region", { name: "Liste" });
    for (const name of [
      "Virement vers Voyage",
      "Virement vers Épargne générale",
    ]) {
      const title = list.getByText(name, { exact: true }).first();
      await title.scrollIntoViewIfNeeded();
      await expect(title).toBeVisible();
      const cut = await title.evaluate(
        (el) =>
          el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight,
      );
      expect(cut, name).toBe(false);
    }
    const day = list.getByRole("heading", { name: /^Samedi 5 décembre/ });
    await expect(day).toContainText(/780,00\s€·2\s580,00\s€ entrés/);
    // V4: no meta is cut either (_Compte courant_, never _Compte cou…_).
    const cuts = await list
      .locator("[data-meta]")
      .evaluateAll((all) =>
        all
          .filter((el) => el.scrollHeight > el.clientHeight + 1)
          .map((el) => el.textContent),
      );
    expect(cuts).toEqual([]);
    await expectAccessible(page, "Activity at 390px, its transfers");
    const dir = shotsDir("p7-web-gaps");
    if (!dir) return;
    await page.evaluate(() => window.scrollTo(0, 0));
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.waitForTimeout(300);
      await page.screenshot({
        path: `${dir}/activity-390-${scheme}.png`,
        fullPage: true,
      });
    }
  });
});

// Keyboard only (WS-A7): the search, a row, its detail and its edit sheet,
// never a click.
test("keyboard only: search Pharmacie, open its row, edit it from its sheet", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/activity");
  const list = page.getByRole("region", { name: "Liste" });
  const rows = list.getByRole("option");
  await expect(rows).toHaveCount(3);

  await tabTo(
    page,
    page.getByRole("searchbox", { name: "Rechercher une opération" }),
  );
  await page.keyboard.type("Pharmacie");
  await expect(page).toHaveURL(/[?&]q=Pharmacie/);
  await expect(rows).toHaveCount(1);

  // The row (roving focus), Enter: its detail, focus in it.
  await tabTo(page, rows.first());
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`[?&]tx=${PHARMACIE}`));
  const detail = page.getByRole("region", { name: "Détail" });
  await expect(detail).toContainText("Pharmacie");

  // Its sheet: Modifier, the amount typed over, saved.
  await tabTo(page, page.getByRole("link", { name: "Modifier" }));
  await page.keyboard.press("Enter");
  const edit = page.getByRole("dialog", { name: "Modifier la dépense" });
  await expect(edit).toBeVisible();
  await tabTo(page, edit.getByRole("textbox", { name: /^Montant/ }), 20);
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("8,40");
  await tabTo(
    page,
    edit.getByRole("button", { name: "Enregistrer les modifications" }),
    30,
  );
  await page.keyboard.press("Enter");
  await expect(edit).toBeHidden();
  await expect(rows.first()).toHaveAccessibleName(/8 euros 40, Pharmacie/);
});

const HIGHLIGHT = /(^|\s)bg-highlight(\s|$)/;

test.describe("an automatic entry", () => {
  // Pharmacie, logged by an automatic line (Netflix's, for décembre).
  test.use({
    seed: quietWorld(
      THREE.map((t) =>
        t.id === PHARMACIE
          ? {
              ...t,
              source: "automatic" as const,
              lineId: exampleIds.lines.netflix,
              occurrenceMonth: "2026-12" as never,
            }
          : t,
      ),
    ),
  });

  test("an automatic entry seen here for the first time is lit 2 s, then fades", async ({
    page,
  }) => {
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
  });

  test("the highlight fades even when the device can't store what it saw", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("full", "QuotaExceededError");
      };
    });
    await page.goto("/activity");
    const row = page.locator(`[id="operation-${PHARMACIE}"]`);
    await expect(row).toHaveClass(HIGHLIGHT);
    await expect(row).not.toHaveClass(HIGHLIGHT, { timeout: 4_000 });
  });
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
});

test("Annuler after a later filter change keeps the current URL", async ({
  page,
  account,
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
  await expect.poll(() => liveOnRelay(account.pocketId, CROQUETTES)).toBe(true);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/activity\?q=Pharm$/);
});

test("Annuler after leaving Activity restores without pulling you back", async ({
  page,
  account,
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
  await expect.poll(() => liveOnRelay(account.pocketId, PHARMACIE)).toBe(true);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/plan$/);
});

// Quick add, Task W1: named rows and Fluent emojis in Activity. Screenshots,
// compact and expanded, light and dark, taken when E2E_SHOTS is set
// (fixtures.ts, shotsDir).
async function shoot(page: Page, name: string) {
  const dir = shotsDir("web-activity-named");
  if (!dir) return;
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
        path: `${dir}/${name}-${width}-${scheme}.png`,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  if (size) await page.setViewportSize(size);
}

const BOULANGERIE_ROW = worldTransaction({
  id: BOULANGERIE,
  amount: 350,
  name: "Boulangerie",
  emoji: "🥐",
});
const CARREFOUR_ROW = worldTransaction({
  id: CARREFOUR,
  amount: 420,
  name: "Carrefour",
  emoji: "🛒",
  lineId: exampleIds.lines.courses,
});

test.describe("named rows", () => {
  test.use({ seed: quietWorld([...THREE, BOULANGERIE_ROW, CARREFOUR_ROW]) });

  test("a named expense with no line: its name, Hors plan, its Fluent emoji in the dashed circle", async ({
    page,
  }) => {
    await page.goto("/activity");
    const list = page.getByRole("region", { name: "Liste" });
    // The seeded rows are as they were.
    await expect(
      list.getByRole("option", {
        name: /^Hors plan, 12 euros 90, Croquettes, /,
      }),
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
    // Visible before it has loaded: its size comes with the file.
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
      .toBeGreaterThan(0);
    await expectAccessible(page, "Activity, a named row with its Fluent emoji");

    await row.click();
    await expect(
      page.getByRole("heading", { name: "Boulangerie", level: 2 }),
    ).toBeVisible();
    await expect(
      page.getByText("Dépense hors plan, aujourd’hui"),
    ).toBeVisible();
    await expect(
      page.locator("article").locator('img[src="/emoji/1f950.webp"]'),
    ).toBeVisible();
    await expectAccessible(page, "Activity, a named row's detail");
    await shoot(page, "activity-named-unplanned");
  });

  test("Carrefour 🛒 on Courses: titled Carrefour, Courses under it, the cart on the group's fill", async ({
    page,
  }) => {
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
    // The term's icon is ligature text, so match the term, then its value.
    await expect(
      article.getByRole("term").filter({ hasText: "Ligne" }),
    ).toBeVisible();
    await expect(
      article.getByRole("definition").filter({ hasText: /^Courses$/ }),
    ).toBeVisible();
    await expectAccessible(page, "Activity, a named row on a line, its detail");
    await shoot(page, "activity-named-line");
  });
});
