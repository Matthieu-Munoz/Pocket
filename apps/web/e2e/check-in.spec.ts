// Point de la semaine as locked (weekly-check-in.md § As locked; D14), on
// the example world with the date pinned to Sunday 13 December 2026
// (POCKET_TODAY, the `seeded-sunday` project): the example's figures in the
// pocket, Pharmacie and Boulangerie as slips, one filed from its tile and
// undone, the other left hors plan (remembered), the balance's _Oui_, the
// week then done with no _Terminer_ and Home's slip gone; the day reader
// from the keyboard; axe on each state, no sideways scroll at 375 and
// 188 px (375 at 200 %), and the screenshots at 320, 360, 390 and 1440,
// light and dark, and at 200 %.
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
import { expectDropped, watchDrop } from "./close-kit";
import { homeForecast, homePocket } from "./fixtures";
import { sessionState } from "./session";
import { waitForPush } from "./store";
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

const SHOTS = "xv-web-close";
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
  for (const width of [320, 360, 390, 1440]) {
    await page.setViewportSize({ width, height: width < 600 ? 812 : 900 });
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
    page.getByRole("heading", { level: 1, name: "Point de la semaine" }),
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
          // Inside a scroller of its own (Home's tickets) it is fine.
          for (let a = el.parentElement; a; a = a.parentElement) {
            const x = getComputedStyle(a).overflowX;
            if (x === "auto" || x === "scroll") return false;
          }
          return el.getBoundingClientRect().right > width + 0.5;
        })
        .map((el) => `${el.tagName}.${String(el.className).slice(0, 60)}`);
    });
    expect(wide, `at ${width} px`).toEqual([]);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

const lock = (page: Page) => page.locator("[data-plan-detail]");
const pocket = (page: Page) => page.locator(".cl-pk");
const front = (page: Page) => page.locator(".cl-pk [data-slip-front]");
const snackbar = (page: Page): Locator =>
  page.getByRole("status").filter({ hasText: /\S/ }).last();

const startCheckIn = (page: Page) =>
  homePocket(page).getByRole("button", {
    name: "Commencer, Point de la semaine",
  });

test("Home's slip opens the example week as locked, to the cent", async ({
  page,
  browser,
  baseURL,
  store,
}) => {
  await page.goto("/");
  await expect(homeForecast(page)).toContainText("500,45 €");
  await page.setViewportSize({ width: 390, height: 844 });
  await startCheckIn(page).click();
  await expect(page).toHaveURL(/\/check-in$/);
  // A phone: × and no dock.
  await expect(page.getByRole("button", { name: "Fermer" })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });

  await expect(
    page.getByRole("heading", { level: 1, name: "Point de la semaine" }),
  ).toBeVisible();
  await expect(lock(page).getByText("Du 7 au 13 décembre")).toBeVisible();
  await expect(page.getByRole("button", { name: "Terminer" })).toHaveCount(0);

  // Slips: Pharmacie in front, Boulangerie and Compte courant behind.
  await expect(
    front(page).getByRole("heading", { level: 2, name: "Pharmacie" }),
  ).toBeVisible();
  await expect(front(page)).toContainText("Mercredi 9, pas dans ton plan");
  await expect(front(page)).toContainText("7,40 €");
  await expect(page.locator(".cl-pk .obj-slip-behind")).toHaveText([
    "Compte courant",
    "Boulangerie",
  ]);
  const tiles = front(page).getByRole("group", { name: "Ranger dans" });
  await expect(
    tiles.getByRole("button", { name: /^Courses\b.*reste/ }),
  ).toBeVisible();

  // The pocket: the week, the yellow part, the pace.
  await expect(pocket(page)).toContainText("Dépensé cette semaine");
  await expect(pocket(page)).toContainText("11,60 € à ranger");
  const reader = page.getByRole("slider", { name: "Jour" });
  await expect(reader).toHaveAttribute(
    "aria-valuetext",
    /^toute la semaine, 189\s€$/,
  );
  await expect(pocket(page)).toContainText("500,45 €");
  await expect(pocket(page)).toContainText("21,75 €");

  // Under it.
  await expect(lock(page).getByText("Budget de la semaine")).toBeVisible();
  await expect(
    lock(page).getByRole("button", {
      name: /^Courses, 34,50\s€ sur 35\s€, reste 0,50\s€/,
    }),
  ).toBeVisible();
  await expect(lock(page).getByText("Tes achats")).toBeVisible();
  await expect(lock(page).getByText("La semaine prochaine")).toBeVisible();
  await expect(lock(page)).toContainText("Netflix");
  await expect(
    lock(page).getByText("Il restera 1 286,67 € sur ton compte courant."),
  ).toBeVisible();

  await expectAccessible(page, "Point, the example week");
  await expectNoSidewaysScroll(page);
  await shoot(page, "point");
  await shootZoomed(browser, String(baseURL), store, "point");
});

test("the day reader: arrows read a day and list it, Escape comes back", async ({
  page,
}) => {
  await page.goto("/check-in");
  const reader = page.getByRole("slider", { name: "Jour" });
  await reader.focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await expect(reader).toHaveAttribute("aria-valuenow", "1");
  await expect(pocket(page)).toContainText("Dépensé mardi 8");
  await expect(
    page.getByRole("heading", { level: 2, name: "Mardi 8 décembre" }),
  ).toBeVisible();
  await expectAccessible(page, "Point, a day read");
  await shoot(page, "point-day");
  await page.keyboard.press("Escape");
  await expect(reader).toHaveAttribute("aria-valuenow", "7");
  await expect(pocket(page)).toContainText("Dépensé cette semaine");
});

test("Pharmacie into Courses from its tile, Annuler takes it back; then filed for good", async ({
  page,
  store,
}) => {
  await page.goto("/check-in");
  await expect(pocket(page)).toContainText("500,45 €");
  // Full motion: Pharmacie's slip falls in whole, then Boulangerie's rises.
  const dropped = await watchDrop(page);
  await front(page)
    .getByRole("button", { name: /^Courses\b.*reste/ })
    .click();
  expectDropped(await dropped());
  await expect(snackbar(page)).toContainText("Pharmacie dans Courses");
  await expect(
    front(page).getByRole("heading", { level: 2, name: "Boulangerie" }),
  ).toBeVisible();
  // Focus on the next slip's question.
  await expect(
    front(page).getByRole("heading", { level: 2, name: "Boulangerie" }),
  ).toBeFocused();
  await expect
    .poll(() => lineIdOf(store.pocketId, T.pharmacie))
    .toBe(L.courses);
  // What can be spent counts to the engine's new value.
  await expect(pocket(page)).not.toContainText("500,45 €");
  await expect(pocket(page)).toContainText("4,20 € à ranger");

  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect.poll(() => lineIdOf(store.pocketId, T.pharmacie)).toBeNull();
  await expect(
    front(page).getByRole("heading", { level: 2, name: "Pharmacie" }),
  ).toBeVisible();
  await expect(pocket(page)).toContainText("500,45 €");

  await front(page)
    .getByRole("button", { name: /^Courses\b.*reste/ })
    .click();
  await expect
    .poll(() => lineIdOf(store.pocketId, T.pharmacie))
    .toBe(L.courses);
});

test("Laisser hors plan is remembered: Boulangerie isn't asked again", async ({
  page,
}) => {
  await page.goto("/check-in");
  await expect(
    front(page).getByRole("heading", { level: 2, name: "Boulangerie" }),
  ).toBeVisible();
  await expect(front(page)).toContainText(
    "Samedi 12, en espèces, pas dans ton plan",
  );
  await front(page).getByRole("button", { name: "Laisser hors plan" }).click();
  await expect(snackbar(page)).toContainText("Boulangerie reste hors plan");
  await expect(
    front(page).getByRole("heading", {
      level: 2,
      name: "Ta banque affiche ce solde ?",
    }),
  ).toBeVisible();
  await page.reload();
  await expect(
    front(page).getByRole("heading", {
      level: 2,
      name: "Ta banque affiche ce solde ?",
    }),
  ).toBeVisible();
  await expect(page.locator(".cl-pk .obj-slip-behind")).toHaveCount(0);
  await expect(front(page)).toContainText("Compte courant, dans Pocket");
  await expectAccessible(page, "Point, the balance");
  await shoot(page, "point-balance");
});

test("Non, corriger opens the sheet: Ta banque affiche, Dans Pocket, Corriger le solde", async ({
  page,
}) => {
  await page.goto("/check-in");
  await front(page).getByRole("button", { name: "Non, corriger" }).click();
  const sheet = page.getByRole("dialog", { name: "Ta banque affiche" });
  await expect(sheet).toContainText("Dans Pocket : 1 395,16 €");
  await expect(
    sheet.getByRole("button", { name: "Corriger le solde" }),
  ).toBeVisible();
  await expectAccessible(page, "Point, the correction sheet");
  await shoot(page, "point-fix");
  const value = sheet.locator("input");
  const save = sheet.getByRole("button", { name: "Corriger le solde" });
  await expect(value).toHaveValue("");
  await expect(save).toBeDisabled();
  await page.setViewportSize({ width: 375, height: 760 });
  await sheet.getByRole("button", { name: "0", exact: true }).click();
  await expect(value).toHaveValue("0");
  await expect(save).toBeEnabled();
  await value.fill("49,50");
  await sheet.getByRole("button", { name: "Changer de signe" }).click();
  await expect(value).toHaveValue("−49,50");
  await expect(sheet).toContainText(/1.444,66.*de moins/);
  await value.fill("-12,345");
  await expect(save).toBeDisabled();
  await value.fill("-100000,01");
  await expect(save).toBeEnabled();
  for (const width of [320, 1100]) {
    await page.setViewportSize({ width, height: 760 });
    await value.fill("-999999,99");
    await value.press("End");
    await expect(save).toBeEnabled();
    await expect
      .poll(() =>
        value.evaluate((input) => input.scrollWidth - input.clientWidth),
      )
      .toBeLessThanOrEqual(1);
    await expect(value).toHaveValue("−999999,99");
  }
  await value.fill("-99999999,99");
  await expect(save).toBeDisabled();

  // What is typed is asked about before it goes.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Abandonner", exact: true }).click();
  await expect(sheet).toBeHidden();
});

test("Annuler on the last answer reopens the week: its slip comes back, nothing marked done", async ({
  page,
  store,
}) => {
  const doneAt = async () =>
    (await relayState(store.pocketId))
      .all("checkIn")
      .find((c) => c.week === "2026-12-07")?.doneAt ?? null;
  await page.goto("/check-in");
  await front(page).getByRole("button", { name: "Non, corriger" }).click();
  const sheet = page.getByRole("dialog", { name: "Ta banque affiche" });
  await sheet.locator("input").fill("1382,76");
  await sheet.getByRole("button", { name: "Corriger le solde" }).click();
  await expect(snackbar(page)).toContainText("Solde corrigé");
  await expect(pocket(page)).toHaveAttribute("data-shut", "new");
  await expect(front(page)).toHaveCount(0);
  // The write lands in the store at once; the week stays open while the
  // answer can be undone.
  await page.waitForTimeout(1500);
  await snackbar(page).getByRole("button", { name: "Annuler" }).click();
  await expect(
    front(page).getByRole("heading", {
      level: 2,
      name: "Ta banque affiche ce solde ?",
    }),
  ).toBeVisible();
  await expect(pocket(page)).not.toHaveAttribute("data-shut", /./);
  await expect(lock(page).getByText("Du 7 au 13 décembre")).toBeVisible();
  // The undo is in the store once its slip is back; the relay has it once
  // the outbox is empty (read before, it may still hold the correction).
  await waitForPush(page, store.pocketId);
  const state = await relayState(store.pocketId);
  const courant = state.get("account", A.compteCourant);
  expect(courant && accountBalance(courant, state.all("transaction"))).toBe(
    139516,
  );
  expect(await doneAt()).toBeNull();
  await page.reload();
  await expect(
    front(page).getByRole("heading", {
      level: 2,
      name: "Ta banque affiche ce solde ?",
    }),
  ).toBeVisible();
});

test("Oui on the last slip: the week is done, no Terminer, Home's slip gone", async ({
  page,
  store,
}) => {
  await page.goto("/check-in");
  await front(page).getByRole("button", { name: "Oui" }).click();
  await expect(snackbar(page)).toContainText("Solde vérifié");
  await expect(pocket(page)).toHaveAttribute("data-shut", "new");
  await expect(page.locator(".cl-pk [data-slip-front]")).toHaveCount(0);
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
  await expect(
    lock(page).getByText(/^Fait \S+ à \d{1,2}\sh(\s\d\d)?$/),
  ).toBeVisible();
  await expectAccessible(page, "Point, done");
  await shoot(page, "point-done");
  // Oui has its Annuler too (every answer can be undone): the week is
  // written done once that snackbar has gone.
  await expect(snackbar(page)).toHaveCount(0, { timeout: 15_000 });
  await expect
    .poll(
      async () =>
        (await relayState(store.pocketId))
          .all("checkIn")
          .find((c) => c.week === "2026-12-07")?.doneAt ?? null,
    )
    .not.toBeNull();

  await page.goto("/");
  await expect(homeForecast(page)).toBeVisible();
  await expect(startCheckIn(page)).toHaveCount(0);
  await page.goto("/check-in");
  await expect(pocket(page)).toHaveAttribute("data-shut", "done");
  await expect(page.getByRole("button", { name: "Terminer" })).toHaveCount(0);
});
