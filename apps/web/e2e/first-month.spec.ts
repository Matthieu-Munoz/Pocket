// The first month starts from the balances (owner round 4, design §1, §7):
// setup's last step, then Home with the same figure, on the 5th, the 15th,
// 31 December and 4 January; the first month's words on the other screens;
// the restart of a first month already under way. The worked example: month
// from the 5th, 1 200 € on the current account, Salaire 2 400 € and Loyer
// 780 € the 5th, Téléphone 16 € the 20th, Épargne 100 € the 28th, Courses
// 300 € a month. Each test's day is its tag (playwright.config.ts).
// Screenshots with E2E_SHOTS set: 390 and 1280 px, light and dark.
import type { Page } from "@playwright/test";
import type { Id, IsoDate, MonthKey } from "@pocket/shared";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { firstMonthWorld } from "../src/ui/first-month/first-month.testing";
import {
  expect,
  expectAccessible,
  expectNoSidewaysScroll,
  frontSlip,
  homeForecast,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";
import {
  pocketOf,
  relayState,
  runOnRelay,
  waitForPush,
  worldTransaction,
} from "./store";

const { accounts: A, lines: L, pots: P } = exampleIds;
const DEC = "2026-12" as MonthKey;
const SET_UP = "2026-12-06T10:00:00.000Z";

const main = (page: Page) => page.getByRole("main");
/** The step's pinned _Reste à dépenser aujourd’hui_ (a step left stays in the DOM, hidden). */
const pinned = (page: Page) =>
  page
    .locator("[data-pinned]")
    .filter({ hasText: "Reste à dépenser aujourd’hui" });
const line = (page: Page, name: string) =>
  page.getByRole("checkbox", { name: new RegExp(`^${name}, `) });
/** The step's last row: what the spending lines still plan. */
const stillPlanned = (page: Page) =>
  main(page)
    .getByRole("listitem")
    .filter({ hasText: "Dépenses au fil du mois, encore prévues" });
const snackbar = (page: Page) =>
  page.getByRole("status").filter({ hasText: "Ton mois part d’aujourd’hui" });

async function openStep(page: Page) {
  await page.goto("/setup/already");
  await expect(
    page.getByRole("heading", {
      level: 1,
      name: /Ce qui reste à venir ce mois-ci$/,
    }),
  ).toBeVisible();
}

/** _Commencer_, then Home: the step's figure, to the cent. */
async function begin(page: Page, figure: string) {
  await expect(pinned(page)).toContainText(figure);
  await page.getByRole("button", { name: "Commencer" }).click();
  await expect(page).toHaveURL("/");
  await expect(homeForecast(page)).toContainText(figure);
}

async function shoot(page: Page, name: string) {
  const dir = shotsDir("owner-four-web");
  if (!dir) return skipShots(page, { width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [width, height] of [
    [390, 844],
    [1280, 900],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.waitForTimeout(250);
      await page.screenshot({
        path: `${dir}/web-${name}-${width}-${colorScheme}.png`,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test.describe("setup's last step, a bill its pot pays", () => {
  const world = firstMonthWorld({ current: 115000, cash: 5000 });
  test.use({
    seed: {
      ...world,
      lines: world.lines.map((l) =>
        l.id === L.telephone ? { ...l, paidFromPotId: P.epargneGenerale } : l,
      ),
    },
  });

  test("one more row gives back what the pot covers: 1 200 − 16 − 100 + 16 − 203 = 897 € @2026-12-15", async ({
    page,
  }) => {
    await openStep(page);
    await expect(
      main(page)
        .getByRole("listitem")
        .filter({ hasText: "Payé avec la poche Épargne générale" }),
    ).toContainText("+16 €");
    await expect(stillPlanned(page)).toContainText("−203 €");
    await expectAccessible(page, "setup step 6, a pot-paid bill");
    await expectNoSidewaysScroll(page, "setup step 6, a pot-paid bill", 195);
    await shoot(page, "setup-step-6-pot");
    await begin(page, "897,00 €");
  });
});

test.describe("setup's last step", () => {
  test.use({ seed: firstMonthWorld({ current: 115000, cash: 5000 }) });

  test("the 15th: 1 084 − 203 of Courses = 881 €, followed by every change, then on every screen @2026-12-15", async ({
    page,
  }) => {
    await openStep(page);
    await expect(
      page.getByRole("heading", { level: 1, name: /^Étape 4 sur 4, / }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Passer" })).toHaveCount(0);
    await expect(main(page)).toContainText("Sur tes comptes aujourd’hui");
    await expect(main(page)).toContainText("1 200,00 €");
    await expect(pinned(page)).toContainText("881,00 €");
    // 300 € over 21 of 31 days: 1 200 − 16 − 100 − 203 = 881.
    await expect(stillPlanned(page)).toContainText("−203 €");
    // What was due before today is in the balances: not listed.
    await expect(page.getByRole("checkbox")).toHaveCount(2);
    await expect(line(page, "Téléphone")).toBeChecked();
    await expect(line(page, "Épargne")).toBeChecked();
    await expectAccessible(page, "setup step 6");
    await expectNoSidewaysScroll(page, "setup step 6", 390);
    await expectNoSidewaysScroll(page, "setup step 6 at 200 %", 195);
    await shoot(page, "setup-step-6");

    // A tick.
    await line(page, "Téléphone").uncheck();
    await expect(pinned(page)).toContainText("897,00 €");
    await line(page, "Téléphone").check();
    // An amount, for this month only.
    await page
      .getByRole("button", { name: "Modifier le montant de Téléphone" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Téléphone, ce mois-ci" });
    await expectAccessible(page, "a line's amount this month");
    await shoot(page, "setup-step-6-amount");
    await dialog.getByLabel("Montant").fill("20");
    await dialog.getByRole("button", { name: "Enregistrer" }).click();
    await expect(pinned(page)).toContainText("877,00 €");
    // A balance, in place; emptied, it is asked for.
    await page
      .getByRole("button", { name: "Modifier le solde d’Espèces" })
      .click();
    const cash = page.getByLabel("Espèces", { exact: true });
    await cash.fill("");
    await page.getByRole("button", { name: "Commencer" }).click();
    await expect(page.getByText("Indique un montant")).toBeVisible();
    await expect(cash).toBeFocused();
    await cash.fill("54");
    await expect(main(page)).toContainText("1 204,00 €");
    await shoot(page, "setup-step-6-balance");
    await begin(page, "881,00 €");

    // Home: the opening leads the breakdown.
    await homeForecast(page).click();
    const detail = page.getByRole("dialog", { name: /^D’où vient / });
    await expect(detail).toContainText("Sur tes comptes au 15 décembre");
    await expect(detail).not.toContainText("Revenus attendus");
    await expectAccessible(page, "Home, the first month's breakdown");
    await shoot(page, "home-breakdown");
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 1280, height: 900 });

    // Plan: the opening row, the ignored lines in no total.
    await page.goto("/plan");
    const figures = page.locator(".plan-pocket");
    await expect(figures).toContainText("Sur tes comptes au 15 décembre");
    await expect(figures).toContainText("1 204 €");
    // Téléphone 20, Épargne 100, Courses 203 (21 of 31 days).
    for (const [section, total] of [
      ["Dépenses à date fixe", "20 €"],
      ["Épargne", "100 €"],
      ["Dépenses au fil du mois", "203 €"],
    ] as const) {
      await expect(
        page.getByRole("region", { name: section, exact: true }),
      ).toContainText(total);
    }
    await expect(figures).toContainText("Marge prévue881,00 €");
    await expect(
      page.getByRole("option", { name: /Loyer, 780 euros.*avant Pocket$/ }),
    ).toBeVisible();
    await expectAccessible(page, "Plan, the first month");
    await expectNoSidewaysScroll(page, "Plan, the first month", 390);
    await shoot(page, "plan");

    // Rapports waits for the first close (the lock's first month); the year
    // grid names the month as partial.
    await page.goto("/reports");
    await expect(
      page.getByText("Ton premier rapport arrive quand tu clôtures décembre"),
    ).toBeVisible();
    await expectNoSidewaysScroll(page, "Rapports, the first month", 390);
    await shoot(page, "reports");
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("/ahead/year");
    await expect(
      page.getByRole("slider", { name: /^Mois (affiché|des lignes)$/ }),
    ).toBeVisible();
    await shoot(page, "year-grid");
  });

  test("Add, a date before the start: said, and nothing moves @2026-12-15", async ({
    page,
  }) => {
    await openStep(page);
    await begin(page, "881,00 €");
    await page.goto(`/add#line=${L.courses}`);
    const note = page.getByText(
      "Avant le 15 décembre, c’est déjà dans tes soldes",
    );
    await expect(note).toHaveCount(0);
    const date = page.getByLabel("Date", { exact: true });
    await date.selectOption({ label: "Hier" });
    await expect(note).toBeVisible();
    await expectAccessible(page, "Add, a date before the start");
    await date.selectOption({ label: "Aujourd’hui" });
    await expect(note).toHaveCount(0);
    await date.selectOption({ label: "Hier" });
    await page.getByLabel("Montant").first().fill("42");
    await page.getByRole("button", { name: "Enregistrer" }).first().click();
    await expect(page).not.toHaveURL(/\/add/);
    await page.goto("/");
    await expect(homeForecast(page)).toContainText("881,00 €");
    // Listed, as from before Pocket; not in its line's list.
    await page.goto("/activity");
    await expect(main(page)).toContainText("Avant Pocket");
    await page.goto(`/activity?month=${DEC}&period=counted#line=${L.courses}`);
    await expect(main(page)).toContainText("Courses");
    await expect(main(page)).not.toContainText("42,00 €");
  });

  test("Add on a phone, then the edit form: the sentence under the date @2026-12-15", async ({
    page,
  }) => {
    await openStep(page);
    await begin(page, "881,00 €");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/add");
    const note = page.getByText(
      "Avant le 15 décembre, c’est déjà dans tes soldes",
    );
    const date = page.getByLabel("Date", { exact: true });
    // The keypad first; the options are on the next screen.
    await page.getByLabel("Montant").first().fill("42");
    await page.getByRole("button", { name: "Suivant" }).click();
    // On a phone the date is behind its chip, in a sheet (WT3).
    await page.getByRole("button", { name: "Date : Aujourd’hui" }).click();
    const sheet = page.getByRole("dialog", { name: "Date" });
    // One press is the answer (WB-58).
    await sheet.getByRole("button", { name: "Hier" }).click();
    await expect(sheet).toBeHidden();
    await note.scrollIntoViewIfNeeded();
    await expect(note).toBeInViewport({ ratio: 1 });
    await expectAccessible(page, "Add on a phone, a date before the start");
    await shoot(page, "add-before-start");

    // On a bill still to come: it no longer is, whatever was paid.
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`/add#line=${L.telephone}`);
    await date.selectOption({ label: "Hier" });
    const settled = page.getByText(
      "tes comptes ne changent pas, et Téléphone n’est plus à payer en décembre.",
    );
    await expect(settled).toBeVisible();
    await page.getByLabel("Montant").first().fill("10");
    await page.getByRole("button", { name: "Enregistrer" }).first().click();
    await expect(page).not.toHaveURL(/\/add/);
    await page.goto("/");
    await expect(homeForecast(page)).toContainText("897,00 €");
    await waitForPush(page);
    const [row] = (await relayState(pocketOf(page)))
      .all("transaction")
      .filter((t) => t.lineId === L.telephone);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/add#edit=${row?.id}`);
    await settled.scrollIntoViewIfNeeded();
    await expect(settled).toBeInViewport({ ratio: 1 });
    await expectNoSidewaysScroll(page, "the edit form, a bill settled", 390);
    await shoot(page, "edit-before-start");
  });

  test("Add, paid from a pot: nothing to take back before the start @2026-12-15", async ({
    page,
  }) => {
    await openStep(page);
    await begin(page, "881,00 €");
    await page.goto(`/add#pot=${exampleIds.pots.epargneGenerale}`);
    await page.getByLabel("Montant").first().fill("42");
    const repay = page.getByText(/à reprendre de la poche/);
    await expect(repay).toBeVisible();
    const date = page.getByLabel("Date", { exact: true });
    await date.selectOption({ label: "Hier" });
    await expect(repay).toHaveCount(0);
    await date.selectOption({ label: "Aujourd’hui" });
    await expect(repay).toBeVisible();
  });

  test("the 5th, the month's first day: the last step, due today unticked @2026-12-05", async ({
    page,
  }) => {
    await openStep(page);
    await expect(
      page.getByRole("heading", { level: 1, name: /^Étape 4 sur 4, / }),
    ).toBeVisible();
    await expect(line(page, "Salaire")).not.toBeChecked();
    await expect(line(page, "Loyer")).not.toBeChecked();
    await expect(
      page.getByText("Coche-le s’il n’est pas encore passé."),
    ).toHaveCount(2);
    await expect(pinned(page)).toContainText("784,00 €");
    await shoot(page, "setup-step-6-first-day");
    // Both still to come: 784 + 2 400 − 780.
    await line(page, "Salaire").check();
    await line(page, "Loyer").check();
    await begin(page, "2 404,00 €");
  });

  test("31 December: janvier's salary already in leaves the opening @2026-12-31", async ({
    page,
  }) => {
    // Each figure less the 48 € Courses plans for the last days.
    await openStep(page);
    // Only what the lines still plan: its row says it, with no sentence.
    await expect(stillPlanned(page)).toBeVisible();
    await expect(
      page.getByText(/^Rien d’autre n’est prévu|^Décoche ce qui est/),
    ).toHaveCount(0);
    await expect(
      page.getByRole("heading", { name: "Déjà reçu pour janvier ?" }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Modifier le solde de Compte courant" })
      .click();
    // 1 150 € and the 2 400 € received this morning.
    await page.getByLabel("Compte courant", { exact: true }).fill("3550");
    await expect(pinned(page)).toContainText("3 552,00 €");
    await line(page, "Salaire").check();
    await expectAccessible(page, "setup step 6, the last days");
    await shoot(page, "setup-step-6-last-days");
    await begin(page, "1 152,00 €");
  });

  test("4 January, the month's last day: nothing left to come @2027-01-04", async ({
    page,
  }) => {
    await openStep(page);
    await expect(
      page.getByRole("button", { name: /^Modifier le montant/ }),
    ).toHaveCount(0);
    await shoot(page, "setup-step-6-last-day");
    // 1 200 less the 10 € Courses plans today.
    await begin(page, "1 190,00 €");
  });

  test("begun on 31 December with the salary in, read on 4 January @2027-01-04", async ({
    page,
  }) => {
    // Another device, four days earlier.
    await runOnRelay(
      pocketOf(page),
      {
        type: "month.begin",
        body: {
          balances: [
            { accountId: A.compteCourant as Id, balance: 355000 },
            { accountId: A.especes as Id, balance: 5000 },
          ],
          kept: [],
          amounts: [],
          early: [{ lineId: L.salaire as Id, amount: 240000 }],
        },
      },
      "2026-12-31" as IsoDate,
    );
    await page.goto("/");
    await expect(homeForecast(page)).toContainText("1 152,00 €");
  });
});

test.describe("setup taken up again while the sync is slow", () => {
  // Loyer is due today, the 5th, and logs itself.
  const world = firstMonthWorld({ current: 115000, cash: 5000 });
  test.use({
    seed: {
      ...world,
      lines: world.lines.map((l) =>
        l.id === L.loyer ? { ...l, automatic: true } : l,
      ),
    },
  });

  test("an automatic line due today waits for the last step, then is logged once @2026-12-05", async ({
    page,
  }) => {
    await openStep(page);
    await expect(line(page, "Loyer")).not.toBeChecked();
    // Home asks for what is due to be logged; that waits for the sync, which
    // ends only once setup is open again.
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    for (const url of ["**/api/sync/changes*", "**/api/devices/key"])
      await page.route(url, async (route) => {
        await held;
        await route.continue();
      });
    await page.goto("/");
    await page
      .getByRole("link", { name: "Reprendre les premiers pas" })
      .click();
    await expect(page).toHaveURL("/setup/already");
    await expect(line(page, "Loyer")).toBeVisible();
    const synced = page.waitForResponse("**/api/sync/changes*");
    release();
    await (await synced).finished();
    // Long enough for the entry to be written, if one were.
    await page.waitForTimeout(1000);
    await expect(line(page, "Loyer")).not.toBeChecked();
    await expect(main(page)).toContainText("1 200,00 €");

    // Ticked, it is still to come: logged once setup ends, never "before Pocket".
    await line(page, "Loyer").check();
    // 1 200 − 780 − 16 − 100 − 300 of Courses = 4 €.
    await begin(page, "4,00 €");
    await expect
      .poll(async () =>
        (await relayState(pocketOf(page)))
          .all("transaction")
          .map((t) => [t.lineId, t.date, t.source]),
      )
      .toEqual([[L.loyer, "2026-12-05", "automatic"]]);
    await waitForPush(page);
    const state = await relayState(pocketOf(page));
    expect(state.all("firstMonth")[0]?.held).toEqual([]);
    await expect(homeForecast(page)).toContainText("4,00 €");
  });
});

test.describe("the restart of a first month under way", () => {
  // Set up before the start existed: Salaire and Loyer are waiting to be
  // confirmed, 42 € of Courses typed on the 10th. 2 400 − 896 − 42 − 258 still
  // planned for Courses = 1 204 €.
  test.use({
    seed: firstMonthWorld({
      setupDoneAt: SET_UP,
      current: 124200,
      transactions: [
        worldTransaction({
          id: "0193a5b2-7c00-7000-8000-0000000f0001",
          amount: 4200,
          lineId: L.courses,
          date: "2026-12-10",
          createdAt: "2026-12-10T12:00:00.000Z",
          updatedAt: "2026-12-10T12:00:00.000Z",
        }),
      ],
    }),
  });
  /** Home's slip, the first in order: it is the front one. */
  const offer = (page: Page) =>
    frontSlip(page).filter({ hasText: "Repartir d’aujourd’hui ?" });
  const accept = (page: Page) =>
    offer(page)
      .getByRole("button", { name: /^Repartir, / })
      .click();

  test("Repartir, then Annuler gives the old figure back @2026-12-15", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(offer(page)).toBeVisible();
    await expect(homeForecast(page)).toContainText("1 204,00 €");
    await expectAccessible(page, "Home, the restart's offer");
    await expectNoSidewaysScroll(page, "Home, the restart's offer", 195);
    await shoot(page, "restart-offer");
    await accept(page);
    await expect(page).toHaveURL("/setup/already");
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).toHaveText("Ce qui reste à venir ce mois-ci");
    await expect(
      page.getByRole("button", { name: "Terminer plus tard" }),
    ).toHaveCount(0);
    await expect(main(page)).toContainText("1 200,00 €");
    await expect(pinned(page)).toContainText("881,00 €");
    await expectAccessible(page, "the restart's step");
    await shoot(page, "restart-step");
    // Exact: Home, kept under the step, has the slip _Repartir d’aujourd’hui ?_.
    await page
      .getByRole("button", { name: "Repartir d’aujourd’hui", exact: true })
      .click();
    await expect(page).toHaveURL("/");
    await expect(homeForecast(page)).toContainText("881,00 €");
    await expect(page.getByText("Ton mois part d’aujourd’hui")).toBeVisible();
    await expect(offer(page)).toHaveCount(0);
    await shoot(page, "restart-done");
    // The 42 € of the 10th are in the opening: in no group's spending.
    await page.getByRole("link", { name: "Activité" }).first().click();
    const list = page.getByRole("region", { name: "Liste" });
    await expect(list.getByRole("status")).toHaveText(
      "Dépensé au fil du mois, 0,00 €",
    );
    await expect(
      list.getByRole("option", { name: /Courses, 42 euros, .*avant Pocket/ }),
    ).toBeVisible();
    await shoot(page, "restart-activity");
    await page.goBack();
    await page.getByRole("button", { name: "Annuler" }).click();
    await expect(homeForecast(page)).toContainText("1 204,00 €");
    await expect(offer(page)).toBeVisible();
    await waitForPush(page);
    const state = await relayState(pocketOf(page));
    expect(state.all("transaction")).toHaveLength(1);
  });

  test("Plus tard closes it on this device; Réglages keeps the row @2026-12-15", async ({
    page,
  }) => {
    await page.goto("/");
    await offer(page).getByRole("button").first().click();
    await page
      .getByRole("dialog", { name: "Repartir d’aujourd’hui ?" })
      .getByRole("button", { name: "Plus tard" })
      .click();
    await expect(offer(page)).toHaveCount(0);
    await page.reload();
    await expect(homeForecast(page)).toContainText("1 204,00 €");
    await expect(offer(page)).toHaveCount(0);
    await page.goto("/settings");
    await expect(page.getByText("Possible jusqu’au 4 janvier")).toBeVisible();
    await expectAccessible(page, "Réglages, the restart's row");
    await expectNoSidewaysScroll(page, "Réglages, the restart's row", 390);
    await shoot(page, "settings");
    await page.getByRole("link", { name: "Repartir", exact: true }).click();
    await expect(page).toHaveURL("/setup/already");
    await page.getByRole("link", { name: "Retour" }).click();
    await expect(page).toHaveURL("/");
  });

  /** 20 € on Courses from Home, in the app: the step left stays mounted, hidden. */
  async function addCourses(page: Page) {
    await page.getByRole("link", { name: "Ajouter une dépense" }).click();
    await expect(page).toHaveURL(/\/add/);
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: /^Montant/ }).fill("20");
    // A line's row saves.
    await dialog
      .getByRole("option", { name: /^Courses, .*enregistrer$/ })
      .click();
    await expect(page).toHaveURL("/");
  }
  const leaveStep = async (page: Page) => {
    await page.getByRole("link", { name: "Retour" }).click();
    await expect(page).toHaveURL("/");
  };
  const restart = async (page: Page, figure: string) => {
    await expect(pinned(page)).toContainText(figure);
    // Exact: Home, kept under the step, has the slip _Repartir d’aujourd’hui ?_.
    await page
      .getByRole("button", { name: "Repartir d’aujourd’hui", exact: true })
      .click();
    await expect(page).toHaveURL("/");
    await expect(homeForecast(page)).toContainText(figure);
  };

  test("an expense added after leaving the step is taken once @2026-12-15", async ({
    page,
  }) => {
    await page.goto("/");
    await accept(page);
    await expect(pinned(page)).toContainText("881,00 €");
    await leaveStep(page);
    await addCourses(page);
    await accept(page);
    await expect(main(page)).toContainText("1 180,00 €");
    await restart(page, "861,00 €");
  });

  test("a balance typed before leaving holds until the account moves @2026-12-15", async ({
    page,
  }) => {
    await page.goto("/");
    await accept(page);
    await page
      .getByRole("button", { name: "Modifier le solde de Compte courant" })
      .click();
    const field = page.getByLabel("Compte courant", { exact: true });
    await field.fill("1300");
    await expect(pinned(page)).toContainText("981,00 €");
    await leaveStep(page);
    await accept(page);
    await expect(pinned(page)).toContainText("981,00 €");
    await leaveStep(page);
    await addCourses(page);
    await accept(page);
    await expect(main(page)).toContainText("1 180,00 €");
    await expect(field).toHaveValue(/^1\s?180(,00)?$/);
    await restart(page, "861,00 €");
  });

  test("an expense synced while the step is open is taken once @2026-12-15", async ({
    page,
  }) => {
    await openStep(page);
    await expect(pinned(page)).toContainText("881,00 €");
    await runOnRelay(
      pocketOf(page),
      {
        type: "transaction.upsert",
        id: "0193a5b2-7c00-7000-8000-0000000f0002" as Id,
        body: {
          type: "expense",
          amount: 2000,
          lineId: L.courses as Id,
          accountId: A.compteCourant as Id,
          date: "2026-12-15" as IsoDate,
        },
      } as never,
      "2026-12-15" as IsoDate,
    );
    await page.evaluate(() => {
      window.dispatchEvent(new Event("online"));
    });
    await expect(main(page)).toContainText("1 180,00 €", { timeout: 90_000 });
    await restart(page, "861,00 €");
  });

  test("a restart from elsewhere closes the open step, on the new figure @2026-12-15", async ({
    page,
  }) => {
    await openStep(page);
    await runOnRelay(
      pocketOf(page),
      {
        type: "month.begin",
        body: {
          balances: [{ accountId: A.compteCourant as Id, balance: 90000 }],
          kept: [L.telephone as Id, L.epargneGenerale as Id],
          amounts: [],
          early: [],
        },
      },
      "2026-12-15" as IsoDate,
    );
    // Its next pull.
    await page.evaluate(() => {
      window.dispatchEvent(new Event("online"));
    });
    await expect(page).toHaveURL("/", { timeout: 90_000 });
    await expect(homeForecast(page)).toContainText("581,00 €");
    await expect(offer(page)).toHaveCount(0);
    await expect(snackbar(page)).toHaveCount(0);
    await page.goto("/settings");
    await expect(page.getByText("Compte par défaut").first()).toBeVisible();
    await expect(page.getByText("Possible jusqu’au 4 janvier")).toHaveCount(0);
  });
});
