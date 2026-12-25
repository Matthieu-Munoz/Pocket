// Activity (phase 2 plan, Task A4): three expenses, found by amount,
// deleted from the expense's menu and put back with Annuler.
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
import {
  expect,
  expectAccessible,
  expectSearched,
  shotsDir,
  tabTo,
  test,
} from "./fixtures";
import { quietWorld, relayState, runOnRelay, worldTransaction } from "./store";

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
  const rows = list.locator('[role="option"][aria-keyshortcuts^="Delete"]');
  await expect(rows).toHaveCount(3);
  await expectAccessible(page, "Activity, the month");

  // The amount as typed in French; the field waits 250 ms, then the URL holds it.
  await page
    .getByRole("searchbox", { name: "Rechercher une opération" })
    .fill("12,9");
  await expectSearched(page, "12,9");
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAccessibleName(/Croquettes, 12 euros 90/);
  await expect(list.getByRole("status")).toHaveText(/1 opération, 12,90\s€/);
  await expectAccessible(page, "Activity, search results");

  // No confirmation: the menu's Supprimer deletes at once.
  await rows.first().click();
  await page.getByRole("button", { name: "Plus d’actions" }).click();
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  const snackbar = page.getByText("Dépense supprimée");
  await expect(snackbar).toBeVisible();
  await expect(rows).toHaveCount(0);

  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows.first()).toHaveAccessibleName(/Croquettes, 12 euros 90/);

  // Synced: the relay holds it, live again.
  await expect.poll(() => liveOnRelay(account.pocketId, CROQUETTES)).toBe(true);
});

test.describe("the spending pocket", () => {
  test.use({ seed: exampleWorld, viewport: { width: 390, height: 844 } });

  for (const mode of ["no-preference", "reduce"] as const) {
    test(`the figure follows a line selection with motion set to ${mode}`, async ({
      page,
    }) => {
      await page.emulateMedia({ reducedMotion: mode });
      await page.goto("/activity");
      const ink = page.locator(".obj-total > [aria-hidden]").first();
      await expect(ink).toContainText("294");
      await page.evaluate(() => {
        const seen = new Set<string>();
        const record = () =>
          seen.add(
            document
              .querySelector(".obj-total > [aria-hidden]")
              ?.textContent?.replace(/\D/g, "") ?? "",
          );
        new MutationObserver(record).observe(document.body, {
          subtree: true,
          characterData: true,
          childList: true,
        });
        Object.assign(window, { seen });
      });
      const line = page
        .getByRole("group", { name: "Par ligne" })
        .getByRole("button", { name: /^Sorties, 80,00/ });
      await line.click();
      await expect(ink).toContainText("80,00");
      const values = await page.evaluate(() => [
        ...(window as unknown as { seen: Set<string> }).seen,
      ]);
      expect(
        values.some((v) => Number(v) > 8000 && Number(v) < 29470),
        values.join(","),
      ).toBe(mode === "no-preference");
    });
  }

  test("a line's link draws the month's whole bar, that line pressed and the others dimmed, as a press on its part does (WT2)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const courses = exampleIds.lines.courses;
    await page.goto(`/activity?month=2026-12&period=counted#focus=${courses}`);
    const bar = page.getByRole("group", { name: "Par ligne" }).first();
    const parts = bar.getByRole("button");
    // Every line of the month, as on /activity (6 parts), not one.
    await expect(parts).toHaveCount(6);
    await expect(bar.getByRole("button", { pressed: true })).toHaveCount(1);
    await expect(
      bar.getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/^Courses, /);
    const dir = shotsDir("web-today");
    if (dir) {
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({
          colorScheme: scheme,
          reducedMotion: "reduce",
        });
        await page.waitForTimeout(300);
        await page.screenshot({
          path: `${dir}/activity-line-month-1440-${scheme}.png`,
        });
      }
    }
  });

  test("compact bar takes its lines' row-tile tones in each theme, Hors plan last (D16.1)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 320, height: 700 });
    await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
    await page.goto("/activity");
    const parts = page
      .getByRole("group", { name: "Par ligne" })
      .getByRole("button");
    await expect(parts).toHaveCount(6);
    const fills = () =>
      parts.evaluateAll((nodes) =>
        // Hors plan uses translucent pocket ink, which follows the theme.
        nodes
          .filter(
            (node) =>
              !node.getAttribute("aria-label")?.startsWith("Hors plan,"),
          )
          .map((node) => getComputedStyle(node).backgroundColor),
      );
    const light = await fills();
    await shoot(page, "month");
    await page.emulateMedia({ colorScheme: "dark" });
    // One colour per line per scheme: the row tiles' dark tones (FA-21).
    expect(await fills()).not.toEqual(light);
    await expect(parts.last()).toHaveAccessibleName(/^Hors plan, /);
    const widths = await parts.evaluateAll((nodes) =>
      nodes.map((node) => node.getBoundingClientRect().width),
    );
    // The lock's 12px minimum keeps small lines in proportion (FA-04).
    expect(Math.min(...widths)).toBeGreaterThanOrEqual(12);
    expect(widths[0]).toBeGreaterThan(widths[1] ?? 0);
    await parts.last().click();
    await expect(parts.last()).toHaveAttribute("aria-pressed", "true");
  });

  test("clearing the pocket returns keyboard focus to the selected line", async ({
    page,
  }) => {
    await page.goto("/activity");
    const line = page.getByRole("button", { name: /^Sorties, 80,00/ });
    await line.press("Enter");
    await expect(line).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Tout afficher" }).press("Enter");
    await expect(line).toHaveAttribute("aria-pressed", "false");
    await expect(line).toBeFocused();
  });

  test("explore a line, clear it and switch pages with the keyboard", async ({
    page,
  }) => {
    await page.goto("/activity");
    const list = page.getByRole("region", { name: "Liste" });
    const summary = list.getByRole("status");
    await expect(summary).toContainText(/294,70/);
    const line = page
      .getByRole("group", { name: "Par ligne" })
      .getByRole("button", { name: /^Sorties, 80,00/ });
    await line.click();
    await expect(summary).toContainText(/20\s€ de trop/);
    await expect(line).toHaveAttribute("aria-pressed", "true");
    await expect(list.getByRole("option")).toHaveCount(2);
    await line.click();
    await expect(summary).toContainText(/294,70/);
    const first = page.getByRole("button", {
      name: /Dépensé au fil du mois.*1/,
    });
    await first.focus();
    await page.keyboard.press("ArrowRight");
    await page.getByRole("button", { name: /Factures et prêts/ }).click();
    await expect(list.getByRole("option")).toHaveCount(2);
    await expect(summary).toContainText(/996,00/);
    await page.getByRole("button", { name: "Tout afficher" }).click();
    await expect(list.getByRole("option")).toHaveCount(17);
    await expectAccessible(page, "Activité after leaving the pocket");
  });
  test("suggestions, combined search and returning to the month", async ({
    page,
  }) => {
    await page.goto("/activity");
    await page
      .getByRole("button", { name: "Rechercher une opération" })
      .click();
    const field = page.getByRole("searchbox");
    await expect(field).toBeFocused();
    await page.getByRole("button", { name: "Anniversaire Léa" }).click();
    await expect(field).toHaveValue("Anniversaire Léa");
    await field.fill("lea decembre");
    await expect(page.getByRole("option")).toHaveCount(2);
    await expect(page.locator("mark").filter({ hasText: "Léa" })).toHaveCount(
      2,
    );
    await expect(
      page.getByRole("region", { name: "Liste" }).getByRole("status"),
    ).toContainText(/80,00/);
    await field.fill("novembre billets");
    await expect(page.getByRole("option")).toHaveCount(1);
    await expect(page.getByRole("option")).toHaveAccessibleName(
      /Billets de train/,
    );
    await page.keyboard.press("Escape");
    await expect(page.getByRole("option")).toHaveCount(17);
  });
});

test.describe("the 5th, with its transfers and its income, at 390px", () => {
  test.use({ seed: exampleWorld, viewport: { width: 390, height: 844 } });

  test("a transfer reads whole and the single expense has no repeated total", async ({
    page,
  }) => {
    await page.goto("/activity");
    const list = page.getByRole("region", { name: "Liste" });
    for (const name of ["Vers Voyage", "Vers Épargne générale"]) {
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
    await expect(day).toBeVisible();
    await expect(day).not.toContainText(/€/);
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

// Keyboard only (WS-A7): the search, a row, its form and Undo,
// never a click.
test("keyboard only: search Pharmacie, open, edit and undo", async ({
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
  await expectSearched(page, "Pharmacie");
  await expect(rows).toHaveCount(1);

  // The row (roving focus), Enter: its detail, focus in it.
  await tabTo(page, rows.first());
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`[#&]tx=${PHARMACIE}`));
  const detail = page.getByRole("region", { name: "Détail" });
  await expect(detail).toContainText("Pharmacie");

  const edit = detail.locator("article");
  await expect(edit.getByRole("button", { name: "Enregistrer" })).toHaveCount(
    0,
  );
  await tabTo(page, edit.getByRole("textbox", { name: /^Montant/ }), 20);
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("8,40");
  await tabTo(page, edit.getByRole("button", { name: "Enregistrer" }), 30);
  await page.keyboard.press("Enter");
  await expect(edit).toBeHidden();
  await expect(rows.first()).toHaveAccessibleName(/Pharmacie, 8 euros 40/);
  const undo = page.getByRole("button", { name: "Annuler" });
  await tabTo(page, undo, 45);
  await page.keyboard.press("Enter");
  await expect(rows.first()).toHaveAccessibleName(/Pharmacie, 7 euros 40/);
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

  test("uses words for automatic payments with no yellow row", async ({
    page,
  }) => {
    await page.goto("/activity");
    const row = page.locator(`[id="operation-${PHARMACIE}"]`);
    await expect(row).toContainText("automatique");
    await expect(row).not.toHaveClass(HIGHLIGHT);
    await expect(row.locator("mark")).toHaveCount(0);
  });
});

test("replacing a search re-evaluates every word and clears the old selection", async ({
  page,
}) => {
  await page.goto("/activity");
  const input = page.getByRole("searchbox");
  await input.fill("pharm");
  await input.fill("croq 12,90");
  await expect(page.getByRole("option")).toHaveCount(1);
  await expect(page.getByRole("option")).toHaveAccessibleName(/^Croquettes/);
  await expectSearched(page, "croq 12,90");
  await input.fill("croq 7,40");
  await expect(page.getByRole("option")).toHaveCount(0);
  await page
    .getByRole("region", { name: "Liste" })
    .getByRole("button", { name: "Effacer la recherche" })
    .click();
  await expect(page.getByRole("option")).toHaveCount(3);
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

test("Supprimer in the expense menu returns to the list and Annuler restores it", async ({
  page,
}) => {
  await page.goto("/activity");
  const rows = page.getByRole("region", { name: "Liste" }).getByRole("option");
  await rows.first().click();
  await page.getByRole("button", { name: "Plus d’actions" }).click();
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  await expect(page.getByText("Dépense supprimée")).toBeVisible();
  await expect(rows).toHaveCount(2);
  await expect(page).not.toHaveURL(/[#&]tx=/);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(rows).toHaveCount(3);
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
  await expectSearched(page, "Pharm");
  await expect(list.getByRole("option")).toHaveCount(1);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect.poll(() => liveOnRelay(account.pocketId, CROQUETTES)).toBe(true);
  await page.waitForTimeout(500);
  await expectSearched(page, "Pharm");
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
        name: /^Croquettes, 12 euros 90, hors plan, /,
      }),
    ).toBeVisible();
    const row = list.getByRole("option", {
      name: /^Boulangerie, 3 euros 50, hors plan, /,
    });
    await expect(row).toBeVisible();
    await expect(row).toContainText("hors plan");
    // The emoji is its Fluent image, decorative: never the text, never spoken.
    const image = row.locator('[data-emoji="1f950"]');
    await expect(image).toBeVisible();
    await expect(image).toHaveAttribute("aria-hidden", "true");
    // From the one image that holds them all, asked for once the page is idle.
    await expect(page.locator("html[data-emoji-ready]")).toBeAttached();
    expect(
      await image.evaluate(async (el) => {
        const url = /url\("(.+)"\)/.exec(getComputedStyle(el).backgroundImage);
        const sprite = new Image();
        sprite.src = url?.[1] ?? "";
        await sprite.decode();
        return sprite.naturalWidth;
      }),
    ).toBeGreaterThan(0);
    await expectAccessible(page, "Activity, a named row with its Fluent emoji");

    await row.click();
    await expect(
      page.getByRole("heading", { name: "Boulangerie", level: 2 }),
    ).toBeVisible();
    await expect(
      page.getByRole("textbox", { name: "Nom", exact: true }),
    ).toHaveValue("Boulangerie");
    await expectAccessible(page, "Activity, a named row's detail");
    await shoot(page, "activity-named-unplanned");
  });

  test("Carrefour 🛒 on Courses: titled Carrefour, Courses under it, the line icon on the group's fill", async ({
    page,
  }) => {
    await page.goto("/activity");
    const list = page.getByRole("region", { name: "Liste" });
    const row = list.getByRole("option", {
      name: /^Carrefour, 4 euros 20, Courses, /,
    });
    await expect(row).toBeVisible();
    await expect(row.locator('[data-emoji="1f6d2"]')).toHaveCount(0);
    await expect(row).toContainText("Courses");
    await expectAccessible(page, "Activity, a named row on a line");

    await row.click();
    await expect(
      page.getByRole("heading", { name: "Carrefour", level: 2 }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("article")
        .getByRole("combobox", { name: "Ligne", exact: true }),
    ).toHaveValue(exampleIds.lines.courses);
    await expectAccessible(page, "Activity, a named row on a line, its detail");
    await shoot(page, "activity-named-line");
  });
});

test.describe("correcting a receipt", () => {
  test.use({ seed: exampleWorld });
  test("desktop Escape closes the clicked expense and respects a dirty draft", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/activity");
    const row = page.locator(
      `#operation-${exampleIds.transactions.sortiesResto}`,
    );
    const form = page.getByRole("article");
    await row.click();
    await expect(form).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(form).toBeHidden();
    await expect(row).toBeFocused();
    await row.click();
    const amount = form.getByRole("textbox", { name: /^Montant/ });
    await amount.fill("14,50");
    await page.keyboard.press("Escape");
    const confirm = page.getByRole("alertdialog");
    await confirm.getByRole("button", { name: "Continuer l’édition" }).click();
    await expect(amount).toHaveValue("14,50");
    await page.keyboard.press("Escape");
    await confirm.getByRole("button", { name: "Abandonner" }).click();
    await expect(form).toBeHidden();
    await expect(row).toContainText("42,00");
  });
  test("moving a purchase out of the selected line keeps the next match in focus", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    const { lines, transactions } = exampleIds;
    await page.goto(`/activity#focus=${lines.sorties}`);
    const row = page.locator(`#operation-${transactions.sortiesCine}`);
    await row.click();
    const form = page.getByRole("article");
    await form
      .getByRole("combobox", { name: "Ligne" })
      .selectOption(lines.courses);
    await form.getByRole("button", { name: "Enregistrer" }).click();
    await expect(form).toBeHidden();
    await expect(row).toHaveCount(0);
    await expect(
      page.locator(`#operation-${transactions.sortiesResto}`),
    ).toBeFocused();
    await expect(
      page.getByRole("region", { name: "Liste" }).getByRole("status"),
    ).toContainText("42,00");
    await page.getByRole("button", { name: "Annuler" }).click();
    await expect(row).toBeVisible();
  });
  test("grouped euro search marks the full amount in the matching row", async ({
    page,
  }) => {
    await page.goto("/activity");
    await page.getByRole("searchbox").fill("salaire 2 400 €");
    const row = page.getByRole("option");
    await expect(row).toHaveCount(1);
    await expect(
      row.locator(".bg-highlight").filter({ hasText: /2\s400/ }),
    ).toHaveCount(1);
  });
  test("two devices, one amount and day require a deliberate duplicate decision", async ({
    page,
    account,
  }) => {
    await runOnRelay(
      account.pocketId,
      {
        type: "transaction.upsert",
        id: CARREFOUR as never,
        body: {
          type: "expense",
          amount: 4200,
          date: "2026-12-10" as never,
          accountId: exampleIds.accounts.compteCourant,
          lineId: exampleIds.lines.sorties,
          description: "Repas du soir",
        },
      } as never,
      "2026-12-10" as never,
    );
    await page.goto("/activity");
    await page
      .locator(`#operation-${exampleIds.transactions.sortiesResto}`)
      .click();
    await page.getByRole("button", { name: "Plus d’actions" }).click();
    await page.getByRole("menuitem", { name: "Refaire aujourd’hui" }).click();
    const rows = page
      .getByRole("region", { name: "Liste" })
      .getByRole("option");
    await expect(rows).toHaveCount(19);
    const compare = page.getByRole("button", { name: "Voir", exact: true });
    await compare.click();
    const dialog = page.getByRole("dialog", { name: /Noté deux fois/ });
    await expect(dialog).toContainText("Repas du soir");
    await expect(dialog).toContainText("Resto");
    await dialog.getByRole("button", { name: "Garder les deux" }).click();
    await expect(compare).toBeHidden();
    await expect(rows).toHaveCount(19);
    const keepNotice = page
      .getByRole("status")
      .filter({ hasText: "Les deux sont gardés" });
    const restoreSlip = keepNotice.getByRole("button", { name: "Annuler" });
    await expect(restoreSlip).toHaveCount(1);
    await restoreSlip.click();
    await expect(rows).toHaveCount(19);
    await compare.click();
    await dialog.getByRole("button", { name: "Supprimer le deuxième" }).click();
    await expect(rows).toHaveCount(18);
    await expect(page.locator(`#operation-${CARREFOUR}`)).toBeVisible();
    // The repeat notice can still be fading out inside the shared live region.
    const undoDelete = page
      .getByRole("status")
      .filter({ hasText: "Dépense supprimée" })
      .getByRole("button", { name: "Annuler" });
    await expect(undoDelete).toHaveCount(1);
    await undoDelete.click();
    await expect(rows).toHaveCount(19);
  });
  test("assign the purchase and undo without changing the saved note", async ({
    page,
    account,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/activity");
    const id = exampleIds.transactions.pharmacie;
    const tx = async () =>
      (await relayState(account.pocketId)).get("transaction", id);
    const item = page.locator(`#operation-${id}`);
    await item.click();
    const form = page.getByRole("article");
    await expect(form.getByRole("combobox", { name: "Ligne" })).toHaveCount(0);
    await form.getByRole("button", { name: "Coiffeur" }).click();
    await expect(form).toContainText(/17,60/);
    await expect(form.getByRole("status")).toContainText(/515,25/);
    await shoot(page, "assigned");
    await form.getByRole("button", { name: "Enregistrer" }).click();
    await expect(item).toContainText("Coiffeur");
    await expect.poll(tx).toMatchObject({
      lineId: exampleIds.lines.coiffeur,
      description: "Pharmacie",
      amount: 740,
    });
    await page.getByRole("button", { name: "Annuler" }).click();
    await expect
      .poll(tx)
      .toMatchObject({ lineId: null, description: "Pharmacie", amount: 740 });
  });
  test("split and repeat are independently reversible", async ({ page }) => {
    await page.goto("/activity");
    const list = page.getByRole("region", { name: "Liste" });
    const rows = list.getByRole("option");
    const meal = page.locator(
      `#operation-${exampleIds.transactions.sortiesResto}`,
    );
    const menu = async (name: string) => {
      await meal.click();
      await page.getByRole("button", { name: "Plus d’actions" }).click();
      await page.getByRole("menuitem", { name }).click();
    };
    await menu("Séparer une partie");
    const sheet = page.getByRole("dialog", { name: "Séparer une partie" });
    const amount = sheet.getByRole("textbox", { name: /^Montant/ });
    await amount.fill("42");
    const target = sheet.getByRole("button", { name: "Courses", exact: true });
    await expect(target).toBeDisabled();
    await amount.fill("10,25");
    await target.click();
    await expect(rows).toHaveCount(18);
    await expect(meal).toContainText("31,75");
    await expect(list.getByRole("status")).toContainText("294,70");
    await page.getByRole("button", { name: "Annuler" }).click();
    await expect(rows).toHaveCount(17);
    await expect(meal).toContainText("42,00");
    await menu("Refaire aujourd’hui");
    await expect(rows).toHaveCount(18);
    await expect(list.getByRole("status")).toContainText("336,70");
    await page.getByRole("button", { name: "Annuler" }).click();
    await expect(rows).toHaveCount(17);
    await expect(list.getByRole("status")).toContainText("294,70");
  });
});

test("open from a loaded list offline and sync the saved amount on reconnect", async ({
  page,
  context,
  account,
}) => {
  await page.goto("/activity");
  const row = page.locator(`#operation-${PHARMACIE}`);
  await expect(row).toBeVisible();
  await page.waitForLoadState("networkidle");
  const saved = async () =>
    (await relayState(account.pocketId)).get("transaction", PHARMACIE as never)
      ?.amount;
  await context.setOffline(true);
  try {
    await row.click();
    const form = page.getByRole("article");
    await form.getByRole("textbox", { name: /^Montant/ }).fill("9,80");
    await form.getByRole("button", { name: "Enregistrer" }).click();
    await expect(row).toContainText("9,80");
    expect(await saved()).toBe(740);
  } finally {
    await context.setOffline(false);
  }
  await expect.poll(saved, { timeout: 15000 }).toBe(980);
});

test("a short swipe cancels, a full swipe deletes and Annuler restores", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/activity");
  const row = page.locator(`#operation-${PHARMACIE}`);
  await expect(row).toBeVisible();
  const swipe = async (distance: number) => {
    await row.scrollIntoViewIfNeeded();
    const box = await row.boundingBox();
    if (!box) throw Error("missing row");
    const x = box.x + box.width - 24,
      y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x - distance, y, { steps: 5 });
    await page.mouse.up();
  };
  await swipe(45);
  await expect(row).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(0);
  await swipe(150);
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(row).toBeVisible();
});

test("a finger's full swipe deletes, as a mouse's does", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/activity");
  const row = page.locator(`#operation-${PHARMACIE}`);
  await row.scrollIntoViewIfNeeded();
  const box = await row.boundingBox();
  if (!box) throw Error("missing row");
  const y = box.y + box.height / 2;
  const from = box.x + box.width - 60;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: x === undefined ? [] : [{ x, y }],
    });
  await touch("touchStart", from);
  for (let step = 1; step <= 6; step++)
    await touch("touchMove", from - 25 * step);
  await touch("touchEnd");
  await expect(row).toHaveCount(0);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(row).toBeVisible();
});

/**
 * Every element.animate from now on: its id, its length, the text it plays
 * on, and whether that is the month's name or dates in the header.
 */
async function watchPlays(page: Page) {
  await page.evaluate(() => {
    const plays: {
      id: string;
      ms: number;
      text: string;
      moves: boolean;
      header: boolean;
    }[] = [];
    Object.assign(window, { plays });
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      const { id = "", duration = 0 } =
        typeof options === "object" ? options : {};
      plays.push({
        id,
        ms: Number(duration),
        text: this.textContent ?? "",
        moves: /height|translate/.test(JSON.stringify(frames)),
        header: this.closest("header") !== null,
      });
      return animate.call(this, frames, options);
    };
  });
  return () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            plays: {
              id: string;
              ms: number;
              text: string;
              moves: boolean;
              header: boolean;
            }[];
          }
        ).plays,
    );
}

for (const reducedMotion of ["no-preference", "reduce"] as const)
  test(`a deleted row plays its whole exit and Annuler opens it again (WR8, ${reducedMotion})`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    await page.goto("/activity");
    const row = page.locator(`#operation-${PHARMACIE}`);
    await row.focus();
    const plays = await watchPlays(page);
    await page.keyboard.press("Delete");
    await expect(row).toHaveCount(0);
    await expect(page.locator("[data-row-out]")).toHaveCount(0);
    const still = reducedMotion === "reduce";
    const out = (await plays()).filter((p) =>
      ["row-close", "row-out"].includes(p.id),
    );
    expect(out.map((p) => p.id)).toEqual([still ? "row-out" : "row-close"]);
    expect(out[0]?.text).toContain("Pharmacie");
    if (!still) expect(out[0]?.ms).toBe(150);
    await page.getByRole("button", { name: "Annuler" }).click();
    await expect(row).toBeVisible();
    const back = (await plays()).filter((p) =>
      ["row-open", "row-in"].includes(p.id),
    );
    expect(back.map((p) => p.id)).toEqual(
      still ? ["row-in"] : ["row-open", "row-in"],
    );
    expect(back.some((p) => p.moves)).toBe(!still);
  });

test.describe("another month and a detail", () => {
  test.use({ seed: exampleWorld, viewport: { width: 390, height: 844 } });

  test("the month slides on its side of time, its total still; Back plays nothing (WR6, WR19)", async ({
    page,
  }) => {
    await page.goto("/activity");
    const total = page.locator(".obj-total > [aria-hidden]").first();
    await expect(total).toContainText("294,70");
    // The bills entered on arrival are sent: the dates' line says so meanwhile.
    await expect(page.getByText(/envoi…/)).toHaveCount(0);
    await page.evaluate(() => {
      const seen = new Set<string>();
      new MutationObserver(() =>
        seen.add(
          document
            .querySelector(".obj-total > [aria-hidden]")
            ?.textContent?.replace(/\D/g, "") ?? "",
        ),
      ).observe(document.body, {
        subtree: true,
        characterData: true,
        childList: true,
      });
      Object.assign(window, { seen });
    });
    const plays = await watchPlays(page);
    await page.getByRole("link", { name: "Mois précédent" }).first().click();
    await expect(page).toHaveURL(/month=2026-11/);
    await expect(total).not.toContainText("294,70");
    // The page once, and in the header the month's name and its dates.
    const moved = (await plays()).filter((p) => p.moves);
    expect(moved.filter((p) => !p.header)).toHaveLength(1);
    expect(moved.filter((p) => p.header).map((p) => p.text)).toEqual([
      expect.stringContaining("Novembre"),
      "5 nov. → 4 déc.",
    ]);
    // December's total, then November's: nothing between them.
    expect(
      await page.evaluate(
        () => (window as unknown as { seen: Set<string> }).seen.size,
      ),
    ).toBeLessThanOrEqual(2);
    const before = (await plays()).length;
    await page.goBack();
    await expect(total).toContainText("294,70");
    expect((await plays()).slice(before).filter((p) => p.moves)).toEqual([]);
  });

  test("a detail slides in from the end; browser Back plays no entrance (WR33)", async ({
    page,
  }) => {
    await page.goto("/activity");
    const row = page.locator(
      `#operation-${exampleIds.transactions.sortiesResto}`,
    );
    await expect(row).toBeVisible();
    const plays = await watchPlays(page);
    await row.click();
    await expect(page.getByRole("article")).toBeVisible();
    expect((await plays()).filter((p) => p.moves)).toHaveLength(1);
    const before = (await plays()).length;
    await page.goBack();
    await expect(row).toBeVisible();
    expect((await plays()).slice(before).filter((p) => p.moves)).toEqual([]);
  });
});

/** Everything that plays inside the page from now on, by CSS or by script. */
async function watchAll(page: Page) {
  await page.evaluate(() => {
    const plays: string[] = [];
    Object.assign(window, { all: plays });
    const note = (el: Element, what: string) => {
      // Not the shell's own, the pointer's state layers, nor a row's tint
      // leaving with its selection.
      if (!el.closest("main") || /::before|background-color/.test(what)) return;
      // The sync's own words, when the server takes its time.
      if (el.tagName === "SPAN" && /^( · )?envoi…$/.test(el.textContent ?? ""))
        return;
      plays.push(`${what} ${el.tagName}.${el.getAttribute("class")}`);
    };
    for (const type of ["transitionrun", "animationstart"] as const)
      document.addEventListener(
        type,
        (e) =>
          note(
            e.target as Element,
            `${e.pseudoElement} ${"propertyName" in e ? e.propertyName : e.animationName}`,
          ),
        true,
      );
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      note(this, `script ${JSON.stringify(frames)}`);
      return animate.call(this, frames, options);
    };
  });
  return () =>
    page.evaluate(() => (window as unknown as { all: string[] }).all);
}

for (const width of [390, 1280])
  test.describe(`Back to a page Next kept, ${width}`, () => {
    test.use({ seed: exampleWorld, viewport: { width, height: 844 } });

    test("from another tab: the month, the rows and an open operation play nothing again", async ({
      page,
    }) => {
      await page.goto("/activity");
      await expect(page.getByRole("option").first()).toBeVisible();
      await page.getByRole("link", { name: "Mois précédent" }).first().click();
      await expect(page).toHaveURL(/month=2026-11/);
      const url = /\/activity\?month=2026-11/;
      if (width === 1280) {
        await page.getByRole("option").first().click();
        await page.locator("article details > summary").last().click();
      }
      await page.waitForTimeout(800);
      await page
        .getByRole("link", { name: "Plan", exact: true })
        .filter({ visible: true })
        .first()
        .click();
      await expect(page).toHaveURL(/\/plan/);
      await page.waitForTimeout(800);
      const plays = await watchAll(page);
      await page.goBack();
      await expect(page).toHaveURL(url);
      await expect(page.getByRole("option").first()).toBeVisible();
      await page.waitForTimeout(500);
      expect(await plays()).toEqual([]);
    });

    test("from an operation: the list plays nothing again", async ({
      page,
    }) => {
      await page.goto("/activity");
      await page.getByRole("option").first().click();
      await expect(page.getByRole("article")).toBeVisible();
      await page.waitForTimeout(800);
      const plays = await watchAll(page);
      await page.goBack();
      await expect(page).toHaveURL(/\/activity$/);
      await expect(page.getByRole("option").first()).toBeVisible();
      await page.waitForTimeout(500);
      expect(await plays()).toEqual([]);
    });
  });

test.describe("deleting from a detail on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  /** Holds the store's writes until `settle`: let through, or refused. */
  async function holdWrites(page: Page) {
    await page.evaluate(() => {
      const encrypt = SubtleCrypto.prototype.encrypt;
      let settle = (_refused: boolean) => {};
      const held = new Promise<boolean>((resolve) => {
        settle = resolve;
      });
      SubtleCrypto.prototype.encrypt = async function (...args) {
        if (await held) throw new Error("refused by the test");
        return encrypt.apply(this, args);
      };
      Object.assign(window, {
        settleWrites: (refused: boolean) => {
          SubtleCrypto.prototype.encrypt = encrypt;
          settle(refused);
        },
      });
    });
    return (how: "through" | "refused") =>
      page.evaluate(
        (refused) =>
          (
            window as unknown as { settleWrites: (refused: boolean) => void }
          ).settleWrites(refused),
        how === "refused",
      );
  }

  const row = (page: Page, id = PHARMACIE) => page.locator(`#operation-${id}`);

  async function deleteFromDetail(page: Page) {
    await page.goto("/activity");
    await row(page).click();
    await expect(page.getByRole("article")).toBeVisible();
    await page.getByRole("button", { name: "Plus d’actions" }).click();
    const settle = await holdWrites(page);
    await page.getByRole("menuitem", { name: "Supprimer" }).click();
    // Back on the list while the write is on its way.
    await expect(page).toHaveURL(/\/activity$/);
    await expect(row(page, BAGUETTE)).toBeVisible();
    return settle;
  }

  test("accepted: the list has it go, a row holds the focus, Annuler puts it back", async ({
    page,
    account,
  }) => {
    const settle = await deleteFromDetail(page);
    await expect(row(page)).toBeVisible();
    await settle("through");
    await expect(row(page)).toHaveCount(0);
    await expect(page.getByRole("option").first()).toBeVisible();
    await expect(page.locator('[role="option"]:focus')).toHaveCount(1);
    await expect(page.getByText("Dépense supprimée")).toBeVisible();
    await page.getByRole("button", { name: "Annuler" }).click();
    await expect(row(page)).toBeVisible();
    await expect(page).toHaveURL(/\/activity$/);
    await expect
      .poll(() => liveOnRelay(account.pocketId, PHARMACIE))
      .toBe(true);
  });

  test("refused: its page comes back with the focus, and the error is announced", async ({
    page,
  }) => {
    const settle = await deleteFromDetail(page);
    await settle("refused");
    await expect(page).toHaveURL(new RegExp(`tx=${PHARMACIE}`));
    const article = page.getByRole("article");
    await expect(article).toBeVisible();
    await expect(article).toBeFocused();
    await expect(
      page.locator('[role="status"]', {
        has: page.locator(".pocket-snackbar"),
      }),
    ).toContainText(/\S/);
    await expect(page.getByText("Dépense supprimée")).toHaveCount(0);
    // Kept: it is still in the list.
    await page.getByRole("button", { name: "Retour à l’activité" }).click();
    await expect(row(page)).toBeVisible();
  });

  for (const [where, go, arrived] of [
    [
      "another operation",
      (page: Page) => row(page, BAGUETTE).click(),
      new RegExp(`tx=${BAGUETTE}`),
    ],
    [
      "another month",
      (page: Page) =>
        page.getByRole("link", { name: "Mois précédent" }).first().click(),
      /month=2026-11/,
    ],
    [
      "another screen",
      (page: Page) =>
        page.getByRole("link", { name: "Plan", exact: true }).first().click(),
      /\/plan/,
    ],
  ] as const)
    test(`refused once the person is on ${where}: nothing reopens`, async ({
      page,
    }) => {
      const settle = await deleteFromDetail(page);
      await go(page);
      await expect(page).toHaveURL(arrived);
      await settle("refused");
      await expect(page.locator(".pocket-snackbar")).toBeVisible();
      await expect(page).toHaveURL(arrived);
      await page.waitForTimeout(500);
      await expect(page).toHaveURL(arrived);
    });

  test("refused after going elsewhere and back to the list: nothing reopens", async ({
    page,
  }) => {
    const settle = await deleteFromDetail(page);
    await row(page, BAGUETTE).click();
    await expect(page).toHaveURL(new RegExp(`tx=${BAGUETTE}`));
    await page.getByRole("button", { name: "Retour à l’activité" }).click();
    await expect(page).toHaveURL(/\/activity$/);
    await settle("refused");
    await expect(page.locator(".pocket-snackbar")).toBeVisible();
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\/activity$/);
    await expect(row(page)).toBeVisible();
  });
});
