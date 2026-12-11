// The month close's E2E helpers (close.spec.ts on 10 December,
// close-january.spec.ts on 6 January): screenshots, the no-sideways-scroll
// check, step 1's rows and sentence, the table's equation and its stacked
// rows below 600 px (audit round, lane web-months).
import type { Locator, Page } from "@playwright/test";
import { dueBodyText } from "@pocket/shared";
import { expect, shotsDir, skipShots } from "./fixtures";

export async function settle(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

/** The screen as it stands at 390 and 1280, light and dark. */
export async function shoot(page: Page, name: string, fullPage = true) {
  const dir = shotsDir("audit-web-months");
  if (!dir) return skipShots(page, { width: 1280, height: 900 });
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      await settle(page);
      await page.screenshot({
        path: `${dir}/${name}-${width}-${scheme}.png`,
        fullPage,
      });
    }
  }
  await page.emulateMedia({ colorScheme: "light" });
  await page.setViewportSize({ width: 1280, height: 900 });
}

/**
 * At 375, and at 188 (375 px at 200 % zoom, 10-accessibility § Text size and
 * zoom), nothing reaches past the window's edge: the page never scrolls
 * sideways, and the table doesn't scroll in its own box either.
 */
export async function expectNoSidewaysScroll(page: Page) {
  for (const width of [375, 188]) await expectNoSidewaysScrollAt(page, width);
  await page.setViewportSize({ width: 1280, height: 900 });
}

export async function expectNoSidewaysScrollAt(page: Page, width: number) {
  await page.setViewportSize({ width, height: 812 });
  const wide = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return [...document.querySelectorAll("body *")]
      .filter((el) => {
        if (el.closest("nextjs-portal")) return false;
        // Inside a scroller of its own (none here) it would be fine.
        return el.getBoundingClientRect().right > width + 0.5;
      })
      .map((el) => `${el.tagName}.${String(el.className).slice(0, 60)}`);
  });
  expect(wide, `at ${width} px`).toEqual([]);
}

export function dueRow(page: Page, name: string): Locator {
  return page
    .getByRole("region", { name: /Toujours à valider/ })
    .getByRole("listitem")
    .filter({ hasText: name });
}

/**
 * Step 1's one sentence for the items it lists (audit C5): _Pas encore
 * confirmés. Si tu clôtures sans les valider, ils comptent pour 0 €._, and
 * no second line under _Continuer_ saying it again.
 */
export async function expectDueBody(page: Page): Promise<number> {
  const rows = page
    .getByRole("region", { name: /Toujours à valider/ })
    .getByRole("listitem");
  await expect(rows.first()).toBeVisible();
  const n = await rows.count();
  expect(n).toBeGreaterThan(1);
  await expect(page.getByText(dueBodyText(n))).toBeVisible();
  await expect(page.getByText(/ne seront? pas comptés?\./)).toHaveCount(0);
  await expect(page.getByText(/comptent encore au montant prévu/)).toHaveCount(
    0,
  );
  return n;
}

/**
 * The equation that ends the table (audit C3), on the _Réel_ column: each
 * term's figure right-aligned with the kind totals, the result after a
 * rule; read once as a list.
 */
export async function expectEquation(
  page: Page,
  terms: [string, string][],
  spoken: string,
) {
  await expect(page.getByText(spoken, { exact: true })).toBeAttached();
  const table = page.locator("table");
  const kindReal = table
    .getByRole("row")
    .filter({ hasText: "Revenus" })
    .first()
    .locator("td")
    .first();
  const right = await kindReal.evaluate(
    (el) => el.getBoundingClientRect().right,
  );
  const rows = table.locator('tbody[aria-hidden="true"] tr');
  await expect(rows).toHaveCount(terms.length);
  for (const [i, [label, amount]] of terms.entries()) {
    const row = rows.nth(i);
    await expect(row.locator("td").nth(0)).toHaveText(label);
    const figure = row.locator("td").nth(1);
    // toHaveText folds U+202F and U+00A0 into plain spaces.
    await expect(figure).toHaveText(amount);
    const at = await figure.evaluate((el) => el.getBoundingClientRect().right);
    expect(Math.abs(at - right), `${label} on the Réel column`).toBeLessThan(1);
  }
}

/**
 * Below 600 px the rows stack as on Android (audit C4): _prévu 68 €_ and the
 * words under the name, on a line as wide as the row, never a narrow cell
 * wrapping word by word.
 */
export async function expectStackedRows(
  page: Page,
  name: string,
  words: string,
) {
  const size = page.viewportSize();
  await page.setViewportSize({ width: 390, height: 844 });
  const table = page.locator("table");
  await expect(
    table.getByRole("columnheader", { name: "Différence" }),
  ).toBeHidden();
  const row = table.getByRole("row").filter({ hasText: name });
  const box = (l: Locator) =>
    l.evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect);
  const label = await box(row.getByRole("link", { name }));
  const said = row.getByText(words).filter({ visible: true });
  await expect(said).toBeVisible();
  const text = await box(said);
  expect(text.top).toBeGreaterThanOrEqual(label.bottom - 1);
  // One line of bodyMedium.
  expect(text.height).toBeLessThan(30);
  await expect(row.getByText("prévu", { exact: true })).toBeVisible();
  if (size) await page.setViewportSize(size);
}
