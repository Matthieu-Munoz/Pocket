import type { Page } from "@playwright/test";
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

test("the linked timeline, tickets, all twelve margins and direct Plan entry", async ({
  page,
}) => {
  await page.goto("/ahead");
  const reader = page.getByRole("slider", { name: "Mois par mois" });
  await expect(reader).toBeVisible();
  const rows = page.locator('button[id^="month-"]');
  await expect(rows).toHaveCount(12);
  for (const [i, amount] of MARGINS.entries())
    await expect(rows.nth(i)).toContainText(amount);
  await reader.press("Home");
  await reader.press("ArrowRight");
  await expect(
    page.getByRole("slider", { name: "Mois affiché" }),
  ).toHaveAttribute("aria-valuetext", "Janvier 2027");
  await reader.press("Escape");
  await expectAccessible(page, "À venir");
  await shoot(page, "ahead");
  await page.getByRole("button", { name: /20.*mars.*Stockage/ }).click();
  await expect(rows.nth(2)).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("link", { name: "Ouvrir le plan de mars" }).click();
  await expect(page).toHaveURL(/plan.*month=2027-03/);
});
test("legacy year links, compact width and keyboard access", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 680 });
  await page.goto("/ahead/year");
  const slider = page.getByRole("slider", { name: "Mois affiché" });
  await slider.press("End");
  await expect(slider).toHaveAttribute("aria-valuetext", "Décembre 2027");
  await page.getByRole("button", { name: "Revenus", exact: true }).click();
  await expect(page.getByText("Salaire", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => document.body.scrollWidth),
  ).toBeLessThanOrEqual(320);
  await expectAccessible(page, "Ligne par ligne");
});
test("Comptes projections keep the selected pot or loan across months", async ({
  page,
}) => {
  await page.goto(`/ahead#pot-${exampleIds.pots.voyage}`);
  await expect(page.getByText(/Voyage\s:\s1.820/)).toBeVisible();
  await page.locator("#month-2027-02").click();
  await expect(page.getByText(/Voyage\s:\s2.020/)).toBeVisible();
  await page.goto(`/ahead#loan-${exampleIds.accounts.pretAuto}`);
  await expect(page.getByText(/Prêt auto\s:\s3.024/)).toBeVisible();
});
test("project preview and write", async ({ page }) => {
  await page.goto("/ahead");
  await page.getByRole("button", { name: "Projet" }).click();
  const form = page.getByRole("dialog");
  await form.locator("input").first().fill("1200");
  await expect(form).toContainText("152,36 €");
  await form.getByLabel("Nom").fill("Canapé");
  await form.getByRole("button", { name: "Ajouter au plan" }).click();
  await expect(form).toBeHidden();
  await expect(page.locator("#month-2027-03")).toContainText("152,36 €");
  await page.getByRole("button", { name: "Annuler", exact: true }).click();
  await expect(page.locator("#month-2027-03")).toContainText("552,36 €");
});

test("an unaffordable project gives an exact ceiling and cannot be saved", async ({
  page,
}) => {
  await page.goto("/ahead");
  await page.getByRole("button", { name: "Projet" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Nom").fill("Canapé");
  await sheet.locator("input").first().fill("9000");
  await expect(sheet).toContainText(/6.628,32/);
  await expect(
    sheet.getByRole("button", { name: "Ajouter au plan" }),
  ).toBeDisabled();
  await sheet.locator("input").first().fill("6628,32");
  await expect(sheet).toContainText("décembre 2027");
  await expect(
    sheet.getByRole("button", { name: "Ajouter au plan" }),
  ).toBeEnabled();
});

test("Plan's month link opens that month", async ({ page }) => {
  await page.goto("/ahead?month=2027-03");
  await expect(page.locator("#month-2027-03")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(page.locator("#month-2027-04")).toHaveAttribute(
    "aria-expanded",
    "false",
  );
});

/** Every Ligne par ligne amount and its _sur_ line on one line each. */
async function oneLineAmounts(page: Page) {
  return page.locator("#lines [data-amount] > *").evaluateAll((els) =>
    els
      .filter((el) => {
        const line = Number.parseFloat(getComputedStyle(el).lineHeight);
        return el.getBoundingClientRect().height > line * 1.5;
      })
      .map((el) => el.textContent),
  );
}

for (const width of [1440, 1024, 375, 360, 320]) {
  test(`Ligne par ligne keeps its amounts on one line at ${width}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/ahead#lines");
    const slider = page.getByRole("slider", { name: "Mois affiché" });
    await expect(slider).toBeVisible();
    for (const key of ["Home", "End"]) {
      await slider.press(key);
      expect(await oneLineAmounts(page)).toEqual([]);
    }
    await slider.press("Escape");
    expect(await oneLineAmounts(page)).toEqual([]);
    // Three columns: the strip and the amount sit beside the name.
    const rows = page.locator("#lines [data-line]");
    for (const row of await rows.all()) {
      const box = await row.boundingBox();
      expect(box?.height ?? 0).toBeLessThanOrEqual(49);
    }
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(width);
    const dir = shotsDir("v-web-polish");
    if (!dir) return;
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await settle(page);
      await page.screenshot({
        path: `${dir}/ahead-${width}-${scheme}.png`,
        fullPage: true,
      });
    }
  });
}

test("below 350px Ligne par ligne takes the lock's 96px name and 84px amount, without the row's icon", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto("/ahead#lines");
  const row = page.locator("#lines [data-line]").first();
  await expect(row).toBeVisible();
  const columns = await row.evaluate(
    (el) => getComputedStyle(el.parentElement as Element).gridTemplateColumns,
  );
  const [name, , amount] = columns.split(" ").map(Number.parseFloat);
  expect(name).toBeCloseTo(96, 0);
  // 84px, wider only for an amount with cents that doesn't fit.
  expect(amount).toBeGreaterThanOrEqual(84);
  // Every amount's text stays in its cell: none reaches into the strip or
  // past the content edge.
  expect(
    await page.locator("#lines [data-amount]").evaluateAll((cells) =>
      cells.flatMap((cell) => {
        const box = cell.getBoundingClientRect();
        return [...cell.children]
          .filter((el) => {
            const range = document.createRange();
            range.selectNodeContents(el);
            const text = range.getBoundingClientRect();
            return text.left < box.left - 0.5 || text.right > box.right + 0.5;
          })
          .map((el) => el.textContent);
      }),
    ),
  ).toEqual([]);
  await expect(row.locator(".icon").first()).toBeHidden();
  // From 350 the icon is back and the name column is the lock's 118px.
  await page.setViewportSize({ width: 360, height: 800 });
  await expect(row.locator(".icon").first()).toBeVisible();
  const wider = await row.evaluate(
    (el) => getComputedStyle(el.parentElement as Element).gridTemplateColumns,
  );
  expect(Number.parseFloat(wider)).toBeCloseTo(118, 0);
});

test("from expanded the page is the locks' 1056px column, 1.3fr and 1fr, 44px apart", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/ahead");
  await expect(page.locator("#lines")).toBeVisible();
  const grid = await page.evaluate(() => {
    const el = document.getElementById("lines")?.parentElement
      ?.parentElement as HTMLElement;
    const style = getComputedStyle(el);
    return {
      width: el.getBoundingClientRect().width,
      page: (el.parentElement as HTMLElement).getBoundingClientRect().width,
      inset:
        el.getBoundingClientRect().left -
        (el.parentElement as HTMLElement).getBoundingClientRect().left,
      columns: style.gridTemplateColumns.split(" ").map(Number.parseFloat),
      gap: style.columnGap,
    };
  });
  // The 1056px page, its 32px gutters.
  expect(grid.page).toBeCloseTo(1056, 0);
  expect(grid.inset).toBeCloseTo(32, 0);
  expect(grid.width).toBeCloseTo(992, 0);
  expect(grid.gap).toBe("44px");
  const [first = 0, second = 0] = grid.columns;
  expect(first / second).toBeCloseTo(1.3, 2);
});

test("a read month's × sits at the pocket's top end, clear of its label", async ({
  page,
}) => {
  await page.goto("/ahead");
  const reader = page.getByRole("slider", { name: "Mois par mois" });
  await reader.press("Home");
  const close = page.getByRole("button", { name: "Revenir à tous les mois" });
  await expect(close).toBeVisible();
  const { button, label, pocket } = await close.evaluate((el) => {
    const pocket = el.closest(".obj-pocket") as HTMLElement;
    const text = el.parentElement?.querySelector("p");
    const range = document.createRange();
    range.selectNodeContents(text as Node);
    return {
      button: el.getBoundingClientRect().toJSON(),
      label: range.getBoundingClientRect().toJSON(),
      pocket: pocket.getBoundingClientRect().toJSON(),
    };
  });
  // The kit's 40px icon button (its 48px target drawn around it).
  expect(button.width).toBe(40);
  expect(label.right).toBeLessThanOrEqual(button.left);
  expect(button.top).toBeLessThan(label.bottom);
  expect(pocket.right - button.right).toBeLessThanOrEqual(8);
  await close.click();
  await expect(close).toBeHidden();
});

test("Mois après mois names each bar by its month and margin", async ({
  page,
}) => {
  await page.goto("/ahead");
  await expect(
    page.getByRole("button", { name: /^mars 2027, marge prévue 552 euros 36/ }),
  ).toBeVisible();
});
