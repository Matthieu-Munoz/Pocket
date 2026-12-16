// À venir on the example world (Phase 5, Task WA4), the clock pinned to
// Thursday 10 December 2026, on its own copy of the seed (the seeded
// project, e2e/world.ts): Les mois à venir (the table at
// 1280, the list at 375) and the year grid, to the cent of the plan's seed
// figures (ahead.md § The example), with axe and the screenshots.
import type { Locator, Page } from "@playwright/test";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import {
  expect,
  expectAccessible,
  shotsDir,
  skipShots,
  test,
} from "./store-world";

test.describe.configure({ mode: "serial" });

async function settle(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

/** The screen as it stands at 375, 600 and 1280, light and dark. */
async function shoot(page: Page, name: string) {
  const dir = shotsDir("p5-web-ahead");
  if (!dir) return skipShots(page, { width: 1280, height: 900 });
  for (const width of [375, 600, 1280]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await settle(page);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${scheme}.png`,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1280, height: 900 });
}

const main = (page: Page) => page.locator("main");

/** The coming months' table (medium and up). */
const table = (page: Page) =>
  main(page).getByRole("table", { name: "Les mois à venir" });

/** A table row's cells, by its row header. */
function cells(page: Page, row: string): Locator {
  return table(page)
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name: row, exact: true }) })
    .getByRole("cell");
}

/** Each cell's accessible name: the exact amount (the visible figure is rounded). */
async function exact(row: Locator): Promise<string[]> {
  const names: string[] = [];
  for (const cell of await row.all()) {
    names.push(
      (
        await cell.evaluate((el) =>
          [...el.querySelectorAll(".sr-only")]
            .map((s) => s.textContent)
            .join(""),
        )
      ).replace(/ | /g, " "),
    );
  }
  return names;
}

// ahead.md § The example: Courses at 35 € a week with no day.
const MARGINS = [
  "582,35 €",
  "597,35 €",
  "552,36 €",
  "587,35 €",
  "582,35 €",
  "587,35 €",
  "782,35 €",
  "782,35 €",
  "787,35 €",
  "782,35 €",
  "787,35 €",
  "782,35 €",
];

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
});

test("Les mois à venir: the table to the cent, pots and loans", async ({
  page,
}) => {
  await page.goto("/ahead");
  await expect(
    page.getByRole("heading", { level: 1, name: "À venir" }),
  ).toBeVisible();
  await expect(
    main(page).getByRole("heading", { level: 2, name: "Les mois à venir" }),
  ).toBeVisible();
  await expect(main(page)).toContainText("Calculés à partir du plan.");

  // Janvier to décembre 2027, each header opening Plan for that month.
  const headers = table(page).getByRole("columnheader");
  await expect(headers).toHaveCount(12);
  await expect(headers.first().getByRole("link")).toHaveAttribute(
    "href",
    "/plan?month=2027-01",
  );

  // The margin per month is the figure: the first row (H1).
  await expect(table(page).getByRole("rowheader").first()).toHaveText(
    "Marge prévue",
  );
  await expect.poll(() => exact(cells(page, "Marge prévue"))).toEqual(MARGINS);
  await expect
    .poll(() => exact(cells(page, "Revenus")))
    .toEqual(Array(12).fill("2 580 €"));

  // Voyage 1 820 € (janvier) +200 € a month to 2 820 € in juin, then flat.
  await expect
    .poll(() => exact(cells(page, "Voyage")))
    .toEqual([
      "1 820 €",
      "2 020 €",
      "2 220 €",
      "2 420 €",
      "2 620 €",
      "2 820 €",
      ...Array(6).fill("2 820 €"),
    ]);
  const generale = await exact(cells(page, "Épargne générale"));
  expect(generale.slice(0, 2)).toEqual(["4 180 €", "4 280 €"]);
  // The provision pays Assurance auto in juillet: 0,04 € left, then 29,21 €.
  const provision = await exact(cells(page, "Provision assurance auto"));
  expect(provision[0]).toBe("175,02 €");
  expect(provision.slice(5, 8)).toEqual(["320,87 €", "0,04 €", "29,21 €"]);
  const auto = await exact(cells(page, "Prêt auto"));
  expect(auto.slice(0, 2)).toEqual(["3 024 €", "2 808 €"]);
  // Prêt étudiant: −95 € a month, 0 in décembre 2027.
  const etudiant = await exact(cells(page, "Prêt étudiant"));
  expect(etudiant.slice(0, 2)).toEqual(["1 045 €", "950 €"]);
  expect(etudiant[11]).toBe("0 €");

  // Notable months carry their notes on the header link.
  await expect(
    headers.nth(6).getByRole("link", {
      name: "Juillet 2027. Assurance auto payée par la provision",
    }),
  ).toBeVisible();
  await expect(
    headers.nth(11).getByRole("link", {
      name: "Décembre 2027. Prêt étudiant terminé",
    }),
  ).toBeVisible();

  await expectAccessible(page, "Les mois à venir");
  await shoot(page, "coming");
});

test("compact: the list's rows, one link each, to Home's future month", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/ahead");
  const rows = main(page).getByRole("listitem");
  await expect(rows).toHaveCount(12);
  await expect(
    main(page).getByRole("link", {
      name: "Janvier 2027, marge prévue 582 euros 35, revenus 2580 euros prévus, dépenses prévues 1997 euros 65.",
    }),
  ).toBeVisible();
  const juillet = main(page).getByRole("link", {
    name: "Juillet 2027, marge prévue 782 euros 35, revenus 2580 euros prévus, dépenses prévues 1797 euros 65, assurance auto payée par la provision.",
  });
  await expect(juillet).toContainText("Assurance auto payée par la provision");
  await expect(
    main(page).getByRole("link", {
      name: /^Décembre 2027, .*prêt étudiant terminé\.$/,
    }),
  ).toContainText("Prêt étudiant terminé");
  await expectAccessible(page, "Les mois à venir, compact");

  // The future month offers the current month. Browser Back finds this list.
  await main(page)
    .getByRole("link", { name: /^Janvier 2027,/ })
    .click();
  await expect(page).toHaveURL(/\/\?month=2027-01$/);
  await expect(
    main(page).getByRole("heading", { name: "Reste prévu" }),
  ).toBeVisible();
  await expect(
    main(page).getByRole("link", { name: "Revenir à décembre" }),
  ).toHaveAttribute("href", "/");
  await expectAccessible(page, "Home, a future month");
  await shoot(page, "home-future");
  await page.goBack();
  await expect(page).toHaveURL(/\/ahead$/);
});

test("Les mois à venir from a pot and a legacy loan address", async ({
  page,
}) => {
  await page.goto(`/accounts/pots/${exampleIds.pots.voyage}`);
  await main(page)
    .getByRole("region", { name: "Voyage", exact: true })
    .getByRole("button", { name: "Plus d’actions", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Les mois à venir" }).click();
  await expect(page).toHaveURL(`/ahead#pot-${exampleIds.pots.voyage}`);
  await expect(
    page.locator(`[id="pot-${exampleIds.pots.voyage}"]`),
  ).toBeInViewport();

  await page.goto(`/accounts/loans/${exampleIds.accounts.pretEtudiant}`);
  await main(page)
    .getByRole("group", { name: "Prêt étudiant", exact: true })
    .getByRole("button", { name: "Plus d’actions pour Prêt étudiant" })
    .click();
  await page.getByRole("menuitem", { name: "Les mois à venir" }).click();
  await expect(page).toHaveURL(
    `/ahead#loan-${exampleIds.accounts.pretEtudiant}`,
  );
  await expect(
    page.locator(`[id="loan-${exampleIds.accounts.pretEtudiant}"]`),
  ).toBeInViewport();
});

const grid = (page: Page) =>
  main(page).getByRole("grid", { name: "Vue année" });

/** The grid cell of a row (its row header) in a month (its column header's name). */
function gridCell(page: Page, row: string, month: number): Locator {
  return grid(page)
    .getByRole("row")
    .filter({ has: page.getByRole("rowheader", { name: row, exact: true }) })
    .getByRole("gridcell")
    .nth(month);
}

test("Vue année: one timeline, closed months in ink, the keys of a grid", async ({
  page,
}) => {
  await page.goto("/ahead");
  await page.getByRole("radio", { name: "Vue année" }).click();
  await expect(page).toHaveURL(/\/ahead\/year$/);
  await expect(main(page)).toContainText("Montants en €, arrondis à l’euro");

  // Juillet 2026 (the first month) to décembre 2027: 18 months.
  const months = grid(page).getByRole("columnheader", {
    name: /^(Juillet|Août|Septembre|Octobre|Novembre|Décembre|Janvier|Février|Mars|Avril|Mai|Juin)/,
  });
  await expect(months).toHaveCount(18);
  await expect(
    grid(page).getByRole("columnheader", {
      name: "Novembre, clôturé, modifié après clôture : moins 12 euros",
    }),
  ).toBeVisible();
  await expect(
    grid(page).getByRole("columnheader", { name: "Décembre, mois en cours" }),
  ).toBeVisible();

  // Fin du mois: novembre keeps the leftover of its close day (126,40 €).
  const novembre = 4;
  await expect(gridCell(page, "Fin du mois", novembre)).toHaveAccessibleName(
    /^Fin du mois, novembre, reste du mois 126 euros 40, /,
  );
  // Novembre's Hors plan got the 12 € after the close: edit_calendar.
  await expect(gridCell(page, "Hors plan", novembre)).toHaveAccessibleName(
    /, modifié après clôture$/,
  );
  // Janvier 2027 is planned only.
  await expect(gridCell(page, "Fin du mois", 6)).toHaveAccessibleName(
    "Fin du mois, janvier 2027, marge prévue 582 euros 35",
  );

  // Opened with décembre the fourth visible month: juillet and août are
  // scrolled away (two 96px columns at least).
  await expect
    .poll(() => grid(page).evaluate((el) => el.parentElement?.scrollLeft ?? 0))
    .toBeGreaterThanOrEqual(192);
  await expectAccessible(page, "Vue année");
  await shoot(page, "year");

  // Roving tabindex: one cell in the tab order, décembre's first row.
  const focusable = grid(page).locator('[role="gridcell"][tabindex="0"]');
  await expect(focusable).toHaveCount(1);
  await focusable.focus();
  await expect(focusable).toHaveAccessibleName(/, décembre, /);
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(":focus")).toHaveAccessibleName(/, novembre, /);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Home");
  await expect(page.locator(":focus")).toHaveAccessibleName(/, juillet, /);
  await page.keyboard.press("End");
  await expect(page.locator(":focus")).toHaveAccessibleName(
    /, décembre 2027, /,
  );
  await page.keyboard.press("Control+Home");
  await expect(page.locator(":focus")).toHaveAccessibleName(/, juillet, /);
  await expect(
    grid(page).locator('[role="gridcell"][tabindex="0"]'),
  ).toHaveCount(1);

  // Escape hides the focused cell's tooltip (it covers the cell below).
  await page.keyboard.press("Escape");
  await expect(page.locator(":focus [data-tooltip]")).toBeHidden();
  await expectAccessible(page, "Vue année, a cell focused");

  // Enter on a real cell opens Activity on that line and month.
  await gridCell(page, "Hors plan", novembre).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(
    /\/activity\?month=2026-11&period=counted&unplanned=1$/,
  );
});

test("Vue année on compact: the note, and décembre in view beside the lines", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/ahead/year");
  await expect(main(page)).toContainText(
    "La vue année se lit mieux sur un grand écran.",
  );
  const label = grid(page).getByRole("columnheader", { name: "Ligne" });
  const decembre = grid(page).getByRole("columnheader", {
    name: "Décembre, mois en cours",
  });
  // Opened with décembre the first month after the sticky line column.
  await expect
    .poll(async () => {
      const l = await label.boundingBox();
      const d = await decembre.boundingBox();
      return l && d ? Math.round(d.x - (l.x + l.width)) : null;
    })
    .toBe(0);
  await expectAccessible(page, "Vue année, compact");
});

/**
 * Whether `year`'s label shows: the middle of its text is the label itself,
 * not the sticky line column over it nor outside the scroller.
 */
function yearShows(page: Page, year: string) {
  return grid(page)
    .getByRole("columnheader", { name: year, exact: true })
    .evaluate((th) => {
      const text = document
        .createTreeWalker(th, NodeFilter.SHOW_TEXT)
        .nextNode();
      if (!text) return false;
      const range = document.createRange();
      range.selectNodeContents(text);
      const r = range.getBoundingClientRect();
      const hit = document.elementFromPoint(
        r.x + r.width / 2,
        r.y + r.height / 2,
      );
      return hit !== null && th.contains(hit);
    });
}

test("Vue année: the visible months always show their year", async ({
  page,
}) => {
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    await page.goto("/ahead/year");
    await expect(grid(page)).toBeVisible();
    const scroller = grid(page).locator("xpath=..");
    // Each month first beside the line column: juillet, septembre (juillet
    // and août under the column), décembre, then the end of 2027.
    for (const month of [0, 2, 5, 17]) {
      await scroller.evaluate((el, index) => {
        const label = el.querySelector("[data-label-column]");
        const col = el.querySelector(`[data-month-index="${index}"]`);
        if (!(label instanceof HTMLElement) || !(col instanceof HTMLElement))
          throw new Error("no column");
        el.scrollLeft = col.offsetLeft - label.offsetWidth;
      }, month);
      await expect
        .poll(() => yearShows(page, month < 6 ? "2026" : "2027"), {
          message: `${width}: the year over month ${month}`,
        })
        .toBe(true);
    }
  }
});
