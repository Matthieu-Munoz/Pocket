// Le point de la semaine on the web (weekly-check-in.md; Phase 6, Task WC3,
// the gate's web check-in), on the example world with the date pinned to
// Sunday 13 December 2026 (POCKET_TODAY, the `seeded-sunday` project):
// the example's figures, a hors plan expense given a line from a chip and
// undone, _C’est le bon_, _Terminer_ back on the screen it was opened
// from (not its editor) and Home's slip gone, axe on
// each state, no sideways scroll at 375 and 188 px (375 at 200 %), and the
// screenshots at 375 and 1280, light and dark, and at 200 %.
//
// The time of day: no E2E spec pins it (POCKET_TODAY pins the date only;
// the server reads its clock for the time, `clockOn` in
// services/checkin.ts), so the example's 19:05 can't be pinned on the
// server. Instead the spec moves the weekly reminder to Sunday 00:00
// (`PATCH /api/settings`): the slip's window then opens at the start of
// the pinned Sunday, so it is due at whatever time the suite runs, as at
// 19:05 after a 19:00 reminder. The 19:04 / 19:05 boundaries are the unit
// tests' (engine checkInBanner, services/checkin). _Fait … à …_ reads the
// real clock, so it is matched by its shape.
//
// On the browser's store (local-first plan, Task WM1): the example's
// additions come from another device through the relay (`runOnRelay`), and
// what the screen writes is read back from the relay.
//
// What the example adds to the seed (weekly-check-in.md § The example):
// Électricité validated at 71,20 €, Courses 12,50 € on Friday 11 (meal
// vouchers), a _Boulangerie_ 4,20 € on Saturday 12 in Espèces; Téléphone
// 15,99 € on the 12th logs itself (automatic).
import { randomUUID } from "node:crypto";
import type { Browser, Locator, Page } from "@playwright/test";
import { accountBalance, type Id, type IsoDate } from "@pocket/shared";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { homeForecast, homePocket } from "./fixtures";
import { sessionState } from "./session";
import {
  expect,
  expectAccessible,
  relayState,
  runOnRelay,
  type StoreAccount,
  shotsDir,
  skipShots,
  test,
  unlockStore,
} from "./store-world";

test.describe.configure({ mode: "serial" });

const SHOTS = "p6-web-checkin";
const L = X.lines;
const A = X.accounts;
const T = X.transactions;

const TODAY = "2026-12-13" as IsoDate;

/** A transaction as another device writes it. */
function upsert(pocketId: Id, id: string, body: Record<string, unknown>) {
  return runOnRelay(
    pocketId,
    { type: "transaction.upsert", id: id as Id, body: body as never },
    TODAY,
  );
}

// The example's additions, once for the file's account (its tests share it).
let prepared: Promise<void> | null = null;
test.beforeEach(async ({ store }) => {
  prepared ??= (async () => {
    await runOnRelay(
      store.pocketId,
      {
        type: "settings.patch",
        body: { reminders: { weeklyDay: 7, weeklyTime: "00:00" } },
      },
      TODAY,
    );
    await runOnRelay(
      store.pocketId,
      {
        type: "due.validate",
        body: {
          lineId: L.electricite,
          month: "2026-12",
          amount: 7120,
          accountId: A.compteCourant,
          date: "2026-12-10",
        } as never,
      },
      TODAY,
    );
    await upsert(store.pocketId, randomUUID(), {
      type: "expense",
      amount: 1250,
      date: "2026-12-11",
      accountId: A.carteTitresRestaurant,
      lineId: L.courses,
    });
    await upsert(store.pocketId, randomUUID(), {
      type: "expense",
      amount: 420,
      date: "2026-12-12",
      accountId: A.especes,
      name: "Boulangerie",
    });
  })();
  await prepared;
});

/** A transaction's line on the relay. */
async function lineIdOf(pocketId: Id, id: string): Promise<string | null> {
  const state = await relayState(pocketId);
  return state.get("transaction", id as Id)?.lineId ?? null;
}

async function settle(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

async function shoot(page: Page, name: string) {
  const dir = shotsDir(SHOTS);
  if (!dir) return skipShots(page, { width: 1280, height: 900 });
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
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

/** 200 %: a 1280 px window lays out 640 CSS px at 2 device pixels each. */
async function shootZoomed(
  browser: Browser,
  baseURL: string,
  store: StoreAccount,
  name: string,
) {
  const dir = shotsDir(SHOTS);
  if (!dir) return;
  const zoomed = await browser.newContext({
    baseURL,
    storageState: sessionState(baseURL, store.token),
    viewport: { width: 640, height: 900 },
    deviceScaleFactor: 2,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
  });
  const page = await zoomed.newPage();
  await unlockStore(page, store.pocketId);
  await page.goto("/check-in");
  await expect(
    page.getByRole("heading", { level: 1, name: "Le point de la semaine" }),
  ).toBeVisible();
  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    await settle(page);
    await page.screenshot({
      path: `${dir}/${name}-zoom200-${scheme}.png`,
      fullPage: true,
    });
  }
  await zoomed.close();
}

/**
 * At 375, and at 188 (375 px at 200 % zoom, 10-accessibility § Text size and
 * zoom), nothing reaches past the window's edge.
 */
async function expectNoSidewaysScroll(page: Page) {
  for (const width of [375, 188]) {
    await page.setViewportSize({ width, height: 812 });
    const wide = await page.evaluate(() => {
      const width = document.documentElement.clientWidth;
      return [...document.querySelectorAll("body *")]
        .filter((el) => {
          if (el.closest("nextjs-portal, dialog")) return false;
          return el.getBoundingClientRect().right > width + 0.5;
        })
        .map((el) => `${el.tagName}.${String(el.className).slice(0, 60)}`);
    });
    expect(wide, `at ${width} px`).toEqual([]);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

const section = (page: Page, name: string) =>
  page.getByRole("region", { name, exact: true });

/** A hors plan row, by what it says. */
const unplannedRow = (page: Page, name: string): Locator =>
  section(page, "Hors plan à ranger")
    .getByRole("listitem")
    .filter({ hasText: name });

const startCheckIn = (page: Page) =>
  homePocket(page).getByRole("button", {
    name: "Commencer, Point de la semaine",
  });

test("Home's slip opens the example week, to the cent", async ({
  page,
  browser,
  baseURL,
  store,
}) => {
  await page.goto("/");
  await expect(
    homePocket(page).getByRole("button", {
      name: "Point de la semaine 2 dépenses à ranger",
    }),
  ).toBeVisible();
  await expect(homeForecast(page)).toContainText("500,45 €");
  await expectAccessible(page, "Home, the check-in slip");
  await shoot(page, "home-check-in");
  // The compact navigation check runs on Thursday. This entry is due on Sunday.
  await page.setViewportSize({ width: 390, height: 844 });
  await startCheckIn(page).click();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page).toHaveURL(/\/check-in$/);

  await expect(
    page.getByRole("heading", { level: 1, name: "Le point de la semaine" }),
  ).toBeVisible();
  await expect(page.getByText("Semaine du 7 déc.")).toBeVisible();

  const week = section(page, "Cette semaine");
  await expect(week).toContainText("189,00 €");
  await expect(week).toContainText(
    "dépensés du lundi 7 au dimanche 13 décembre",
  );
  await expect(
    week.getByRole("link", { name: /^Courses, cette semaine/ }),
  ).toBeVisible();
  await expect(week).toContainText("34,50 €");
  await expect(week).toContainText("sur 35 €");
  await expect(week).toContainText("Reste à dépenser en décembre");
  await expect(week).toContainText("500,45 €");
  // 500,45 = 765,75 − 265,30 still planned; ÷ 23.
  await expect(week).toContainText("21,75 € par jour jusqu’au 4 janvier");

  await expect(unplannedRow(page, "Pharmacie")).toContainText(
    "Mercredi 9 décembre",
  );
  await expect(unplannedRow(page, "Pharmacie")).toContainText("7,40 €");
  await expect(unplannedRow(page, "Boulangerie")).toContainText(
    "Samedi 12 décembre, Espèces",
  );
  await expect(unplannedRow(page, "Boulangerie")).toContainText("4,20 €");
  await expect(
    unplannedRow(page, "Pharmacie").getByRole("toolbar", {
      name: "Ranger dans",
    }),
  ).toContainText("Autre…");

  const next = section(page, "La semaine prochaine");
  await expect(next.getByRole("listitem")).toHaveCount(2);
  await expect(next).toContainText("Netflix");
  await expect(next).toContainText("13,49 €");
  await expect(next).toContainText("Prêt étudiant");
  await expect(next).toContainText("95 €");

  const balance = section(page, "Solde du compte courant");
  await expect(balance).toContainText("Solde dans Pocket");
  await expect(balance).toContainText("1 395,16 €");
  await expect(page.getByRole("button", { name: "Terminer" })).toBeVisible();

  await expectAccessible(page, "Check-in, the example week");
  await expectNoSidewaysScroll(page);
  await shoot(page, "check-in");
  await shootZoomed(browser, String(baseURL), store, "check-in");
});

test("a chip gives Pharmacie a line from the keyboard, Annuler takes it back; a click files it for good", async ({
  page,
  store,
}) => {
  await page.goto("/check-in");
  const row = unplannedRow(page, "Pharmacie");
  const chips = row.getByRole("toolbar", { name: "Ranger dans" });
  await expect(chips.getByRole("button")).toHaveCount(3);
  const [first, second] = await chips.getByRole("button").all();
  if (!first || !second) throw new Error("no chips");
  const secondName = (await second.textContent())?.trim() ?? "";

  // A toolbar: one tab stop, arrows between chips, Enter assigns.
  await first.focus();
  await page.keyboard.press("ArrowRight");
  await expect(second).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(row).toContainText(`Rangée dans ${secondName}`);
  // Within its 2 s window (too short for axe and the shots).
  await row.getByRole("button", { name: "Annuler" }).click();
  await expect(chips).toBeVisible();
  await expect.poll(() => lineIdOf(store.pocketId, T.pharmacie)).toBeNull();

  // Filed for good: the row collapses after its 2 s, Courses takes it in.
  await chips.getByRole("button", { name: "Courses" }).click();
  await expect(row).toContainText("Rangée dans Courses");
  await expect(row).toHaveCount(0, { timeout: 6_000 });
  await expect
    .poll(() => lineIdOf(store.pocketId, T.pharmacie))
    .toBe(L.courses);
  const week = section(page, "Cette semaine");
  await expect(week).toContainText("41,90 €");
  await expect(week).toContainText("6,90 € de plus cette semaine");
  await expect(week).toContainText("189,00 €");
  await expectAccessible(page, "Check-in, Courses over its week");
  await shoot(page, "check-in-over");

  // Back to the example for what follows.
  await upsert(store.pocketId, T.pharmacie, {
    type: "expense",
    amount: 740,
    date: "2026-12-09",
    accountId: A.compteCourant,
    description: "Pharmacie",
  });
});

test("Annuler before the assignment lands: the cancel wins, the row stays", async ({
  page,
  store,
}) => {
  await page.goto("/check-in");
  // Both are local writes now, in order: the cancel, the later one, wins.
  const row = unplannedRow(page, "Pharmacie");
  const chips = row.getByRole("toolbar", { name: "Ranger dans" });
  await chips.getByRole("button", { name: "Courses" }).click();
  await row.getByRole("button", { name: "Annuler" }).click();
  await expect(chips).toBeVisible();
  // Past the assignment's landing and a full window: still listed, unfiled,
  // the focus left where it was.
  await page.waitForTimeout(3_000);
  await expect(chips).toBeVisible();
  expect(await lineIdOf(store.pocketId, T.pharmacie)).toBeNull();
});

test("from the keyboard, focus follows the rows and every assignment is announced", async ({
  page,
  store,
}) => {
  await page.goto("/check-in");
  // The store open: the section and its live region are there.
  await expect(
    page.getByRole("heading", { level: 2, name: "Hors plan à ranger" }),
  ).toBeVisible();
  // What the polite region adds, each time it changes (weekly-check-in.md
  // § Accessibility: _Rangée dans Courses._ for every assignment).
  await page.evaluate(() => {
    const heading = [...document.querySelectorAll("h2")].find(
      (h) => h.textContent === "Hors plan à ranger",
    );
    const region = heading
      ?.closest("section")
      ?.querySelector('[aria-live="polite"]');
    if (!region) throw new Error("no live region");
    const said: string[] = [];
    (window as { said?: string[] }).said = said;
    new MutationObserver((records) => {
      for (const r of records)
        for (const node of r.addedNodes) {
          const words = node.textContent?.trim() ?? "";
          if (words !== "") said.push(words);
        }
    }).observe(region, { childList: true, subtree: true });
  });
  const said = () =>
    page.evaluate(() => (window as { said?: string[] }).said ?? []);

  const pharmacie = unplannedRow(page, "Pharmacie");
  const boulangerie = unplannedRow(page, "Boulangerie");
  const boulangerieId = await boulangerie.getAttribute("data-checkin-row");
  const toolbar = (row: Locator) =>
    row.getByRole("toolbar", { name: "Ranger dans" });

  // Enter on a chip: the chips give way to Annuler, which takes the focus.
  await toolbar(pharmacie).getByRole("button", { name: "Courses" }).focus();
  await page.keyboard.press("Enter");
  const annuler = pharmacie.getByRole("button", { name: "Annuler" });
  await expect(annuler).toBeFocused();
  // Annuler gives the chips back, focused where they were left.
  await page.keyboard.press("Enter");
  await expect(
    toolbar(pharmacie).getByRole("button", { name: "Courses" }),
  ).toBeFocused();
  await expect.poll(() => lineIdOf(store.pocketId, T.pharmacie)).toBeNull();

  // Filed for good: when the row collapses, focus moves to the next row.
  await page.keyboard.press("Enter");
  await expect(annuler).toBeFocused();
  await expect(pharmacie).toHaveCount(0, { timeout: 6_000 });
  await expect(
    toolbar(boulangerie).getByRole("button", { name: "Courses" }),
  ).toBeFocused();

  // The same line again is said again.
  await page.keyboard.press("Enter");
  await expect(
    boulangerie.getByRole("button", { name: "Annuler" }),
  ).toBeFocused();
  await expect(boulangerie).toHaveCount(0, { timeout: 6_000 });
  expect(await said()).toEqual([
    "Rangée dans Courses.",
    "Rangée dans Courses.",
    "Rangée dans Courses.",
  ]);
  // The last row gone, focus stays in the section, on its heading.
  await expect(
    page.getByRole("heading", { level: 2, name: "Hors plan à ranger" }),
  ).toBeFocused();

  // Back to the example for what follows.
  for (const [id, data] of [
    [
      T.pharmacie,
      {
        type: "expense",
        amount: 740,
        date: "2026-12-09",
        accountId: A.compteCourant,
        description: "Pharmacie",
      },
    ],
    [
      boulangerieId,
      {
        type: "expense",
        amount: 420,
        date: "2026-12-12",
        accountId: A.especes,
        name: "Boulangerie",
      },
    ],
  ] as const) {
    await upsert(store.pocketId, String(id), data);
  }
});

// Phase 6 web-checkin nits: no test of the offline state, none of the
// refocus after _Autre…_. Keyboard only (Phase 7, WA1): the picker opens on
// Enter, its line is chosen with the keyboard, focus comes back to the
// row's _Annuler_; every write lands in the browser's store offline and
// reaches the relay once back online.
test("offline, from the keyboard: Autre… files Pharmacie, focus comes back to Annuler; it reaches the relay back online", async ({
  page,
  context,
  store,
}) => {
  await page.goto("/check-in");
  const pharmacie = unplannedRow(page, "Pharmacie");
  await expect(pharmacie).toBeVisible();
  await context.setOffline(true);
  const other = pharmacie
    .getByRole("toolbar", { name: "Ranger dans" })
    .getByRole("button", { name: "Autre…" });
  await other.focus();
  await page.keyboard.press("Enter");
  const picker = page.getByRole("dialog", { name: "Toutes les lignes" });
  await expect(picker).toBeVisible();
  await picker.getByLabel("Rechercher une ligne").focus();
  await page.keyboard.type("Sorties");
  await picker.getByRole("button", { name: /^Sorties/ }).focus();
  await page.keyboard.press("Enter");
  await expect(picker).toBeHidden();
  await expect(pharmacie).toContainText("Rangée dans Sorties");
  await expect(
    pharmacie.getByRole("button", { name: "Annuler" }),
  ).toBeFocused();
  await expect(pharmacie).toHaveCount(0, { timeout: 6_000 });
  // Nothing reached the relay while offline.
  expect(await lineIdOf(store.pocketId, T.pharmacie)).toBeNull();
  await context.setOffline(false);
  await expect
    .poll(() => lineIdOf(store.pocketId, T.pharmacie), { timeout: 15_000 })
    .toBe(L.sorties);
  await upsert(store.pocketId, T.pharmacie, {
    type: "expense",
    amount: 740,
    date: "2026-12-09",
    accountId: A.compteCourant,
    description: "Pharmacie",
  });
});

test("C’est le bon records the check", async ({ page, store }) => {
  await page.goto("/check-in");
  const balance = section(page, "Solde du compte courant");
  await balance.getByLabel("Solde affiché par ta banque").fill("1382,76");
  await expect(balance).toContainText("Ajustement de −12,40 €");
  await expect(balance.getByRole("button", { name: "Corriger" })).toBeVisible();
  await expectAccessible(page, "Check-in, a bank balance typed");
  await balance.getByLabel("Solde affiché par ta banque").fill("");
  await balance.getByRole("button", { name: "C’est le bon" }).click();
  await expect(balance).toContainText("Solde vérifié");
  // On the relay: checked today, the balance unchanged.
  await expect
    .poll(
      async () =>
        (await relayState(store.pocketId)).get("account", A.compteCourant)
          ?.checkedOn,
    )
    .toBe("2026-12-13");
  const state = await relayState(store.pocketId);
  const courant = state.get("account", A.compteCourant);
  expect(courant && accountBalance(courant, state.all("transaction"))).toBe(
    139516,
  );
});

test("Terminer returns to the screen it was opened from, not its editor (RC22), removes the weekly slip from Home and the finished week is still available by URL", async ({
  page,
}) => {
  // Opened over Plan's line editor: Terminer goes back to Plan itself,
  // without the `line` that would reopen the editor (WC5, RC22).
  const editor = page
    .getByRole("region", { name: "Détail" })
    .getByRole("heading", { name: "Courses" });
  await page.goto(`/plan?line=${L.courses}`);
  await expect(editor).toBeVisible();
  await page.goto("/check-in");
  await page.getByRole("button", { name: "Terminer" }).click();
  await expect(page).toHaveURL(/\/plan$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Décembre",
  );
  await expect(editor).toHaveCount(0);

  await page.goto("/");
  await expect(homeForecast(page)).toBeVisible();
  await expect(homePocket(page)).not.toContainText("Point de la semaine");
  await expect(startCheckIn(page)).toHaveCount(0);

  await page.goto("/activity");
  await expect(page.getByRole("link", { name: "Faire le point" })).toHaveCount(
    0,
  );
  await page.goto("/check-in");
  await expect(page).toHaveURL(/\/check-in$/);
  await expect(page.getByText(/^Fait \S+ à \d\d:\d\d$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Terminer" })).toHaveCount(0);
  await expectAccessible(page, "Check-in, done");
  await shoot(page, "check-in-done");
  await page.getByRole("button", { name: "Fermer" }).last().click();
  await expect(page).toHaveURL(/\/activity$/);
});
