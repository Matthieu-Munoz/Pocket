// Home on the example world (home.md), the clock pinned to Thursday
// 10 December 2026 (the seeded project): the golden figures,
// validate, skip and move money with their undo, axe on each state, and the
// screenshots of every Phase 3 state.
//
// Local-first (plan, Task WT1): every test's browser holds its own Pocket's
// store, seeded with the example world through the relay; a change made
// "elsewhere" goes through the relay too (`runOnRelay`), then a reload pulls
// it. Writes are local, so nothing here can lose a server's answer.
import type { Locator, Page } from "@playwright/test";
import { sql } from "@pocket/db";
import type { IsoDate } from "@pocket/shared";
import {
  type ExampleWorld,
  exampleIds,
  exampleWorld,
} from "@pocket/shared/fixtures/example-world";
import { openDb } from "./db";
import {
  expect,
  expectAccessible,
  homePocket as hero,
  homeAvailable,
  homeForecast,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";
import { movesDone, relayState, runOnRelay } from "./store";

// The example world, in the browser's store.
test.use({ seed: exampleWorld });

const TODAY = "2026-12-10" as IsoDate;

/**
 * The live validations (`source: due`) of `line` for `month` the relay
 * holds, by amount: what this browser sent once it synced.
 */
async function dueAmounts(
  pocketId: string,
  line: string,
  month: string,
): Promise<number[]> {
  const state = await relayState(pocketId);
  const lineId = state.all("line").find((l) => l.name === line)?.id;
  return state
    .all("transaction")
    .filter(
      (t) =>
        t.source === "due" &&
        t.deletedAt === null &&
        t.lineId === lineId &&
        t.occurrenceMonth === month,
    )
    .map((t) => t.amount);
}

/** An expense of `amount` cents on the current account today, made on another device. */
function spendElsewhere(pocketId: string, id: string, amount: number) {
  return runOnRelay(
    pocketId,
    {
      type: "transaction.upsert",
      id: id as never,
      body: {
        type: "expense",
        amount,
        date: TODAY,
        accountId: exampleIds.accounts.compteCourant,
        description: "Imprévu",
      },
    } as never,
    TODAY,
  );
}

/** Available before reserving the remainder of each flexible line. */
async function expectAvailable(page: Page, amount: string) {
  await expect(homeAvailable(page)).toContainText(amount);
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
  const forecast = homeForecast(page);
  await expect(forecast).toContainText("507,85 €");
  await expect(hero(page)).toContainText("Au 4 janvier si tu suis le plan");
  await expect(forecast).toHaveAccessibleName(
    /Reste prévu au 4 janvier\s: 507 euros 85.*785 euros 65 disponibles moins 277 euros 80 prévus/,
  );
  await expect(homeAvailable(page)).toHaveText(
    "785,65 € disponibles − 277,80 € prévus",
  );
  const pace = hero(page).getByRole("button", {
    name: /Par jour, pendant 26 jours.*19 euros 53 par jour/,
  });
  await expect(pace).toContainText("Par jour, pendant 26 jours");
  // 507,85 ÷ 26, then × 4 up to Sunday.
  await expect(pace).toContainText("19,53 €");
  await expect(pace).toContainText("78,13 €");
  await expect(
    page.getByRole("heading", { name: "Dépenses au fil du mois" }),
  ).toBeVisible();
  const courses = row(page, "Dépenses au fil du mois", "Courses");
  await expect(courses.getByTestId("line-remaining")).toHaveText(
    "13 € restants",
  );
  await expect(courses).toContainText("Cette semaine");
  await expect(courses.getByTestId("line-spent")).toHaveText("22,00 €");
  const size = (amount: Locator) =>
    amount.evaluate((el) => Number.parseFloat(getComputedStyle(el).fontSize));
  expect(await size(courses.getByTestId("line-remaining"))).toBeGreaterThan(
    await size(courses.getByTestId("line-spent")),
  );
  await expect(courses).toContainText("sur 35 €");
  await expect(courses).toContainText("64,30 € sur 155 € ce mois-ci");
  const sorties = row(page, "Dépenses au fil du mois", "Sorties");
  await expect(sorties.getByTestId("line-remaining")).toHaveText(
    "20 € de dépassement",
  );
  expect((await sorties.textContent())?.match(/20\s*€/g)).toHaveLength(1);
  await expect(sorties).not.toContainText("+20 €");
  await expect(row(page, "Dépenses au fil du mois", "Cadeaux")).toContainText(
    "dont 30 € reportés de novembre",
  );
  await expect(row(page, "À venir ce mois-ci", "Électricité")).toContainText(
    "68 €",
  );
  // Hors plan closes the spending it counts in (audit M3).
  await expect(
    page
      .getByRole("region", { name: "Dépenses au fil du mois" })
      .getByRole("listitem")
      .last(),
  ).toContainText("Hors plan");
  await expect(row(page, "Dépenses au fil du mois", "Hors plan")).toContainText(
    "42,50 €",
  );
  await expectAccessible(page, "Home, décembre");
  await shoot(page, "current");
});

test.describe("weekly spending constrained by the month", () => {
  // 133 € last Sunday and 22 € this week use all 155 € of December.
  test.use({
    seed: {
      ...exampleWorld,
      transactions: exampleWorld.transactions.map((transaction) =>
        transaction.id === exampleIds.transactions.coursesDimanche
          ? { ...transaction, amount: 13300 }
          : transaction,
      ),
    },
  });
  test("weekly room does not hide an exhausted monthly budget", async ({
    page,
  }) => {
    await page.goto("/");
    const courses = row(page, "Dépenses au fil du mois", "Courses");
    await expect(courses).toContainText("13 € restants");
    await expect(courses.getByText("Budget du mois épuisé")).toBeVisible();
    await expect(courses.getByRole("link")).toHaveAccessibleName(
      /Budget du mois épuisé/,
    );
  });
});

test("the first spending row clears the phone dock and starts above the desktop fold", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const first = page
    .getByRole("region", { name: "Dépenses au fil du mois" })
    .getByRole("listitem")
    .first();
  await expect(first).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const dock = await page.locator("nav.pocket-dock").boundingBox();
  const phone = await first.boundingBox();
  if (!dock || !phone) throw new Error("Missing dock or spending row");
  expect(phone.y).toBeGreaterThanOrEqual(0);
  expect(phone.y + phone.height).toBeLessThanOrEqual(dock.y);
  const dir = shotsDir("p3-web-home");
  if (dir) await page.screenshot({ path: `${dir}/fold-390.png` });
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(first).toBeInViewport();
  if (dir) await page.screenshot({ path: `${dir}/fold-1280.png` });
});

/**
 * Holds `table` behind an exclusive lock, so every read of it waits, until
 * the returned function lets go (twice is harmless).
 */
async function holdTable(table: "settings" | "sync_records") {
  // Its own pool: the lock holds a connection until the test lets go.
  const db = await openDb(String(process.env.DATABASE_URL));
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
  let ended: Promise<void> | undefined;
  return async () => {
    release();
    await done;
    ended ??= db.$client.end({ timeout: 1 });
    await ended;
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
  // gate reads the settings, then Home's skeleton while this browser's store
  // opens and makes its first pull from the relay, then the page.
  // The APK link waits for the page, never flashing under an empty one.
  const apk = page.getByRole("link", { name: "Télécharger l’app Android" });
  const releaseSettings = await holdTable("settings");
  const releaseRelay = await holdTable("sync_records");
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
    await releaseRelay();
  }
  await expectAvailable(page, "785,65 €");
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
    amount("Dépenses au fil du mois", "Courses", "13 € restants"),
    amount("Dépenses au fil du mois", "Coiffeur", "25 € restants"),
    amount("À venir ce mois-ci", "Électricité", "68 €"),
    amount("À venir ce mois-ci", "Téléphone", "15,99 €"),
    amount("Dépenses au fil du mois", "Hors plan", "42,50 €"),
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

test("a row with Valider is as tall as the others (audit M2)", async ({
  page,
}) => {
  await page.goto("/");
  const due = row(page, "À venir ce mois-ci", "Électricité");
  const auto = row(page, "À venir ce mois-ci", "Téléphone");
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const [a, b] = await Promise.all([due.boundingBox(), auto.boundingBox()]);
    expect(a?.height, `at ${width}`).toBeCloseTo(b?.height ?? 0, 0);
  }
});

test("the compact transfer reminder follows the accounts and opens its actions on tap", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const banner = page.getByRole("region", { name: /^Virement à faire/ });
  const toggle = banner.getByRole("button", { name: /180.*Voyage/ });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  const actions = banner.getByRole("button", {
    name: /Ignorer|C’est fait|Fermer/,
  });
  await expect(actions).toHaveCount(0);
  const accounts = await page.getByTestId("home-pages").boundingBox();
  const compact = await banner.boundingBox();
  if (!accounts || !compact) throw new Error("Missing accounts or reminder");
  expect(compact.y).toBeGreaterThanOrEqual(accounts.y + accounts.height);
  expect(compact.height).toBeLessThanOrEqual(73);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(actions).toHaveCount(3);
  await toggle.click();
  await expect(actions).toHaveCount(0);
});

/** The example world with one transfer to do, of `amount`, its pot named `pot`. */
function oneTransferWorld(
  kind: "potRepay" | "leftoverToPot",
  amount: number,
  pot: string,
): ExampleWorld {
  const [repay, leftover] = exampleWorld.pendingTransfers;
  if (!repay || !leftover) throw new Error("no transfers in the example world");
  const kept =
    kind === "potRepay"
      ? repay
      : { ...leftover, doneAt: null, transferTransactionId: null };
  return {
    ...exampleWorld,
    pots: exampleWorld.pots.map((p) =>
      p.id === exampleIds.pots.voyage ? { ...p, name: pot } : p,
    ),
    pendingTransfers: [{ ...kept, amount }],
  };
}

for (const [kind, amount, pot, sentence] of [
  ["leftoverToPot", 12640, "Voyage", "126,40 € à mettre dans la poche Voyage"],
  [
    "potRepay",
    18000,
    "Vacances d’été",
    "180 € à reprendre de la poche Vacances d’été",
  ],
  [
    "potRepay",
    15000,
    "Assurance auto",
    "150 € à reprendre de la poche Assurance auto",
  ],
  ["potRepay", 125050, "Voyage", "1 250,50 € à reprendre de la poche Voyage"],
] as const) {
  test.describe(`a longer sentence: ${sentence}`, () => {
    test.use({ seed: oneTransferWorld(kind, amount, pot) });

    test("the one-transfer banner never cuts the pot's name: the actions go under it", async ({
      page,
    }) => {
      const banner = page.getByRole("region", { name: /^Virement à faire/ });
      const heading = banner.getByRole("button", { expanded: false });
      const headline = heading.getByText(sentence, { exact: true });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/");
      await expect(heading).toContainText(sentence);
      for (const width of [360, 375, 390, 412, 480, 599]) {
        await page.setViewportSize({ width, height: 844 });
        const drawn = await headline.evaluate((el) => ({
          lines:
            el.clientHeight /
            Number.parseFloat(getComputedStyle(el).lineHeight),
          cut: el.scrollHeight - el.clientHeight,
          width: el.scrollWidth - el.clientWidth,
        }));
        expect(drawn.lines, `two lines at ${width}`).toBeLessThanOrEqual(2);
        expect(drawn.cut, `cut at ${width}`).toBeLessThanOrEqual(1);
        expect(drawn.width, `wide at ${width}`).toBeLessThanOrEqual(1);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await heading.click();
      const [title, ignore, done, close] = await Promise.all([
        banner.getByRole("button", { expanded: true }).boundingBox(),
        banner.getByRole("button", { name: "Ignorer" }).boundingBox(),
        banner.getByRole("button", { name: "C’est fait" }).boundingBox(),
        banner.getByRole("button", { name: "Fermer" }).boundingBox(),
      ]);
      if (!title || !ignore || !done || !close) throw new Error("not drawn");
      // Under the sentence, on one row, with room for all three actions.
      expect(ignore.y).toBeGreaterThanOrEqual(title.y + title.height);
      expect(done.y).toBeCloseTo(ignore.y, 0);
      expect(ignore.x + ignore.width).toBeLessThanOrEqual(done.x + 1);
      expect(done.x + done.width).toBeLessThanOrEqual(close.x + 1);
      expect(close.x + close.width).toBeLessThanOrEqual(390);
      await expectAccessible(page, `Home, ${sentence}`);
      await shoot(page, `banner-${kind}-${amount}`);
    });
  });
}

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

  test("Valider keeps its 48px target past the row's line (audit M2)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const valider = page.getByRole("button", { name: "Valider Électricité" });
    await valider.scrollIntoViewIfNeeded();
    const hits = await valider.evaluate((el) => {
      el.scrollIntoView({ block: "center" });
      const r = el.getBoundingClientRect();
      // 3px over the 40px pill and 3px under it are still the button.
      return [r.top - 3, r.bottom + 3].map((y) =>
        el.contains(document.elementFromPoint(r.x + r.width / 2, y)),
      );
    });
    expect(hits).toEqual([true, true]);
  });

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

test("daily and weekly pace share a row, below the forecast on phones, beside it on desktop", async ({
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
  const calculation = await homeForecast(page).boundingBox();
  const [perDay, perDayLabel, week, weekLabel] = await Promise.all([
    box("19,53 €"),
    box("par jour"),
    box("78,13 €"),
    box("jusqu’à dimanche"),
  ]);
  expect(perDay.y).toBeGreaterThanOrEqual(
    (calculation?.y ?? Infinity) + (calculation?.height ?? 0),
  );
  // Figure above label, centered on each other, in two equal columns.
  const middle = (b: { x: number; width: number }) => b.x + b.width / 2;
  expect(perDayLabel.y).toBeGreaterThanOrEqual(perDay.y + perDay.height - 1);
  expect(middle(perDayLabel)).toBeCloseTo(middle(perDay), 0);
  expect(weekLabel.y).toBeGreaterThanOrEqual(week.y + week.height - 1);
  expect(middle(weekLabel)).toBeCloseTo(middle(week), 0);
  expect(week.y).toBeCloseTo(perDay.y, 0);
  // The columns' centers are half a card apart, by at most the columns' gap,
  // and the pair is centered in the card (audit M6).
  const half = ((cardBox?.width ?? 0) - 2 * 16) / 2;
  expect(middle(week) - middle(perDay)).toBeGreaterThanOrEqual(half - 1);
  expect(middle(week) - middle(perDay)).toBeLessThanOrEqual(half + 16 + 1);
  expect((middle(week) + middle(perDay)) / 2).toBeCloseTo(
    middle(cardBox ?? { x: 0, width: 0 }),
    0,
  );

  await page.setViewportSize({ width: 1440, height: 900 });
  const [wideDay, wideDayLabel, wideWeek] = await Promise.all([
    box("19,53 €"),
    box("par jour"),
    box("78,13 €"),
  ]);
  const forecast = await homeForecast(page).boundingBox();
  expect(wideDay.x).toBeGreaterThan(
    (forecast?.x ?? Infinity) + (forecast?.width ?? 0),
  );
  expect(wideDayLabel.y).toBeGreaterThanOrEqual(wideDay.y + wideDay.height - 1);
  expect(middle(wideDayLabel)).toBeCloseTo(middle(wideDay), 0);
  expect(wideWeek.y).toBeCloseTo(wideDay.y, 0);
  await page.setViewportSize({ width: 1280, height: 900 });
});

test("a purchase within the plan lowers both available and reserved money, leaving the forecast unchanged", async ({
  page,
}) => {
  await page.goto("/");
  await expect(homeForecast(page)).toContainText("507,85 €");
  await page
    .getByRole("link", { name: "Ajouter une dépense" })
    .filter({ visible: true })
    .first()
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox", { name: /^Montant/ }).fill("10");
  await dialog
    .getByRole("option", { name: /^Courses, .*enregistrer$/ })
    .click();
  await expect(page).toHaveURL("/");
  await expectAvailable(page, "775,65 € disponibles − 267,80 € prévus");
  await expect(homeForecast(page)).toContainText("507,85 €");
});

test("the hero speaks after the user's change, never on a month switch", async ({
  page,
}) => {
  {
    await page.goto("/");
    const voice = hero(page).getByRole("status");
    await expect(voice).toHaveText("");
    await row(page, "À venir ce mois-ci", "Électricité")
      .getByRole("button", { name: /^Valider/ })
      .click();
    const dialog = page.getByRole("dialog", { name: /Valider/ });
    await dialog.getByLabel("Montant réel").fill("71,20");
    await dialog.getByRole("button", { name: "Valider" }).click();
    await expect(voice).toContainText("504 euros 65");

    await page.getByRole("link", { name: "Mois suivant" }).click();
    await expect(hero(page, "Marge prévue")).toBeVisible();
    await expect(hero(page, "Marge prévue").getByRole("status")).toHaveText("");
    await page.getByRole("link", { name: "Mois précédent" }).click();
    await expectAvailable(page, "782,45 €");
    await expect(voice).toHaveText("");
  }
});

/**
 * The hero's motions from now on, by what it played (`data-motion`), the
 * digits that started to roll and those that came to rest on their own.
 */
async function watchHero(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as {
      hero: { kinds: string[]; rolled: number; rested: number };
    };
    w.hero = { kinds: [], rolled: 0, rested: 0 };
    const played = new WeakSet<Element>();
    new MutationObserver(() => {
      for (const el of document.querySelectorAll("[data-motion]")) {
        if (played.has(el)) continue;
        played.add(el);
        w.hero.kinds.push(el.getAttribute("data-motion") ?? "");
      }
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-motion"],
    });
    document.addEventListener("animationstart", (e) => {
      if (e.animationName === "pocket-digit-roll") w.hero.rolled++;
    });
    // Captured: counted before the hero hears it and puts its plain text back.
    document.addEventListener(
      "animationend",
      (e) => {
        if (e.animationName === "pocket-digit-roll") w.hero.rested++;
      },
      true,
    );
  });
  return () =>
    page.evaluate(
      () =>
        (
          window as unknown as {
            hero: { kinds: string[]; rolled: number; rested: number };
          }
        ).hero,
    );
}

// 06-motion § The signature moment (P21): movement answers the person.
test("the hero's digits roll after the user's own change, and only cross-fade after a sync", async ({
  page,
  account,
}) => {
  await page.goto("/");
  await expectAvailable(page, "785,65 €");
  // Only the forecast rolls. The account amounts can cross-fade.
  const own = await watchHero(page);
  await row(page, "À venir ce mois-ci", "Électricité")
    .getByRole("button", { name: /^Valider/ })
    .click();
  const dialog = page.getByRole("dialog", { name: /Valider/ });
  await dialog.getByLabel("Montant réel").fill("71,20");
  await dialog.getByRole("button", { name: "Valider" }).click();
  // 507,85 → 504,65: the euros' last digit and the cents' first.
  await expect.poll(async () => (await own()).rolled).toBe(2);
  expect((await own()).kinds).toEqual(["roll"]);
  // At rest the figure is plain text again, at its exact value.
  await expect(page.locator("[data-motion]")).toHaveCount(0);
  await expect(homeForecast(page)).toContainText("504,65 €");
  await expectAvailable(page, "782,45 €");
  // Neither was cut short: the cents rest first, the euros after them.
  expect((await own()).rested).toBe(2);

  // Another device's expense, pulled by this tab's next sync.
  const sync = await watchHero(page);
  await spendElsewhere(
    account.pocketId,
    "0000e2e9-0000-4000-8000-0000000000b1",
    1000,
  );
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(homeForecast(page)).toContainText("494,65 €");
  await expectAvailable(page, "772,45 €");
  expect((await sync()).kinds).toEqual(["fade"]);
  expect((await sync()).rolled).toBe(0);
  await expect(page.locator("[data-motion]")).toHaveCount(0);

  // Reduced motion: the person's own change cross-fades too.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const reduced = await watchHero(page);
  await page
    .getByRole("link", { name: "Ajouter une dépense" })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
  await page.keyboard.type("10");
  await page
    .getByRole("listbox", { name: "C’était quoi ?" })
    .getByRole("option", { name: /^Sans nom, hors plan/ })
    .click();
  await expect(homeForecast(page)).toContainText("484,65 €");
  await expectAvailable(page, "762,45 €");
  expect((await reduced()).kinds).toEqual(["fade"]);
});

test("a roll cut short by leaving Home is over when Home shows again", async ({
  page,
}) => {
  await page.goto("/");
  await expectAvailable(page, "785,65 €");
  // Still rolling when the person leaves, whatever the machine's speed.
  await page.addStyleTag({
    content: ".m-hero-digit { animation-duration: 60s !important; }",
  });
  await row(page, "À venir ce mois-ci", "Électricité")
    .getByRole("button", { name: /^Valider/ })
    .click();
  const dialog = page.getByRole("dialog", { name: /Valider/ });
  await dialog.getByLabel("Montant réel").fill("71,20");
  await dialog.getByRole("button", { name: "Valider" }).click();
  await expect(page.locator("[data-motion=roll]")).toBeVisible();
  const roll = page.locator("[data-motion=roll]");
  await expect(roll).toContainText("504,65 €");
  await expect(roll.locator(".m-hero-digit").first()).toHaveCSS(
    "user-select",
    "none",
  );
  expect(await roll.textContent()).not.toContain("0123456789");
  const main = page.getByRole("navigation");
  await main
    .getByRole("link", { name: "Plan", exact: true })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL(/\/plan/);
  await main
    .getByRole("link", { name: "Accueil", exact: true })
    .filter({ visible: true })
    .click();
  await expectAvailable(page, "782,45 €");
  await expect(page.locator("[data-motion]")).toHaveCount(0);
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
  await homeForecast(page).getByText("Voir le détail").click();
  const detail = page.getByRole("dialog", { name: "D’où vient ce chiffre" });
  await expect(detail).toBeVisible();
  const part = (name: string) =>
    detail.getByRole("listitem").filter({ hasText: name });
  await expect(part("Déjà dépensé")).toContainText("−294,70 €");
  await expect(part("Disponible")).toContainText("785,65 €");
  await expect(part("Dépenses encore prévues")).toContainText("−277,80 €");
  await expect(part("Reste prévu au 4 janvier")).toContainText("507,85 €");
  await detail
    .getByRole("button", { name: /^Dépenses à date fixe et épargne/ })
    .click();
  await expect(
    detail.getByRole("link", { name: /^Déjà payées ou versées/ }),
  ).toHaveAttribute("href", "/activity?month=2026-12");
  await expect(
    detail.getByRole("link", { name: /^Électricité/ }),
  ).toHaveAttribute("href", "/plan?month=2026-12");
  const remaining = detail.getByRole("button", {
    name: /^Dépenses encore prévues/,
  });
  await expect(remaining).toHaveAttribute("aria-expanded", "false");
  await remaining.click();
  await expect(remaining).toHaveAttribute("aria-expanded", "true");
  await expect(detail.getByRole("button", { name: /^Cadeaux/ })).toBeVisible();
  // Sorties is already over budget, so there is no more to reserve.
  await expect(detail.getByRole("button", { name: /^Sorties/ })).toHaveCount(0);
  await expectAccessible(page, "Home, breakdown");
  await page.keyboard.press("Escape");
  await expect(detail).toBeHidden();
});

test("the pace spreads the forecast over the remaining days: 507,85 ÷ 26, × 4 up to Sunday", async ({
  page,
}) => {
  await page.goto("/");
  await hero(page)
    .getByRole("button", { name: /19 euros 53 par jour/ })
    .click();
  const pace = page.getByRole("dialog", { name: "Ton rythme" });
  await expect(pace).toContainText("507,85 €");
  await expect(pace).toContainText("26 jours");
  await expect(pace).toContainText("19,53 €");
  await expect(pace).toContainText("4 jours");
  await expect(pace).toContainText("78,13 €");
  await expectAccessible(page, "Home, spending pace");
});

// 10-accessibility § Text size and zoom: a 390px phone at 200 % text lays out
// 195 CSS px wide, a 375px one 188. The words of a label wrap beside the
// figure, and the figure goes under them where the longest word has no room
// left: neither is ever drawn over the other (owner round 3, E1).
test("D’où vient ce chiffre: no figure over its label, down to 188px", async ({
  page,
}) => {
  await page.goto("/");
  await homeForecast(page).click();
  const detail = page.getByRole("dialog", { name: "D’où vient ce chiffre" });
  await expect(detail).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [390, 320, 195, 188]) {
    await page.setViewportSize({ width, height: 844 });
    // The words themselves, not their boxes: a box can be narrower.
    const rows = await detail.getByRole("listitem").evaluateAll((items) => {
      const words = (el: Element) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect();
      };
      return items.map((item) => {
        const [label, figure] = item.querySelectorAll(":scope > [aria-hidden]");
        if (!label || !figure)
          throw new Error("a row has a label and a figure");
        const [l, f, r] = [
          words(label),
          words(figure),
          item.getBoundingClientRect(),
        ];
        return {
          label: label.firstChild?.textContent,
          beside: l.right <= f.left,
          under: l.bottom <= f.top + 0.5,
          inRow:
            Math.min(l.left, f.left) >= r.left &&
            Math.max(l.right, f.right) <= r.right,
        };
      });
    });
    expect(rows.map((r) => r.label)).toContain(
      "Dépenses à date fixe et épargne",
    );
    for (const r of rows) {
      const at = `${r.label} at ${width}px`;
      expect.soft(r.beside || r.under, `${at}: not overlapping`).toBe(true);
      expect.soft(r.inRow, `${at}: inside its row`).toBe(true);
      // With room for the words, the figure stays on the label's line.
      if (width >= 320) expect.soft(r.beside, `${at}: one line`).toBe(true);
    }
  }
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
  await expectAvailable(page, "782,45 €");
  await expect(row(page, "À venir ce mois-ci", "Électricité")).toHaveCount(0);
  await expectAccessible(page, "Home, validated");

  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expectAvailable(page, "785,65 €");
  await expect(row(page, "À venir ce mois-ci", "Électricité")).toBeVisible();
});

test("a validation reaches the relay once, and Annuler takes it back", async ({
  page,
  account,
}) => {
  await page.goto("/");
  await row(page, "À venir ce mois-ci", "Électricité")
    .getByRole("button", { name: /^Valider/ })
    .click();
  const dialog = page.getByRole("dialog", { name: /Valider/ });
  await dialog.getByLabel("Montant réel").fill("71,20");
  await dialog.getByRole("button", { name: "Valider" }).click();
  await expect(dialog).toBeHidden();
  await expect(snackbar(page)).toContainText("Électricité validée : 71,20 €");
  await expectAvailable(page, "782,45 €");
  await expect
    .poll(() => dueAmounts(account.pocketId, "Électricité", "2026-12"))
    .toEqual([7120]);

  // Annuler removes the one transaction there is, here and on the relay.
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expectAvailable(page, "785,65 €");
  await expect
    .poll(() => dueAmounts(account.pocketId, "Électricité", "2026-12"))
    .toEqual([]);
});

test("a validated row stays collapsed only in its own month", async ({
  page,
}) => {
  {
    await page.goto("/");
    await row(page, "À venir ce mois-ci", "Électricité")
      .getByRole("button", { name: /^Valider/ })
      .click();
    const dialog = page.getByRole("dialog", { name: /Valider/ });
    await dialog.getByRole("button", { name: "Valider" }).click();
    await expect(dialog).toBeHidden();
    await expectAvailable(page, "785,65 €");
    await expect(row(page, "À venir ce mois-ci", "Électricité")).toHaveCount(0);

    // The same page, another month: janvier's Électricité is still due.
    await page.getByRole("link", { name: "Mois suivant" }).click();
    await expect(page).toHaveURL(/\?month=2027-01/);
    await expect(hero(page, "Marge prévue")).toBeVisible();
    const janvier = row(page, "À venir ce mois-ci", "Électricité");
    await expect(janvier).toBeVisible();
    await expect(janvier).toHaveCSS("opacity", "1");
  }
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
  await expectAvailable(page, "814,82 €");
  await expect(provision).toHaveCount(0);
  await expectAccessible(page, "Home, skipped");

  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expectAvailable(page, "785,65 €");
  await expect(provision).toBeVisible();
});

test("move 20 € from Cadeaux to Sorties, then Annuler", async ({ page }) => {
  await page.goto("/");
  const sorties = row(page, "Dépenses au fil du mois", "Sorties");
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
  await expect(sorties.getByTestId("line-remaining")).toHaveText(
    "Tout est dépensé",
  );
  await expect(sorties).not.toContainText("de dépassement");
  await expect(row(page, "Dépenses au fil du mois", "Cadeaux")).toContainText(
    "sur 130 €",
  );
  await expectAvailable(page, "785,65 €");
  await expect(homeForecast(page)).toContainText("527,85 €");
  await expectAccessible(page, "Home, moved");

  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(sorties).toContainText("sur 60 €");
  await expect(homeForecast(page)).toContainText("507,85 €");
  await expect(row(page, "Dépenses au fil du mois", "Cadeaux")).toContainText(
    "sur 150 €",
  );
});

// A move is relative: the dialog's busy guard keeps a double submit to one
// move, and the id it sends lets the store refuse a repeat (ledger R2).
test("a double submit moves once (R2)", async ({ page, account }) => {
  await page.goto("/");
  const sorties = row(page, "Dépenses au fil du mois", "Sorties");
  await sorties
    .getByRole("button", { name: "Prendre sur une autre ligne" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: /^Cadeaux/ }).check();
  // Two submits in the same task, before React renders `saving`.
  await dialog.locator("form").evaluate((form: HTMLFormElement) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  await expect(dialog).toBeHidden();
  await expect(sorties).toContainText("sur 80 €");
  await expect(row(page, "Dépenses au fil du mois", "Cadeaux")).toContainText(
    "sur 130 €",
  );
  expect(await movesDone(page, account.pocketId)).toHaveLength(1);
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(row(page, "Dépenses au fil du mois", "Cadeaux")).toContainText(
    "sur 150 €",
  );
});

test("offline, a skip and a move still land, and reach the relay once back online", async ({
  page,
  account,
}) => {
  await page.goto("/");
  await expectAvailable(page, "785,65 €");
  await page.context().setOffline(true);

  const provision = row(page, "À venir ce mois-ci", "Provision assurance auto");
  await provision.getByRole("button", { name: "Plus d’actions" }).click();
  await page.getByRole("menuitem", { name: "Pas ce mois-ci" }).click();
  await expect(provision).toHaveCount(0);
  await expectAvailable(page, "814,82 €");

  const sorties = row(page, "Dépenses au fil du mois", "Sorties");
  await sorties
    .getByRole("button", { name: "Prendre sur une autre ligne" })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: /^Cadeaux/ }).check();
  await dialog.getByRole("button", { name: /Cadeaux/ }).click();
  await expect(dialog).toBeHidden();
  await expect(sorties).toContainText("sur 80 €");

  await page.context().setOffline(false);
  // Synced: the relay holds the skip's override and the move's two.
  await expect
    .poll(
      async () =>
        (await relayState(account.pocketId))
          .all("lineOverride")
          .filter((o) => o.month === "2026-12").length,
      { timeout: 15_000 },
    )
    .toBe(3);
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
  await expect(header).toContainText("sur 80 €");
  await expect(header).not.toContainText("de plus que prévu");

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

test("a forecast deficit opens the remaining lines and a December-only override", async ({
  page,
  account,
}) => {
  await spendElsewhere(
    account.pocketId,
    "0000e2e0-0000-4000-8000-000000000003",
    60000,
  );
  await page.goto("/");
  const card = hero(page);
  await expect(homeForecast(page)).toContainText("−92,15 €");
  await expect(card).toContainText("Il manque 92,15 € pour tenir le plan.");
  await expectAvailable(page, "185,65 €");
  await expect(
    card.getByRole("button", { name: "Prendre sur une autre ligne" }),
  ).toHaveCount(0);
  const adjust = card.getByRole("button", { name: "Ajuster le plan" });
  await adjust.click();
  const detail = page.getByRole("dialog", { name: "D’où vient ce chiffre" });
  await expect(
    detail.getByRole("button", { name: /^Dépenses encore prévues/ }),
  ).toHaveAttribute("aria-expanded", "true");
  await detail.getByRole("button", { name: /^Cadeaux/ }).click();
  const editor = page.getByRole("dialog", {
    name: "Changer pour ce mois seulement",
  });
  await expect(editor.getByLabel("Mois")).toBeDisabled();
  await expect(editor.getByLabel("Mois")).toHaveValue("2026-12");
  // 20 € plus 30 € brought forward, of which 45 € is spent. The 5 €
  // left on this line replaces 105 €, freeing 100 € in the forecast.
  await editor.getByLabel("Montant").fill("20");
  await editor.getByRole("button", { name: "Enregistrer" }).click();
  await expect(editor).toBeHidden();
  await expect(detail).toBeHidden();
  await expect(homeForecast(page)).toContainText("7,85 €");
  await expectAvailable(page, "185,65 € disponibles − 177,80 € prévus");
  await expect(adjust).toHaveCount(0);
  await expect(row(page, "Dépenses au fil du mois", "Cadeaux")).toContainText(
    "sur 50 €",
  );
  await page.reload();
  await expect(homeForecast(page)).toContainText("7,85 €");
});

test("zero forecast, then zero and negative available budget", async ({
  page,
  account,
}) => {
  const id = "0000e2e0-0000-4000-8000-000000000001";
  await spendElsewhere(account.pocketId, id, 50785);
  await page.goto("/");
  await expect(homeForecast(page)).toContainText("0,00 €");
  await expectAvailable(page, "277,80 €");
  const card = hero(page, "Reste prévu au 4 janvier");
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    card.locator("p", { hasText: "Ton plan utilise tout le budget." }),
  ).toBeVisible();
  // Nothing left to spread: no pace, even with 277,80 € still reserved.
  await expect(card.getByText(/^(par jour|jusqu’à dimanche)$/)).toHaveCount(0);
  await expectAccessible(page, "Home, zero");
  await shoot(page, "zero");

  await spendElsewhere(account.pocketId, id, 78565);
  await page.reload();
  await expect(homeForecast(page)).toContainText("−277,80 €");
  await expectAvailable(page, "277,80 € encore prévus");
  await expect(card).toContainText("Il ne reste rien à dépenser.");
  await expect(card.getByText(/^(par jour|jusqu’à dimanche)$/)).toHaveCount(0);

  // The available budget itself is negative: a move covers the whole
  // shortfall, 10 € overspent and the 277,80 € the plan still needs.
  await spendElsewhere(account.pocketId, id, 79565);
  await page.reload();
  await expect(homeForecast(page)).toContainText("−287,80 €");
  await expect(card).toContainText("Il ne reste rien à dépenser.");
  await expect(card.getByText(/^(par jour|jusqu’à dimanche)$/)).toHaveCount(0);
  await expect(
    card.getByRole("button", { name: "Prendre sur une autre ligne" }),
  ).toHaveCount(0);
  await expectAccessible(page, "Home, negative");
  await shoot(page, "negative");
  await homeForecast(page).click();
  const take = page
    .getByRole("dialog", { name: "D’où vient ce chiffre" })
    .getByRole("button", {
      name: "Prendre sur une autre ligne",
    });
  await expect(take).toBeVisible();
  await take.click();
  const dialog = page.getByRole("dialog", { name: "Trouver 287,80 €" });
  await expect(dialog.getByLabel("Montant")).toHaveValue("287,80");
  // The line with the most room is chosen; it gives its 105 € at most.
  await expect(dialog.getByRole("radio", { name: /^Cadeaux/ })).toBeChecked();
  await expect(dialog).toContainText("105 € au maximum sur Cadeaux");
  await expectAccessible(page, "Home, find the missing money");
  await shoot(page, "find-money");
  await dialog
    .getByRole("button", { name: "Prendre 105 € sur Cadeaux" })
    .click();
  await expect(homeForecast(page)).toContainText("−182,80 €");
  await expect(card).toContainText("Il ne reste rien à dépenser.");
  await expectAvailable(page, "172,80 € encore prévus");
});

test("negative: the forecast detail names hors plan and links to it", async ({
  page,
  account,
}) => {
  // 900 € outside the plan on 10 December: hors plan totals 942,50 €.
  await spendElsewhere(
    account.pocketId,
    "0000e2e0-0000-4000-8000-000000000002",
    90000,
  );
  await page.goto("/");
  await expect(homeForecast(page)).toContainText("−392,15 €");
  const card = hero(page);
  await expect(card).toContainText("Il manque 392,15 € pour tenir le plan.");
  await expect(card).toContainText("Budget dépassé de 114,35 €");
  await expect(card).not.toContainText("942,50 € hors plan");
  await homeForecast(page).click();
  const detail = page.getByRole("dialog", { name: "D’où vient ce chiffre" });
  const link = detail.getByRole("link", {
    name: "Tu as dépensé 942 euros 50 hors plan",
  });
  await expect(link).toBeVisible();
  await expect(link.locator('[aria-hidden="true"]')).toHaveText(
    "Tu as dépensé 942,50 € hors plan",
  );
  await expectAccessible(page, "Home, negative with its cause");
  await shoot(page, "home-negative", "audit-web-months");
  await link.click();
  await expect(page).toHaveURL(
    "/activity?month=2026-12&period=counted&unplanned=1",
  );
});

test.describe("before setup", () => {
  // The example world with setup not done yet.
  test.use({
    seed: {
      ...exampleWorld,
      settings: { ...exampleWorld.settings, setupDoneAt: null },
    },
  });

  test("before setup: Prépare ton premier mois", async ({ page }) => {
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
  });
});

test("a past month not closed yet", async ({ page, account }) => {
  // The example world closes every month up to novembre: reopen novembre (as
  // another device would), so its bills are still to validate.
  await runOnRelay(
    account.pocketId,
    { type: "month.reopen", month: "2026-11" } as never,
    TODAY,
  );
  await page.goto("/?month=2026-11");
  const card = hero(page, "Reste à dépenser");
  await expect(card).toBeVisible();
  await expect(homeForecast(page)).toHaveCount(0);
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
            ? undefined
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

test("an empty browser whose first pull fails: the section error, not a new budget; Réessayer pulls again", async ({
  page,
}) => {
  // The relay holds the example world, but this browser can't reach it yet.
  let failing = true;
  await page.route("**/api/sync/changes*", (route) =>
    failing && route.request().method() === "GET"
      ? route.fulfill({ status: 500, body: "" })
      : route.continue(),
  );
  await page.goto("/");
  const error = page.getByText("Impossible de charger cette partie.");
  await expect(error).toBeVisible();
  // Never the before-setup state: it would invite setup over the real one.
  await expect(
    page.getByRole("link", { name: /Commencer|Reprendre/ }),
  ).toHaveCount(0);

  failing = false;
  await page.getByRole("button", { name: "Réessayer" }).click();
  await expect(error).toBeHidden();
  await expectAvailable(page, "785,65 €");
});

test("Quick Add updates available funds without rolling an unchanged forecast, then undoes once", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expectAvailable(page, "785,65 €");
  const played = await watchHero(page);
  await page
    .getByRole("link", { name: "Ajouter une dépense" })
    .filter({ visible: true })
    .first()
    .click();
  const form = page.getByRole("dialog", { name: "Nouvelle dépense" });
  const key = (name: string) => form.getByRole("button", { name, exact: true });
  const input = form.getByRole("textbox", { name: /^Montant/ });
  await key("Suivant").click();
  await expect(form.getByText("Indique un montant")).toBeVisible();
  for (const name of ["4", "Virgule", "2", "0"]) await key(name).click();
  await expect(input).toHaveValue("4,20");
  const erase = key("Effacer");
  await erase.dispatchEvent("pointerdown", {
    pointerId: 1,
    isPrimary: true,
    button: 0,
  });
  await erase.dispatchEvent("pointercancel", { pointerId: 1, isPrimary: true });
  await page.waitForTimeout(550);
  await expect(input).toHaveValue("4,20");
  await erase.dispatchEvent("pointerdown", {
    pointerId: 2,
    isPrimary: true,
    button: 0,
  });
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.waitForTimeout(550);
  await expect(input).toHaveValue("4,20");
  // A touch one pixel into the key remains inside the stationary hit
  // area even when the face has descended by three pixels.
  const edge = await erase.boundingBox();
  if (!edge) throw new Error("Missing erase key");
  const point = {
    x: Math.round(edge.x + edge.width / 2),
    y: Math.round(edge.y) + 1,
  };
  const touch = await page.context().newCDPSession(page);
  try {
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [point],
    });
    await page.waitForTimeout(170);
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ ...point, x: point.x + 4 }],
    });
    await expect(input).toHaveValue("");
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
  } finally {
    await touch.detach();
  }
  for (const name of ["4", "Virgule", "2", "0"]) await key(name).click();
  await erase.click();
  await expect(input).toHaveValue("4,2");
  await key("0").click();
  await key("Suivant").click();
  await form
    .getByRole("option", { name: /^Courses, .*enregistrer$/ })
    .first()
    .click();
  await expectAvailable(page, "781,45 €");
  await expect(homeForecast(page)).toHaveAccessibleName(
    /507 euros 85.*781 euros 45 disponibles moins 273 euros 60 prévus/,
  );
  expect((await played()).rolled).toBe(0);
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expectAvailable(page, "785,65 €");
  await expect(page.locator("[data-motion]")).toHaveCount(0);
  expect((await played()).rolled).toBe(0);
});

test("an offline expense survives a failed send and reconnect without a second reward", async ({
  page,
  account,
  context,
}) => {
  await page.goto("/");
  await expectAvailable(page, "785,65 €");
  const played = await watchHero(page);
  await page
    .getByRole("link", { name: "Ajouter une dépense" })
    .filter({ visible: true })
    .first()
    .click();
  await expect(page.getByRole("textbox", { name: /^Montant/ })).toBeFocused();
  await context.setOffline(true);
  await page.keyboard.type("4,44");
  await page.getByRole("option", { name: /^Sans nom, hors plan/ }).click();
  await expect(
    page.getByText("Enregistrée dans ce navigateur. Envoi dès que possible."),
  ).toBeVisible();
  await expectAvailable(page, "781,21 €");
  await expect(homeForecast(page)).toContainText("503,41 €");
  await expect.poll(async () => (await played()).rolled).toBeGreaterThan(0);
  await expect(page.locator("[data-motion]")).toHaveCount(0);
  const rolls = (await played()).rolled;
  const copies = async () =>
    (await relayState(account.pocketId))
      .all("transaction")
      .filter((t) => t.amount === 444 && t.deletedAt === null).length;
  expect(await copies()).toBe(0);
  let failures = 0;
  const endpoint = "**/api/sync/changes*";
  await page.route(endpoint, (route) => {
    if (route.request().method() !== "POST") return route.continue();
    failures++;
    return route.fulfill({ status: 503, body: "" });
  });
  await context.setOffline(false);
  await expect.poll(() => failures).toBeGreaterThan(0);
  expect(await copies()).toBe(0);
  await expectAvailable(page, "781,21 €");
  await page.unroute(endpoint);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(copies, { timeout: 15000 }).toBe(1);
  await expect(homeForecast(page)).toContainText("503,41 €");
  expect((await played()).rolled).toBe(rolls);
});
