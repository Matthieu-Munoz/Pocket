// Home on the example world (home.md), the clock pinned to Thursday
// 10 December 2026 (the seeded project): the golden figures,
// validate, skip and move money with their undo, axe on each state, and the
// screenshots of every Phase 3 state.
import type { Locator, Page } from "@playwright/test";
import { createDb, sql } from "@pocket/db";
import { exampleNovembreTransactions } from "@pocket/shared/fixtures/example-world";
import {
  expect,
  expectAccessible,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";

test.describe.configure({ mode: "serial" });

/** The hero card: its label is the card's heading. */
function hero(page: Page, label = "Reste à dépenser"): Locator {
  return page
    .getByRole("heading", { name: label, exact: true })
    .locator("xpath=..");
}

/** The hero's figure (Playwright folds the no-break spaces). */
async function expectHero(page: Page, amount: string) {
  await expect(hero(page)).toContainText(amount);
}

async function settle(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

async function shoot(page: Page, name: string, folder = "p3-web-home") {
  const dir = shotsDir(folder);
  if (!dir) return skipShots(page, { width: 1280, height: 900 });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await settle(page);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${scheme}.png`,
        fullPage: true,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1280, height: 900 });
}

/** A row of a Home section, by the line's name. */
function row(page: Page, section: string, name: string): Locator {
  return page
    .getByRole("region", { name: section })
    .getByRole("listitem")
    .filter({ hasText: name });
}

function snackbar(page: Page): Locator {
  return page.getByRole("status").filter({ hasText: /\S/ }).last();
}

test("the golden figures for décembre", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Accueil/);
  await expectHero(page, "785,65 €");
  await expect(hero(page)).toContainText("30,21 €");
  await expect(hero(page)).toContainText("120,86 €");
  await expect(
    page.getByRole("heading", { name: "Dépenses courantes" }),
  ).toBeVisible();
  await expect(row(page, "Dépenses courantes", "Sorties")).toContainText(
    "20 € de plus que prévu",
  );
  await expect(row(page, "Dépenses courantes", "Cadeaux")).toContainText(
    "dont 30 € reportés de novembre",
  );
  await expect(row(page, "À venir ce mois-ci", "Électricité")).toContainText(
    "68 €",
  );
  await expect(row(page, "Hors plan", "Hors plan")).toContainText("42,50 €");
  await expectAccessible(page, "Home, décembre");
  await shoot(page, "current");
});

/**
 * Holds `table` behind an exclusive lock, so every read of it waits, until
 * the returned function lets go (twice is harmless).
 */
async function holdTable(table: "settings" | "transactions") {
  const db = createDb(String(process.env.DATABASE_URL));
  let release = () => {};
  const released = new Promise<void>((resolve) => {
    release = resolve;
  });
  let locked = () => {};
  const isLocked = new Promise<void>((resolve) => {
    locked = resolve;
  });
  const done = db.transaction(async (tx) => {
    await tx.execute(sql.raw(`lock table ${table} in access exclusive mode`));
    locked();
    await released;
  });
  await isLocked;
  return async () => {
    release();
    await done;
  };
}

test("nothing shifts at 375 while Home loads (CLS under 0.01)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  // The layout shifts of the whole load; a shift right after an input does
  // not count (web.dev § CLS).
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as {
        value: number;
        hadRecentInput: boolean;
      }[]) {
        if (!entry.hadRecentInput) w.__cls += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
  // Every loading state paints, every run: the shell while the first-run
  // gate reads the settings, then Home's skeleton while it reads the
  // transactions, then the page.
  // The APK link waits for the page, never flashing under an empty one.
  const apk = page.getByRole("link", { name: "Télécharger l’app Android" });
  const releaseSettings = await holdTable("settings");
  const releaseTransactions = await holdTable("transactions");
  try {
    await page.goto("/", { waitUntil: "commit" });
    await expect(
      page.getByRole("navigation", { name: "Navigation principale" }).first(),
    ).toBeAttached();
    await page.waitForTimeout(500);
    await expect(apk).toBeHidden();
    await releaseSettings();
    await expect(page.getByText("Chargement…")).toBeAttached();
    await page.waitForTimeout(500);
    await expect(apk).toBeHidden();
  } finally {
    await releaseSettings();
    await releaseTransactions();
  }
  await expectHero(page, "785,65 €");
  await expect(apk).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1000);
  const cls = await page.evaluate(
    () => (window as unknown as { __cls: number }).__cls,
  );
  expect(cls).toBeLessThan(0.01);
});

/** The right edge of `locator`'s box. */
async function rightOf(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  if (!box) throw new Error(`No box for ${locator}`);
  return box.x + box.width;
}

/** Home's amounts that must end on their section's right edge (04-layout § Alignment). */
function sectionAmounts(page: Page) {
  const amount = (section: string, name: string, text: string) => ({
    label: `${name} ${text}`,
    section: page.getByRole("region", { name: section }),
    amount: row(page, section, name).getByText(text, { exact: true }),
  });
  return [
    amount("Dépenses courantes", "Courses", "22,00 €"),
    amount("Dépenses courantes", "Coiffeur", "Rien dépensé"),
    amount("À venir ce mois-ci", "Électricité", "68 €"),
    amount("À venir ce mois-ci", "Téléphone", "15,99 €"),
    amount("Hors plan", "Hors plan", "42,50 €"),
  ];
}

test("the amounts of every section end on one right edge", async ({ page }) => {
  await page.goto("/");
  for (const width of [390, 600, 1100, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const amounts = sectionAmounts(page);
    const lines = await rightOf(amounts[0]?.amount as Locator);
    for (const { label, section, amount } of amounts) {
      const end = await rightOf(amount);
      // Each amount ends where its section's column ends…
      expect(end, `${label} at ${width}`).toBeCloseTo(
        await rightOf(section),
        0,
      );
      // …so in one column, every section's amounts line up with the lines'.
      if (width < 1100)
        expect(end, `${label} at ${width}`).toBeCloseTo(lines, 0);
    }
  }
  await page.setViewportSize({ width: 1280, height: 900 });
});

/** How opaque `locator` is drawn: its opacity times its ancestors'. */
function shownOpacity(locator: Locator): Promise<number> {
  return locator.evaluate((el) => {
    let opacity = 1;
    for (let e: Element | null = el; e; e = e.parentElement) {
      opacity *= Number(getComputedStyle(e).opacity);
    }
    return opacity;
  });
}

test("the row menu shows on hover and on focus, without taking the amount's room", async ({
  page,
}) => {
  await page.goto("/");
  await page.emulateMedia({ reducedMotion: "reduce" });
  const electricite = row(page, "À venir ce mois-ci", "Électricité");
  const more = electricite.getByRole("button", { name: "Plus d’actions" });
  await expect.poll(() => shownOpacity(more)).toBe(0);
  await electricite.hover({ position: { x: 120, y: 24 } });
  await expect.poll(() => shownOpacity(more)).toBe(1);
  // Beside the amount, never over it.
  const amount = electricite.getByText("68 €", { exact: true });
  expect(await rightOf(more)).toBeLessThanOrEqual(
    (await amount.boundingBox())?.x ?? 0,
  );
  await page.mouse.move(0, 0);
  await expect.poll(() => shownOpacity(more)).toBe(0);
  await more.focus();
  await expect.poll(() => shownOpacity(more)).toBe(1);
  await more.press("Enter");
  await expect(
    page.getByRole("menuitem", { name: "Pas ce mois-ci" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true });

  test("the row menu always shows, and the name stops before it", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const provision = row(
      page,
      "À venir ce mois-ci",
      "Provision assurance auto",
    );
    const more = provision.getByRole("button", { name: "Plus d’actions" });
    await expect.poll(() => shownOpacity(more)).toBe(1);
    const name = provision.getByText("Provision assurance auto", {
      exact: true,
    });
    expect(await rightOf(name)).toBeLessThanOrEqual(
      (await more.boundingBox())?.x ?? 0,
    );
    // The amounts still end on the section's edge.
    expect(
      await rightOf(provision.getByText("29,17 €", { exact: true })),
    ).toBeCloseTo(
      await rightOf(page.getByRole("region", { name: "À venir ce mois-ci" })),
      0,
    );
    await more.tap();
    await expect(
      page.getByRole("menuitem", { name: "Pas ce mois-ci" }),
    ).toBeVisible();
  });
});

test("the summary figures: two columns at 390, one line from 600", async ({
  page,
}) => {
  await page.goto("/");
  const card = hero(page);
  const box = async (text: string) => {
    const b = await card.getByText(text, { exact: true }).boundingBox();
    if (!b) throw new Error(`No box for ${text}`);
    return b;
  };

  await page.setViewportSize({ width: 390, height: 844 });
  const cardBox = await card.boundingBox();
  const [perDay, perDayLabel, week, weekLabel] = await Promise.all([
    box("30,21 €"),
    box("par jour"),
    box("120,86 €"),
    box("cette semaine"),
  ]);
  // Figure above label, start-aligned, in two equal columns.
  expect(perDayLabel.y).toBeGreaterThanOrEqual(perDay.y + perDay.height - 1);
  expect(perDayLabel.x).toBeCloseTo(perDay.x, 0);
  expect(weekLabel.y).toBeGreaterThanOrEqual(week.y + week.height - 1);
  expect(weekLabel.x).toBeCloseTo(week.x, 0);
  expect(week.y).toBeCloseTo(perDay.y, 0);
  // The second column starts past the middle, by at most the columns' gap.
  const half = ((cardBox?.width ?? 0) - 2 * 16) / 2;
  expect(week.x - perDay.x).toBeGreaterThanOrEqual(half - 1);
  expect(week.x - perDay.x).toBeLessThanOrEqual(half + 16 + 1);

  await page.setViewportSize({ width: 1440, height: 900 });
  const [wideDay, wideDayLabel, wideWeek] = await Promise.all([
    box("30,21 €"),
    box("par jour"),
    box("120,86 €"),
  ]);
  // One line: each label after its figure.
  expect(wideDayLabel.x).toBeGreaterThan(wideDay.x + wideDay.width);
  expect(wideWeek.y).toBeCloseTo(wideDay.y, 0);
  await page.setViewportSize({ width: 1280, height: 900 });
});

test("the hero speaks after the user's change, never on a month switch", async ({
  page,
}) => {
  await withDueCleanup(async () => {
    await page.goto("/");
    const voice = hero(page).getByRole("status");
    await expect(voice).toHaveText("");
    await row(page, "À venir ce mois-ci", "Électricité")
      .getByRole("button", { name: /^Valider/ })
      .click();
    const dialog = page.getByRole("dialog", { name: /Valider/ });
    await dialog.getByLabel("Montant réel").fill("71,20");
    await dialog.getByRole("button", { name: "Valider" }).click();
    await expect(voice).toContainText("782 euros 45");

    await page.getByRole("link", { name: "Mois suivant" }).click();
    await expect(hero(page, "Marge prévue")).toBeVisible();
    await expect(hero(page, "Marge prévue").getByRole("status")).toHaveText("");
    await page.getByRole("link", { name: "Mois précédent" }).click();
    await expectHero(page, "782,45 €");
    await expect(voice).toHaveText("");
  });
});

/** At 390 the `settings` icon stays on the capsule's row (bars spec § Header). */
async function expectSettingsOnSwitcherRow(page: Page) {
  const settings = page.locator("main").getByRole("link", { name: "Réglages" });
  const previous = page.getByRole("link", { name: "Mois précédent" });
  await expect(settings).toBeVisible();
  const [a, b] = await Promise.all([
    settings.boundingBox(),
    previous.boundingBox(),
  ]);
  const middle = (box: typeof a, below = 0) =>
    box ? box.y + (box.height + below) / 2 : -1;
  // The month key is measured with its 3px press base (round 2 § Item 8):
  // the 41px control is what the row centres.
  expect(Math.abs(middle(a) - middle(b, 3))).toBeLessThanOrEqual(1);
}

test("D’où vient ce chiffre", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Reste à dépenser/ }).click();
  const detail = page.getByRole("dialog", { name: "D’où vient ce chiffre" });
  await expect(detail).toBeVisible();
  await expectAccessible(page, "Home, breakdown");
  await page.keyboard.press("Escape");
  await expect(detail).toBeHidden();
});

test("validate Électricité at 71,20 €, then Annuler", async ({ page }) => {
  await page.goto("/");
  await row(page, "À venir ce mois-ci", "Électricité")
    .getByRole("button", { name: /^Valider/ })
    .click();
  const dialog = page.getByRole("dialog", { name: /Valider/ });
  await expect(dialog.getByLabel("Montant réel")).toHaveValue("68");
  await expect(dialog).toContainText("Prévu : 68 €");
  await expectAccessible(page, "Home, Valider");
  await dialog.getByLabel("Montant réel").fill("71,20");
  await dialog.getByRole("button", { name: "Valider" }).click();
  await expect(dialog).toBeHidden();
  await expect(snackbar(page)).toContainText("Électricité validée : 71,20 €");
  await expectHero(page, "782,45 €");
  await expect(row(page, "À venir ce mois-ci", "Électricité")).toHaveCount(0);
  await expectAccessible(page, "Home, validated");

  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expectHero(page, "785,65 €");
  await expect(row(page, "À venir ce mois-ci", "Électricité")).toBeVisible();
});

/**
 * Runs `body`, then deletes the validations (`source = 'due'`) it left, so
 * the next test starts from the golden figures whatever happened. Hands
 * `body` a count of the live (not deleted) due transactions it added for a
 * line's month, and their amounts in cents.
 */
async function withDueCleanup(
  body: (
    dueCount: (line: string, month: string) => Promise<number>,
    dueAmounts: (line: string, month: string) => Promise<number[]>,
  ) => Promise<void>,
) {
  const db = createDb(String(process.env.DATABASE_URL));
  const ids = async () =>
    (
      await db.execute<{ id: string }>(
        sql`select id from transactions where source = 'due'`,
      )
    ).map((r) => r.id);
  const before = new Set(await ids());
  const added = async (line: string, month: string) =>
    (
      await db.execute<{ id: string; amount: number }>(
        sql`select t.id, t.amount from transactions t
            join lines l on l.id = t.line_id
            where t.source = 'due' and t.deleted_at is null
              and l.name = ${line}
              and t.occurrence_month = ${month}`,
      )
    ).filter((r) => !before.has(r.id));
  try {
    await body(
      async (line, month) => (await added(line, month)).length,
      async (line, month) =>
        (await added(line, month)).map((r) => Number(r.amount)),
    );
  } finally {
    for (const id of await ids()) {
      if (before.has(id)) continue;
      await db.execute(
        sql`delete from transaction_tags where transaction_id = ${id}`,
      );
      await db.execute(sql`delete from transactions where id = ${id}`);
    }
    await db.$client.end();
  }
}

test("Réessayer after a lost answer validates once", async ({ page }) => {
  await withDueCleanup(async (dueCount) => {
    // The first POST reaches the server and commits, but its answer is lost.
    let lost = false;
    await page.route("**/api/due/validate", async (route) => {
      if (lost) return route.continue();
      lost = true;
      await route.fetch();
      await route.abort("failed");
    });
    await page.goto("/");
    await row(page, "À venir ce mois-ci", "Électricité")
      .getByRole("button", { name: /^Valider/ })
      .click();
    const dialog = page.getByRole("dialog", { name: /Valider/ });
    await dialog.getByLabel("Montant réel").fill("71,20");
    await dialog.getByRole("button", { name: "Valider" }).click();
    const retry = dialog.getByRole("button", { name: "Réessayer" });
    await expect(retry).toBeVisible();
    expect(await dueCount("Électricité", "2026-12")).toBe(1);

    await retry.click();
    await expect(dialog).toBeHidden();
    await expect(snackbar(page)).toContainText("Électricité validée : 71,20 €");
    await expectHero(page, "782,45 €");
    expect(await dueCount("Électricité", "2026-12")).toBe(1);

    // Annuler removes the one transaction there is.
    await snackbar(page).getByRole("button", { name: "Annuler" }).click();
    await expectHero(page, "785,65 €");
    expect(await dueCount("Électricité", "2026-12")).toBe(0);
  });
});

test("Réessayer with a changed Montant réel keeps one transaction, at the new amount", async ({
  page,
}) => {
  await withDueCleanup(async (dueCount, dueAmounts) => {
    // The first POST reaches the server and commits, but its answer is lost.
    let lost = false;
    await page.route("**/api/due/validate", async (route) => {
      if (lost) return route.continue();
      lost = true;
      await route.fetch();
      await route.abort("failed");
    });
    await page.goto("/");
    await row(page, "À venir ce mois-ci", "Électricité")
      .getByRole("button", { name: /^Valider/ })
      .click();
    const dialog = page.getByRole("dialog", { name: /Valider/ });
    await dialog.getByLabel("Montant réel").fill("71,20");
    await dialog.getByRole("button", { name: "Valider" }).click();
    const retry = dialog.getByRole("button", { name: "Réessayer" });
    await expect(retry).toBeVisible();
    expect(await dueAmounts("Électricité", "2026-12")).toEqual([7120]);

    // The user corrects the amount before trying again.
    await dialog.getByLabel("Montant réel").fill("74,90");
    await retry.click();
    await expect(dialog).toBeHidden();
    await expect(snackbar(page)).toContainText("Électricité validée : 74,90 €");
    await expectHero(page, "778,75 €");
    expect(await dueAmounts("Électricité", "2026-12")).toEqual([7490]);

    await snackbar(page).getByRole("button", { name: "Annuler" }).click();
    await expectHero(page, "785,65 €");
    expect(await dueCount("Électricité", "2026-12")).toBe(0);
  });
});

test("a validated row stays collapsed only in its own month", async ({
  page,
}) => {
  await withDueCleanup(async () => {
    await page.goto("/");
    await row(page, "À venir ce mois-ci", "Électricité")
      .getByRole("button", { name: /^Valider/ })
      .click();
    const dialog = page.getByRole("dialog", { name: /Valider/ });
    await dialog.getByRole("button", { name: "Valider" }).click();
    await expect(dialog).toBeHidden();
    await expectHero(page, "785,65 €");
    await expect(row(page, "À venir ce mois-ci", "Électricité")).toHaveCount(0);

    // The same page, another month: janvier's Électricité is still due.
    await page.getByRole("link", { name: "Mois suivant" }).click();
    await expect(page).toHaveURL(/\?month=2027-01/);
    await expect(hero(page, "Marge prévue")).toBeVisible();
    const janvier = row(page, "À venir ce mois-ci", "Électricité");
    await expect(janvier).toBeVisible();
    await expect(janvier).toHaveCSS("opacity", "1");
  });
});

test("skip Provision assurance auto, then Annuler", async ({ page }) => {
  await page.goto("/");
  const provision = row(page, "À venir ce mois-ci", "Provision assurance auto");
  await provision.getByRole("button", { name: "Plus d’actions" }).click();
  await expectAccessible(page, "Home, row menu");
  await page.getByRole("menuitem", { name: "Pas ce mois-ci" }).click();
  await expect(snackbar(page)).toContainText(
    "Provision assurance auto : pas ce mois-ci",
  );
  await expectHero(page, "814,82 €");
  await expect(provision).toHaveCount(0);
  await expectAccessible(page, "Home, skipped");

  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expectHero(page, "785,65 €");
  await expect(provision).toBeVisible();
});

test("move 20 € from Cadeaux to Sorties, then Annuler", async ({ page }) => {
  await page.goto("/");
  const sorties = row(page, "Dépenses courantes", "Sorties");
  await sorties
    .getByRole("button", { name: "Prendre sur une autre ligne" })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Montant")).toHaveValue("20");
  await dialog.getByRole("radio", { name: /^Cadeaux/ }).check();
  await expectAccessible(page, "Home, move money");
  await dialog.getByRole("button", { name: /Cadeaux/ }).click();
  await expect(dialog).toBeHidden();
  await expect(snackbar(page)).toContainText(
    "20 € pris sur Cadeaux pour Sorties",
  );
  await expect(sorties).toContainText("sur 80 €");
  await expect(sorties).not.toContainText("de plus que prévu");
  await expect(row(page, "Dépenses courantes", "Cadeaux")).toContainText(
    "sur 130 €",
  );
  await expectHero(page, "785,65 €");
  await expectAccessible(page, "Home, moved");

  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(sorties).toContainText("sur 60 €");
  await expect(row(page, "Dépenses courantes", "Cadeaux")).toContainText(
    "sur 150 €",
  );
});

/**
 * Runs `body`, then puts back the month overrides of the named lines as they
 * were, so a move the test leaves behind can't shift the figures after it.
 */
async function withOverridesRestored(
  names: readonly string[],
  month: string,
  body: () => Promise<void>,
) {
  const db = createDb(String(process.env.DATABASE_URL));
  const snapshot = async () =>
    db.execute<{ id: string; line_id: string; amount: number }>(
      sql`select o.id, o.line_id, o.amount from line_overrides o
          join lines l on l.id = o.line_id
          where o.month = ${month} and l.name in ${names}`,
    );
  const before = await snapshot();
  try {
    await body();
  } finally {
    for (const row of await snapshot()) {
      await db.execute(sql`delete from line_overrides where id = ${row.id}`);
    }
    for (const row of before) {
      await db.execute(
        sql`insert into line_overrides (id, line_id, month, amount)
            values (${row.id}, ${row.line_id}, ${month}, ${row.amount})`,
      );
    }
    await db.$client.end();
  }
}

test("a move whose answer is lost moves once, and offers no blind Réessayer", async ({
  page,
}) => {
  await withOverridesRestored(["Sorties", "Cadeaux"], "2026-12", async () => {
    // The first POST reaches the server and commits, but its answer is lost.
    let lost = false;
    await page.route("**/api/plan/move", async (route) => {
      if (lost) return route.continue();
      lost = true;
      await route.fetch();
      await route.abort("failed");
    });
    await page.goto("/");
    const sorties = row(page, "Dépenses courantes", "Sorties");
    await sorties
      .getByRole("button", { name: "Prendre sur une autre ligne" })
      .click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: /^Cadeaux/ }).check();
    await dialog.getByRole("button", { name: /Cadeaux/ }).click();

    // The move may have landed: the dialog closes, Home reloads its figures
    // and says what went wrong; nothing offers to send it again.
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: "Réessayer" })).toHaveCount(
      0,
    );
    await expect(sorties).toContainText("sur 80 €");
    await expect(row(page, "Dépenses courantes", "Cadeaux")).toContainText(
      "sur 130 €",
    );
  });
});

test("a skip whose answer is lost: Home reloads and the row leaves", async ({
  page,
}) => {
  await withOverridesRestored(
    ["Provision assurance auto"],
    "2026-12",
    async () => {
      let lost = false;
      await page.route("**/api/due/skip", async (route) => {
        if (lost) return route.continue();
        lost = true;
        await route.fetch();
        await route.abort("failed");
      });
      await page.goto("/");
      const provision = row(
        page,
        "À venir ce mois-ci",
        "Provision assurance auto",
      );
      await provision.getByRole("button", { name: "Plus d’actions" }).click();
      await page.getByRole("menuitem", { name: "Pas ce mois-ci" }).click();
      await expect(provision).toHaveCount(0);
      await expectHero(page, "814,82 €");
    },
  );
});

test("a line row opens its operations with the line's header", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("link", { name: /^Sorties/ })
    .first()
    .click();
  await expect(page).toHaveURL(/\/activity\?.*line=/);
  const lineId = new URL(page.url()).searchParams.get("line");
  // activity.md § Filtered by a line: the progress, then the schedule in
  // pencil, then Modifier la ligne and Ajouter.
  const header = page.getByRole("region", { name: "Sorties" });
  await expect(header).toContainText("80,00 €");
  await expect(header).toContainText("20 € de plus que prévu");
  await expect(header).toContainText("60 € tous les mois");
  await expect(
    header.getByRole("link", { name: "Modifier la ligne" }),
  ).toHaveAttribute("href", `/plan?line=${lineId}`);
  await expect(header.getByRole("link", { name: "Ajouter" })).toHaveAttribute(
    "href",
    `/add?line=${lineId}`,
  );
  // Prendre sur une autre ligne lives in the overflow menu, not inline.
  await expect(
    header.getByRole("button", { name: "Prendre sur une autre ligne" }),
  ).toHaveCount(0);
  const more = header.getByRole("button", {
    name: "Plus d’actions pour Sorties",
  });
  await more.click();
  // (Each item's text starts with its icon's ligature.)
  await expect(page.getByRole("menuitem")).toHaveText([
    /Modifier la ligne$/,
    /Changer pour ce mois seulement$/,
    /Prendre sur une autre ligne$/,
  ]);
  await page
    .getByRole("menuitem", { name: "Prendre sur une autre ligne" })
    .click();
  const moveDialog = page.getByRole("dialog");
  await expect(moveDialog.getByLabel("Montant")).toHaveValue("20");
  await page.keyboard.press("Escape");
  await expect(moveDialog).toBeHidden();

  // Changer pour ce mois seulement: Plan's month override, décembre fixed.
  await more.click();
  await page
    .getByRole("menuitem", { name: "Changer pour ce mois seulement" })
    .click();
  const sheet = page.getByRole("dialog", {
    name: "Changer pour ce mois seulement",
  });
  await expect(sheet.getByLabel("Mois")).toBeDisabled();
  await expect(sheet.getByLabel("Mois")).toHaveValue("2026-12");
  await expectAccessible(page, "Activity, Changer pour ce mois seulement");
  await sheet.getByLabel("Montant").fill("80");
  await sheet.getByRole("button", { name: "Enregistrer" }).click();
  await expect(sheet).toBeHidden();
  try {
    await expect(header).toContainText("sur 80 €");
    await expect(header).not.toContainText("de plus que prévu");
  } finally {
    // The golden figures again, for the tests after this one.
    const removed = await page.request.delete(
      `/api/lines/${lineId}/overrides/2026-12`,
    );
    expect(removed.ok(), await removed.text()).toBe(true);
  }
  await page.reload();
  await expect(header).toContainText("20 € de plus que prévu");

  // The header's amounts, the day totals and the rows' amounts share one
  // right edge (04-layout § Alignment).
  await page.setViewportSize({ width: 1440, height: 900 });
  const right = async (locator: Locator) => {
    const box = await locator.boundingBox();
    return (box?.x ?? 0) + (box?.width ?? 0);
  };
  const edges = [
    await right(header.getByText("80,00 €", { exact: true })),
    await right(
      page.getByRole("heading", { name: /^Hier,/ }).getByText("38,00 €"),
    ),
    await right(
      page
        .getByRole("option", { name: /^Sorties, 38 euros/ })
        .getByText("38,00 €"),
    ),
  ];
  for (const edge of edges) expect(edge).toBeCloseTo(edges[0] ?? 0, 0);

  // At 390 the two buttons wrap and start on one edge.
  await page.setViewportSize({ width: 390, height: 844 });
  const edit = await header
    .getByRole("link", { name: "Modifier la ligne" })
    .boundingBox();
  const add = await header.getByRole("link", { name: "Ajouter" }).boundingBox();
  expect(add?.y ?? 0).toBeGreaterThan(edit?.y ?? 0);
  expect(add?.x).toBeCloseTo(edit?.x ?? -1, 0);
  await page.setViewportSize({ width: 1280, height: 900 });

  await expectAccessible(page, "Activity, filtered by Sorties");
  await shoot(page, "activity-line");
});

test("a closed month and a future one", async ({ page }) => {
  await page.goto("/?month=2026-11");
  await expect(hero(page, "Reste du mois")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "À venir ce mois-ci" }),
  ).toHaveCount(0);
  // Shown once, in the hero's status line; the month header doesn't repeat it.
  // (The hero's spoken label, screen-reader only, says it as well.)
  await expect(
    page.getByText(/Modifié après clôture/).and(page.locator(":not(.sr-only)")),
  ).toHaveCount(1);
  await expect(hero(page, "Reste du mois")).toContainText(
    "Modifié après clôture",
  );
  await expect(page.locator("main header")).not.toContainText(
    "Modifié après clôture",
  );
  await expectAccessible(page, "Home, novembre (closed)");
  await page.setViewportSize({ width: 390, height: 844 });
  await expectSettingsOnSwitcherRow(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await shoot(page, "closed");

  await page.goto("/?month=2027-01");
  await expect(hero(page, "Marge prévue")).toBeVisible();
  await expectAccessible(page, "Home, janvier (future)");
  await page.setViewportSize({ width: 390, height: 844 });
  await expectSettingsOnSwitcherRow(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await shoot(page, "future");
});

test("zero and negative", async ({ page }) => {
  const db = createDb(String(process.env.DATABASE_URL));
  const id = "0000e2e0-0000-4000-8000-000000000001";
  const { accounts } = (await (
    await page.request.get("/api/accounts")
  ).json()) as { accounts: { id: string; kind: string }[] };
  const account = accounts.find((a) => a.kind === "current") ?? accounts[0];
  const spend = async (amount: number) => {
    const put = await page.request.put(`/api/transactions/${id}`, {
      data: {
        type: "expense",
        amount,
        date: "2026-12-10",
        accountId: account?.id,
        description: "Imprévu",
      },
    });
    expect(put.ok(), await put.text()).toBe(true);
  };
  try {
    // Hors plan takes it all: exactly nothing left.
    await spend(78565);
    await page.goto("/");
    await expectHero(page, "0 €");
    // The sentence, then the figures at 0,00 € (Hero amount, zero).
    const card = hero(page);
    const sentence = await card
      .locator("p", { hasText: "Plus rien à dépenser" })
      .boundingBox();
    const perDay = await card
      .getByText("par jour", { exact: true })
      .boundingBox();
    expect(sentence?.y ?? Infinity).toBeLessThan(perDay?.y ?? -Infinity);
    await expectAccessible(page, "Home, zero");
    await shoot(page, "zero");

    // 100 € more than the plan: the hero offers to take it from a line.
    await spend(88565);
    await page.goto("/");
    await expectHero(page, "100 €");
    const take = page.getByRole("button", {
      name: "Prendre sur une autre ligne",
    });
    await expect(take.first()).toBeVisible();
    await expectAccessible(page, "Home, negative");
    await shoot(page, "negative");
  } finally {
    await db.execute(
      sql`delete from transaction_tags where transaction_id = ${id}`,
    );
    await db.execute(sql`delete from transactions where id = ${id}`);
    await db.$client.end();
  }
});

// Audit round, lane web-months, Task WM2 (M1): the negative hero names its
// biggest contributor, and that part opens Activity on it (home.md § States,
// Negative; the round's seed figures).
test("negative: the hero names hors plan and links to it", async ({ page }) => {
  const db = createDb(String(process.env.DATABASE_URL));
  const id = "0000e2e0-0000-4000-8000-000000000002";
  const { accounts } = (await (
    await page.request.get("/api/accounts")
  ).json()) as { accounts: { id: string; kind: string }[] };
  const account = accounts.find((a) => a.kind === "current") ?? accounts[0];
  try {
    // 900 € outside the plan on 10 December: hors plan totals 942,50 €.
    const put = await page.request.put(`/api/transactions/${id}`, {
      data: {
        type: "expense",
        amount: 90000,
        date: "2026-12-10",
        accountId: account?.id,
        description: "Imprévu",
      },
    });
    expect(put.ok(), await put.text()).toBe(true);
    await page.goto("/");
    await expectHero(page, "114,35 €");
    const card = hero(page);
    // The drawn words (the link's spoken words follow them in the text).
    await expect(
      card.locator("p", { hasText: "de plus que le plan ce mois-ci" }),
    ).toContainText(
      "114,35 € de plus que le plan ce mois-ci, dont 942,50 € hors plan",
    );
    // The named part: its own focus stop, spoken as the shared words say.
    const link = card.getByRole("link", {
      name: "dont 942 euros 50 hors plan",
    });
    await expect(link).toBeVisible();
    await expect(link.locator('[aria-hidden="true"]')).toHaveText(
      "dont 942,50 € hors plan",
    );
    await expectAccessible(page, "Home, negative with its cause");
    await shoot(page, "home-negative", "audit-web-months");
    await link.click();
    await expect(page).toHaveURL(
      "/activity?month=2026-12&from=2026-12-05&to=2027-01-04&unplanned=1",
    );
  } finally {
    await db.execute(
      sql`delete from transaction_tags where transaction_id = ${id}`,
    );
    await db.execute(sql`delete from transactions where id = ${id}`);
    await db.$client.end();
  }
});

test("before setup: Prépare ton premier mois", async ({ page }) => {
  const db = createDb(String(process.env.DATABASE_URL));
  const [before] = await db.execute<{ setup_done_at: string | null }>(
    sql`select setup_done_at from settings`,
  );
  try {
    await db.execute(sql`update settings set setup_done_at = null`);
    await page.goto("/");
    await expect(
      page.getByText("Prépare ton premier mois", { exact: true }),
    ).toBeVisible();
    // home.md § States: no Add button before setup, in the sidebar or the dock.
    const add = page.getByRole("link", { name: "Ajouter une dépense" });
    await expect(add).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(add).toHaveCount(0);
    await page.setViewportSize({ width: 1280, height: 900 });
    await expectAccessible(page, "Home, before setup");
    await shoot(page, "before-setup");
  } finally {
    await db.execute(
      sql`update settings set setup_done_at = ${before?.setup_done_at ?? null}`,
    );
    await db.$client.end();
  }
});

test("a past month not closed yet", async ({ page }) => {
  // The seed closes every month up to novembre: reopen novembre for the shot,
  // its seeded rows set aside so its bills are still to validate; then put
  // the close and the rows back and drop what the automatic loop logged.
  const db = createDb(String(process.env.DATABASE_URL));
  const ids = async () =>
    new Set(
      (await db.execute<{ id: string }>(sql`select id from transactions`)).map(
        (r) => r.id,
      ),
    );
  const before = await ids();
  const novembre = exampleNovembreTransactions.map((t) => t.id);
  const setAside = (aside: boolean) =>
    Promise.all(
      novembre.map((id) =>
        db.execute(
          aside
            ? sql`update transactions set deleted_at = now() where id = ${id}`
            : sql`update transactions set deleted_at = null where id = ${id}`,
        ),
      ),
    );
  try {
    await setAside(true);
    await db.execute(
      sql`update month_closes set reopened_at = now() where month = '2026-11'`,
    );
    await page.goto("/?month=2026-11");
    const card = hero(page);
    await expect(card).toBeVisible();
    // Not the closed month's _Reste du mois_.
    await expect(hero(page, "Reste du mois")).toHaveCount(0);
    // A passed due date isn't late: _Prévu le 5, à valider_, no `schedule`.
    const late = row(page, "À venir ce mois-ci", "Prévu le 5, à valider");
    await expect(late.first()).toBeVisible();
    await expect(late.first()).not.toContainText("schedule");
    await expectAccessible(page, "Home, novembre (past, not closed)");
    await page.setViewportSize({ width: 390, height: 844 });
    await expectSettingsOnSwitcherRow(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await shoot(page, "past-open");
  } finally {
    await db.execute(
      sql`update month_closes set reopened_at = null where month = '2026-11'`,
    );
    await setAside(false);
    for (const id of await ids()) {
      if (before.has(id)) continue;
      await db.execute(
        sql`delete from transaction_tags where transaction_id = ${id}`,
      );
      await db.execute(sql`delete from transactions where id = ${id}`);
    }
    await db.$client.end();
  }
});

test("nothing scrolls sideways at 390", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const overflow = () =>
    page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      const wide = [...document.querySelectorAll("body *")]
        .filter((el) => el.getBoundingClientRect().right > width + 0.5)
        // Inside a container that scrolls or clips, it doesn't widen the page.
        .filter((el) => {
          for (
            let p = el.parentElement;
            p && p !== document.body;
            p = p.parentElement
          ) {
            if (getComputedStyle(p).overflowX !== "visible") return false;
          }
          return true;
        })
        .slice(-4)
        .map(
          (el) =>
            `${el.tagName.toLowerCase()}[${el.textContent?.slice(0, 30)}] in ${el.parentElement?.closest("[aria-label],section,header")?.getAttribute("aria-label") ?? el.parentElement?.closest("section,header")?.tagName} → ${Math.round(el.getBoundingClientRect().right)}`,
        );
      return { scroll: document.documentElement.scrollWidth, width, wide };
    });
  for (const url of ["/", "/?month=2026-11", "/?month=2027-01"]) {
    await page.goto(url);
    await expect(
      hero(
        page,
        url === "/?month=2026-11"
          ? "Reste du mois"
          : url === "/"
            ? "Reste à dépenser"
            : "Marge prévue",
      ),
    ).toBeVisible();
    const o = await overflow();
    expect(o.scroll, `${url}: ${o.wide.join(" | ")}`).toBeLessThanOrEqual(
      o.width,
    );
  }
  await page.goto("/");
  await page
    .getByRole("link", { name: /^Sorties/ })
    .first()
    .click();
  await expect(page.getByRole("region", { name: "Sorties" })).toBeVisible();
  const o = await overflow();
  expect(o.scroll, `activity: ${o.wide.join(" | ")}`).toBeLessThanOrEqual(
    o.width,
  );
});
