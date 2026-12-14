// Le point de la semaine on the web (weekly-check-in.md; Phase 6, Task WC3,
// the gate's web check-in), on the example world with the date pinned to
// Sunday 13 December 2026 (POCKET_TODAY, the `seeded-sunday` project):
// the example's figures, a hors plan expense given a line from a chip and
// undone, _C’est le même solde_, _Terminer_ and Home's banner gone, axe on
// each state, no sideways scroll at 375 and 188 px (375 at 200 %), and the
// screenshots at 375 and 1280, light and dark, and at 200 %.
//
// The time of day: no E2E spec pins it (POCKET_TODAY pins the date only;
// the server reads its clock for the time, `clockOn` in
// services/checkin.ts), so the example's 19:05 can't be pinned on the
// server. Instead the spec moves the weekly reminder to Sunday 00:00
// (`PATCH /api/settings`): the banner's window then opens at the start of
// the pinned Sunday, so it is due at whatever time the suite runs, as at
// 19:05 after a 19:00 reminder. The 19:04 / 19:05 boundaries are the unit
// tests' (engine checkInBanner, services/checkin). _Fait … à …_ reads the
// server's real clock, so it is matched by its shape.
//
// What the example adds to the seed (weekly-check-in.md § The example):
// Électricité validated at 71,20 €, Courses 12,50 € on Friday 11 (meal
// vouchers), a _Boulangerie_ 4,20 € on Saturday 12 in Espèces; Téléphone
// 15,99 € on the 12th logs itself (automatic).
import { randomUUID } from "node:crypto";
import type { Browser, Locator, Page } from "@playwright/test";
import { createDb, sql } from "@pocket/db";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import {
  expect,
  expectAccessible,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";
import { signedInState } from "./session";

test.describe.configure({ mode: "serial" });

const SHOTS = "p6-web-checkin";
const L = X.lines;
const A = X.accounts;
const T = X.transactions;

test.beforeAll(async ({ request }) => {
  const settings = await request.patch("/api/settings", {
    data: { reminders: { weeklyDay: 7, weeklyTime: "00:00" } },
  });
  expect(settings.ok(), await settings.text()).toBe(true);
  const validate = await request.post("/api/due/validate", {
    data: {
      lineId: L.electricite,
      month: "2026-12",
      amount: 7120,
      accountId: A.compteCourant,
      date: "2026-12-10",
    },
  });
  expect(validate.ok(), await validate.text()).toBe(true);
  const rows = [
    {
      type: "expense",
      amount: 1250,
      date: "2026-12-11",
      accountId: A.carteTitresRestaurant,
      lineId: L.courses,
    },
    {
      type: "expense",
      amount: 420,
      date: "2026-12-12",
      accountId: A.especes,
      name: "Boulangerie",
    },
  ];
  for (const data of rows) {
    const put = await request.put(`/api/transactions/${randomUUID()}`, {
      data,
    });
    expect(put.status(), await put.text()).toBe(201);
  }
});

async function lineIdOf(id: string): Promise<string | null> {
  const db = createDb(String(process.env.DATABASE_URL));
  try {
    const [row] = [
      ...(await db.execute<{ line_id: string | null }>(
        sql`select line_id from transactions where id = ${id}`,
      )),
    ];
    return row?.line_id ?? null;
  } finally {
    await db.$client.end();
  }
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
async function shootZoomed(browser: Browser, baseURL: string, name: string) {
  const dir = shotsDir(SHOTS);
  if (!dir) return;
  const zoomed = await browser.newContext({
    baseURL,
    storageState: await signedInState(baseURL),
    viewport: { width: 640, height: 900 },
    deviceScaleFactor: 2,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
  });
  const page = await zoomed.newPage();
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

const homeBanner = (page: Page) =>
  page.getByRole("region", { name: "Le point de la semaine" });

test("Home's banner opens the example week, to the cent", async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto("/");
  await expect(homeBanner(page)).toContainText("189 € dépensés cette semaine.");
  await expectAccessible(page, "Home, the check-in banner");
  await shoot(page, "home-banner");
  await homeBanner(page).getByRole("link", { name: "Faire le point" }).click();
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
  await expect(week).toContainText("765,75 €");
  await expect(week).toContainText("33,29 € par jour jusqu’au 4 janvier");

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
  await shootZoomed(browser, String(baseURL), "check-in");
});

test("a chip gives Pharmacie a line from the keyboard, Annuler takes it back; a click files it for good", async ({
  page,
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
  await expect.poll(() => lineIdOf(T.pharmacie)).toBeNull();

  // Filed for good: the row collapses after its 2 s, Courses takes it in.
  await chips.getByRole("button", { name: "Courses" }).click();
  await expect(row).toContainText("Rangée dans Courses");
  await expect(row).toHaveCount(0, { timeout: 6_000 });
  await expect.poll(() => lineIdOf(T.pharmacie)).toBe(L.courses);
  const week = section(page, "Cette semaine");
  await expect(week).toContainText("41,90 €");
  await expect(week).toContainText("6,90 € de plus cette semaine");
  await expect(week).toContainText("189,00 €");
  await expectAccessible(page, "Check-in, Courses over its week");
  await shoot(page, "check-in-over");

  // Back to the example for what follows.
  const put = await page.request.put(`/api/transactions/${T.pharmacie}`, {
    data: {
      type: "expense",
      amount: 740,
      date: "2026-12-09",
      accountId: A.compteCourant,
      description: "Pharmacie",
    },
  });
  expect(put.ok(), await put.text()).toBe(true);
});

test("Annuler before the assignment lands: the cancel wins, the row stays", async ({
  page,
}) => {
  await page.goto("/check-in");
  // The assignment's PUT held back 800 ms; the cancel's goes straight on.
  let held = false;
  await page.route(`**/api/transactions/${T.pharmacie}`, async (route) => {
    const body = route.request().postDataJSON() as { lineId?: string | null };
    if (route.request().method() === "PUT" && body.lineId && !held) {
      held = true;
      await new Promise((r) => setTimeout(r, 800));
    }
    await route.continue();
  });
  const row = unplannedRow(page, "Pharmacie");
  const chips = row.getByRole("toolbar", { name: "Ranger dans" });
  await chips.getByRole("button", { name: "Courses" }).click();
  await row.getByRole("button", { name: "Annuler" }).click();
  await expect(chips).toBeVisible();
  await expect.poll(() => held).toBe(true);
  // Past the assignment's landing and a full window: still listed, unfiled,
  // the focus left where it was.
  await page.waitForTimeout(3_000);
  await expect(chips).toBeVisible();
  expect(await lineIdOf(T.pharmacie)).toBeNull();
  await page.unroute(`**/api/transactions/${T.pharmacie}`);
});

test("from the keyboard, focus follows the rows and every assignment is announced", async ({
  page,
}) => {
  await page.goto("/check-in");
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
  await expect.poll(() => lineIdOf(T.pharmacie)).toBeNull();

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
    const put = await page.request.put(`/api/transactions/${id}`, { data });
    expect(put.ok(), await put.text()).toBe(true);
  }
});

test("C’est le même solde records the check", async ({ page }) => {
  await page.goto("/check-in");
  const balance = section(page, "Solde du compte courant");
  await balance.getByLabel("Solde affiché par ta banque").fill("1382,76");
  await expect(balance).toContainText("Ajustement de −12,40 €");
  await expect(balance.getByRole("button", { name: "Corriger" })).toBeVisible();
  await expectAccessible(page, "Check-in, a bank balance typed");
  await balance.getByLabel("Solde affiché par ta banque").fill("");
  await balance.getByRole("button", { name: "C’est le même solde" }).click();
  await expect(balance).toContainText("Solde vérifié");
  const accounts = (await (await page.request.get("/api/accounts")).json()) as {
    accounts: { id: string; checkedOn: string | null; balance: number }[];
  };
  const courant = accounts.accounts.find((a) => a.id === A.compteCourant);
  expect(courant?.checkedOn).toBe("2026-12-13");
  expect(courant?.balance).toBe(139516);
});

test("Terminer marks the week done: back to Home, the banner gone; Fermer once done; Activity opens it", async ({
  page,
}) => {
  await page.goto("/");
  await expect(homeBanner(page)).toBeVisible();
  await homeBanner(page).getByRole("link", { name: "Faire le point" }).click();
  await expect(page).toHaveURL(/\/check-in$/);
  await page.getByRole("button", { name: "Terminer" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", { name: "Reste à dépenser", exact: true }),
  ).toBeVisible();
  await expect(homeBanner(page)).toHaveCount(0);

  await page.goto("/activity");
  await page.getByRole("link", { name: "Faire le point" }).click();
  await expect(page).toHaveURL(/\/check-in$/);
  await expect(page.getByText(/^Fait \S+ à \d\d:\d\d$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Terminer" })).toHaveCount(0);
  await expectAccessible(page, "Check-in, done");
  await shoot(page, "check-in-done");
  await page.getByRole("button", { name: "Fermer" }).last().click();
  await expect(page).toHaveURL(/\/activity$/);
});
