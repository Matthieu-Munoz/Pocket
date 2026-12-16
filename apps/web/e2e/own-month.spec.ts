// An account on a month of its own (owner round 3, design §4; Task U2), the
// clock on Sunday 3 January 2027: the budget starts on the 5th, so Home is
// still décembre; the voucher card starts on the 2nd, so Courses and
// Titres-restaurant are in janvier, and the screens say so. Home's rows, the
// line's operations, Add's chip and snackbar, the operation's note, the
// month that can't be closed yet. Screenshots with E2E_SHOTS set: compact
// and expanded, light and dark, at 100 % and 200 % text.
import type { Page } from "@playwright/test";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import {
  ownMonthExpense,
  ownMonthWorld,
} from "@pocket/shared/fixtures/own-month";
import {
  availableCents,
  expect,
  expectAccessible,
  expectNoSidewaysScroll,
  homeForecast,
  shotsDir,
  skipShots,
  test,
} from "./fixtures";

test.use({ world: "seeded", today: "2027-01-03", seed: ownMonthWorld(2) });

const main = (page: Page) => page.getByRole("main");
const section = (page: Page, name: string) =>
  main(page).getByRole("region", { name, exact: true });

/** A phone and a laptop, and each at 200 % zoom: half the CSS px. */
const SIZES = [
  ["compact-100", 390, 844],
  ["compact-200", 195, 422],
  ["expanded-100", 1280, 900],
  ["expanded-200", 640, 450],
] as const;

async function shoot(page: Page, name: string) {
  const dir = shotsDir("p7-web-last");
  if (!dir) return skipShots(page, { width: 1280, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const [label, width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    for (const colorScheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme });
      await page.waitForTimeout(250);
      await page.screenshot({
        path: `${dir}/web-${name}-${label}-${colorScheme}.png`,
        fullPage: true,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
}

test("3 January: Courses and Titres-restaurant are janvier's, Home is décembre's", async ({
  page,
}) => {
  await page.goto("/");
  const lines = section(page, "Dépenses au fil du mois");
  const courses = lines.getByRole("link", { name: /^Courses, janvier, / });
  await expect(courses).toBeVisible();
  await expect(courses).toHaveAccessibleName(
    /cette semaine rien dépensé sur 35 euros prévus\. Ce mois-ci rien dépensé sur 140 euros prévus\.$/,
  );
  await expect(lines.getByRole("link", { name: /^Sorties, / })).toHaveAttribute(
    "href",
    /month=2026-12&period=counted/,
  );
  // Décembre waits for the 5th: nothing to close yet.
  await expect(page.getByText("Décembre est terminé")).toHaveCount(0);
  const due = section(page, "À venir ce mois-ci");
  await expect(
    due.getByRole("link", { name: /^Titres-restaurant, janvier, / }),
  ).toBeVisible();
  await expect(
    due.getByRole("button", { name: "Valider Titres-restaurant" }),
  ).toBeVisible();
  await expect(due.getByText(/ · janvier$/).first()).toBeVisible();
  await expectAccessible(page, "Home, a line in janvier");
  await expectNoSidewaysScroll(page, "Home", 390);
  await expectNoSidewaysScroll(page, "Home at 200 %", 195);
  await shoot(page, "home");

  // Its row opens janvier, the rows that count for it.
  await page.setViewportSize({ width: 1280, height: 900 });
  await courses.click();
  await expect(page).toHaveURL(
    `/activity?month=2027-01&period=counted&line=${X.lines.courses}`,
  );
  await expect(
    main(page).getByRole("heading", { name: "Courses", exact: true }),
  ).toBeAttached();
  await expect(
    main(page)
      .getByText("Cette semaine · janvier", { exact: true })
      .filter({ visible: true }),
  ).toHaveCount(1);
  await shoot(page, "line");
});

test("an expense on Courses: Compte pour janvier, then janvier's figures everywhere", async ({
  page,
}) => {
  await page.goto("/");
  await expect(homeForecast(page)).toContainText("487,85 €");
  const available = await availableCents(page);
  await page.goto(`/add?line=${X.lines.courses}`);
  await page.getByRole("textbox", { name: /^Montant/ }).fill("12,30");
  await page.getByText("Plus d’options").first().click();
  const month = page.getByLabel("Compte pour", { exact: true });
  await expect(month).toHaveValue("2027-01");
  await expectAccessible(page, "Add, Compte pour janvier");
  await shoot(page, "add");
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
  await expect(page.getByText(/^Courses\s:\sreste 22,70\s€$/)).toBeVisible();

  await page.goto("/");
  await expect(
    section(page, "Dépenses au fil du mois").getByRole("link", {
      name: /^Courses, janvier, cette semaine 12 euros 30 dépensés sur 35 prévus, reste 22 euros 70\. Ce mois-ci 12 euros 30 sur 140 prévus\.$/,
    }),
  ).toBeVisible();
  // Neither December's forecast nor its available amount moves.
  await expect(homeForecast(page)).toContainText("487,85 €");
  expect(await availableCents(page)).toBe(available);
  await page.goto("/activity?month=2027-01");
  const row = main(page).getByRole("option", {
    name: /^Courses, 12 euros 30, .*compte pour janvier\.$/,
  });
  await expect(row).toBeVisible();
  // Not _seulement le plan_: it has an operation.
  await expect(page.getByText(/^Mois à venir/)).toHaveCount(0);
  await expectAccessible(page, "Activity, janvier");
  await shoot(page, "activity");
});

// Home's Hors plan and the list its row opens: the same rows, the same total.
// Dates can't tell: 3 January is in the budget's décembre but janvier on the
// voucher card, and 2 December was chosen by hand to count for décembre.
test.describe("Hors plan, counted by the account's month or by hand", () => {
  const world = ownMonthWorld(2);
  const horsPlan = (n: number, fields: Parameters<typeof ownMonthExpense>[0]) =>
    ownMonthExpense({
      id: `0193a5b2-7c00-7000-8000-f0000000010${n}` as typeof X.lines.courses,
      lineId: null,
      ...fields,
    });
  const day = (date: string) =>
    date as Parameters<typeof ownMonthExpense>[0]["date"];
  test.use({
    seed: {
      ...world,
      transactions: [
        ...world.transactions,
        horsPlan(1, { date: day("2027-01-03"), amount: 1200 }),
        horsPlan(2, {
          date: day("2026-12-02"),
          amount: 2345,
          accountId: X.accounts.compteCourant,
          countsFor: "2026-12" as never,
        }),
      ],
    },
  });

  test("its row opens the rows it counts, to the cent", async ({ page }) => {
    await page.goto("/");
    // The seed's 42,50 € and the 23,45 € of 2 December, not the card's 12 €.
    await section(page, "Dépenses au fil du mois")
      .getByRole("link", { name: /^Hors plan, 65 euros 95, 4 dépenses/ })
      .click();
    await expect(page).toHaveURL(
      "/activity?month=2026-12&period=counted&unplanned=1",
    );
    await expect(
      main(page).getByText(/^4 opérations, 65,95\s€ au total$/),
    ).toBeVisible();
    await expect(
      main(page).getByRole("button", { name: /^Période\s: décembre 2026$/ }),
    ).toBeVisible();
    await expectAccessible(page, "Activity, décembre's hors plan");
    await shoot(page, "hors-plan");
  });
});
