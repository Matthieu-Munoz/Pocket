// Rapports on the example world (Phase 5, Task WA4), the clock pinned to
// Thursday 10 December 2026, on its own copy of the seed (the seeded
// project, e2e/world.ts): report 1 to the cent of
// reports.md § The example, report 2 on décembre (real so far, from the
// rows) and on novembre (closed: from its snapshot, wave 5d decision 3),
// with axe and the screenshots.

import type { Locator, Page } from "@playwright/test";
import { motion } from "@pocket/tokens";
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

/** The screen as it stands at 390, 600 and 1280, light and dark. */
async function shoot(page: Page, name: string) {
  const dir = shotsDir("audit-web-months");
  if (!dir) return skipShots(page, { width: 1280, height: 900 });
  for (const width of [390, 600, 1280]) {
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

const main = (page: Page) => page.locator("main");

const report = (page: Page, name: string) =>
  main(page).getByRole("region", { name, exact: true });

const MONTHLY = "Entrées, dépenses et épargne par mois";

/** Report 1's table row of a month. */
function tableRow(page: Page, month: string): Locator {
  return report(page, MONTHLY)
    .getByRole("table")
    .getByRole("row")
    .filter({
      has: page.getByRole("rowheader", { name: new RegExp(`^${month}`) }),
    });
}

/** A month's figures in report 1's table: each cell's amount (its first line). */
async function figures(page: Page, month: string): Promise<string[]> {
  const texts = await tableRow(page, month).getByRole("cell").allInnerTexts();
  return texts.map((t) => t.split("\n")[0]?.replace(/[  ]/g, " ").trim() ?? "");
}

/** Report 2's bars (one link each), in order. */
function bars(page: Page): Locator {
  return report(page, "Dépenses par groupe")
    .getByRole("listitem")
    .getByRole("link");
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
});

test("report 1: juillet to décembre, to the cent of reports.md", async ({
  page,
}) => {
  await page.goto("/reports");
  await expect(
    page.getByRole("heading", { level: 1, name: "Rapports" }),
  ).toBeVisible();
  const monthly = report(page, MONTHLY);
  await expect(
    monthly.getByRole("heading", { level: 2, name: MONTHLY }),
  ).toBeVisible();

  expect(await figures(page, "Juillet")).toEqual([
    "440,00 €",
    "140,00 €",
    "2 580,00 €",
    "2 140,00 €",
  ]);
  expect(await figures(page, "Août")).toEqual([
    "329,17 €",
    "188,00 €",
    "2 580,00 €",
    "2 062,83 €",
  ]);
  expect(await figures(page, "Septembre")).toEqual([
    "424,17 €",
    "95,00 €",
    "2 580,00 €",
    "2 343,83 €",
  ]);
  expect(await figures(page, "Octobre")).toEqual([
    "560,17 €",
    "231,00 €",
    "2 580,00 €",
    "2 019,83 €",
  ]);
  // Novembre: the snapshot's 2 094,43 € plus the 12 € added after close;
  // its leftover stays the close day's, marked changed after close.
  expect(await figures(page, "Novembre")).toEqual([
    "455,57 €",
    "126,40 €",
    "2 580,00 €",
    "2 106,43 €",
  ]);
  await expect(
    tableRow(page, "Novembre")
      .getByText("Modifié après clôture : −12 €", { exact: true })
      .first(),
  ).toBeAttached();
  // Décembre so far: Loyer, Prêt auto and the 294,70 € spent; Voyage and
  // Épargne générale saved.
  expect(await figures(page, "Décembre")).toEqual([
    "300,00 €",
    "",
    "2 580,00 €",
    "1 290,70 €",
  ]);
  await expect(
    monthly.getByRole("rowheader", { name: /^Décembre/ }),
  ).toContainText("en cours");

  // The answer leads (R1): Épargné and Reste du mois first, weight 600.
  await expect(monthly.getByRole("columnheader")).toHaveText([
    "Mois",
    "Épargné",
    "Reste du mois",
    "Entrées",
    "Dépenses",
  ]);
  const weights = await tableRow(page, "Juillet")
    .getByRole("cell")
    .evaluateAll((cells) => cells.map((c) => getComputedStyle(c).fontWeight));
  expect(weights.slice(0, 2)).toEqual(["600", "600"]);
  for (const w of weights.slice(2)) expect(Number(w)).toBeLessThan(600);
  // The chart: Épargné the only accent, Entrées and Dépenses neutral greys,
  // the light Entrées with an outline edge (08-data-viz § Series colors).
  const swatches = await monthly
    .getByRole("listitem")
    .filter({ hasText: /^(Entrées|Dépenses|Épargné)$/ })
    .locator("span[aria-hidden]")
    .evaluateAll((spans) =>
      spans.map((s) => {
        const style = getComputedStyle(s);
        return [style.backgroundColor, style.boxShadow !== "none"];
      }),
    );
  expect(swatches).toHaveLength(3);
  expect(swatches[0]?.[1]).toBe(true);
  expect(swatches[1]?.[1]).toBe(false);
  expect(new Set(swatches.map((s) => s[0])).size).toBe(3);

  // The chart: one link per month, named with its figures, to report 2.
  await expect(
    monthly.getByRole("link", { name: /^Juillet/ }),
  ).toHaveAccessibleName(
    /^Juillet : entrées 2580 euros, dépenses 2140 euros, épargné 440 euros/,
  );

  await expectAccessible(page, "Rapports");

  // Compact: report 1 is one row per month with its four figures, all in
  // the viewport (nothing scrolls sideways), and still accessible.
  await page.setViewportSize({ width: 375, height: 812 });
  const compact = monthly.getByRole("listitem").filter({ hasText: /^Juillet/ });
  await expect(compact).toBeVisible();
  for (const figure of ["440,00 €", "140,00 €", "2 580,00 €", "2 140,00 €"]) {
    await expect(compact.getByText(figure, { exact: true })).toBeInViewport({
      ratio: 1,
    });
  }
  // In the table's order, the answer first.
  await expect(compact.locator("dt")).toHaveText([
    "Épargné",
    "Reste du mois",
    "Entrées",
    "Dépenses",
  ]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await expectAccessible(page, "Rapports, compact");
  // Medium's narrowest: the table, whole, and the page doesn't scroll
  // sideways (report 2's hidden _Mois suivant_ tooltip stays inside).
  await page.setViewportSize({ width: 600, height: 900 });
  const table = monthly.getByRole("table");
  await expect(table).toBeInViewport({ ratio: 1 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await expectAccessible(page, "Rapports, medium");
  await page.setViewportSize({ width: 1280, height: 900 });

  await shoot(page, "reports");

  // 12 mois: still juillet first (no month before Pocket's first).
  await monthly.getByRole("radio", { name: "12 mois" }).click();
  await expect(page).toHaveURL(/range=12/);
  const months = monthly.getByRole("table").getByRole("rowheader");
  await expect(months).toHaveCount(6);
  await expect(months.first()).toHaveText("Juillet");
});

test("report 2 on décembre: groups by real amount, Hors plan last", async ({
  page,
}) => {
  await page.goto("/reports");
  // A month of report 1 sets report 2 to it.
  await report(page, MONTHLY)
    .getByRole("link", { name: /^Décembre/ })
    .click();
  await expect(page).toHaveURL(/month=2026-12/);
  const groups = report(page, "Dépenses par groupe");
  await expect(groups).toContainText("Décembre");

  // Sorted by real amount, Hors plan last; Cadeaux's plan includes the
  // +30 € carried from novembre. The total equals report 1's décembre.
  const spoken = [
    "Logement, 780 euros sur 848 euros prévus.",
    "Prêts, 216 euros sur 311 euros prévus.",
    "Sorties, 80 euros sur 60 euros prévus, 20 euros de plus que prévu.",
    "Courses, 64 euros 30 sur 155 euros prévus.",
    "Transport, 50 euros sur 80 euros prévus.",
    "Cadeaux, 45 euros sur 150 euros prévus.",
    "Animaux, 12 euros 90 sur 40 euros prévus.",
    "Abonnements, 0 euro sur 29 euros 48 prévus.",
    "Santé, 0 euro sur 25 euros prévus.",
    "Hors plan, 42 euros 50.",
  ];
  await expect(bars(page)).toHaveCount(spoken.length);
  for (const [i, name] of spoken.entries()) {
    await expect(bars(page).nth(i)).toHaveAccessibleName(name);
  }
  // Over plan: the stripes are written out too.
  await expect(bars(page).nth(2)).toContainText("20,00 € de plus que prévu");
  await expect(groups).toContainText(
    "1 290,70 € sur 1 698,48 € prévus, hors plan compris",
  );

  await expectAccessible(page, "Rapports, décembre");
  await shoot(page, "reports-december");

  // A bar opens Activity on the month: Hors plan, filtered to hors plan.
  await bars(page).last().click();
  await expect(page).toHaveURL(/\/activity\?/);
  expect(new URL(page.url()).searchParams.get("month")).toBe("2026-12");
  expect(new URL(page.url()).searchParams.get("unplanned")).toBe("1");
});

test("report 2 on novembre, closed: its snapshot, the late 12 € in Hors plan", async ({
  page,
}) => {
  await page.goto("/reports?month=2026-11");
  const groups = report(page, "Dépenses par groupe");
  await expect(groups).toContainText("Novembre");

  // Each group's real and plan from the snapshot's lines; Hors plan is the
  // snapshot's 512,05 € plus the 12 € added after close, as report 1.
  const spoken = [
    "Logement, 851 euros 20 sur 848 euros prévus, 3 euros 20 de plus que prévu.",
    "Prêts, 311 euros sur 311 euros prévus.",
    "Courses, 141 euros 30 sur 150 euros prévus.",
    "Cadeaux, 90 euros sur 120 euros prévus.",
    "Transport, 72 euros sur 80 euros prévus.",
    "Sorties, 48 euros 50 sur 60 euros prévus.",
    "Animaux, 38 euros 90 sur 40 euros prévus.",
    "Abonnements, 29 euros 48 sur 29 euros 48 prévus.",
    "Santé, 0 euro sur 25 euros prévus.",
  ];
  await expect(bars(page)).toHaveCount(spoken.length + 1);
  for (const [i, name] of spoken.entries()) {
    await expect(bars(page).nth(i)).toHaveAccessibleName(name);
  }
  const unplanned = bars(page).last();
  await expect(unplanned).toHaveAccessibleName(/^Hors plan, 524 euros/);
  await expect(unplanned).toContainText("524,05 €");
  // Changed after close: the late change lands in Hors plan.
  await expect(unplanned).toContainText("edit_calendar");
  // The total equals report 1's novembre.
  await expect(groups).toContainText(
    "2 106,43 € sur 1 663,48 € prévus, hors plan compris",
  );

  for (const width of [375, 600, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
      `no sideways scroll at ${width}`,
    ).toBe(true);
    // Every bar has the same track, an over-plan row's longer text included
    // (Logement's track collapsed at 600).
    const tracks = await bars(page)
      .locator("span.h-3")
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width));
    expect(new Set(tracks).size, `one track width at ${width}`).toBe(1);
    expect(tracks[0], `a visible track at ${width}`).toBeGreaterThan(80);
    await expectAccessible(page, `Rapports, novembre, ${width}`);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await shoot(page, "reports-november");
});

for (const reduced of [false, true])
  test(`report bars respect the entry stagger, reduced motion ${reduced}`, async ({
    page,
  }) => {
    await page.emulateMedia({
      reducedMotion: reduced ? "reduce" : "no-preference",
      colorScheme: reduced ? "dark" : "light",
    });
    await page.addInitScript(() => {
      const original = Element.prototype.animate;
      const events: number[] = [];
      Object.assign(window, { barEvents: events });
      Element.prototype.animate = function (...args) {
        const animation = original.apply(this, args);
        if (this.hasAttribute("data-bar"))
          events.push(Number(animation.effect?.getComputedTiming().endTime));
        return animation;
      };
    });
    await page.goto("/reports");
    await expect(
      report(page, MONTHLY).getByRole("heading", { level: 2, name: MONTHLY }),
    ).toBeVisible();
    await expect(page.locator("[data-bar]").first()).toBeAttached();
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document
              .getAnimations()
              .filter((a) =>
                (a.effect as KeyframeEffect)?.target?.hasAttribute("data-bar"),
              ).length,
        ),
      )
      .toBe(0);
    const events = await page.evaluate(
      () => (window as unknown as { barEvents: number[] }).barEvents,
    );

    if (reduced) expect(events).toHaveLength(0);
    else {
      expect(events.length).toBeGreaterThan(0);
      expect(Math.max(...events)).toBe(
        motion.webStandard.spatialDefault.duration +
          (motion.stagger.cap - 1) * motion.stagger.list,
      );
    }
  });
