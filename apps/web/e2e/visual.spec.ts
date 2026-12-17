// The visual hierarchy pass (Phase 7, Task V1; audit 2026-12-11): every
// screen it touches, at 390 and 1280 px, light and dark, checked by axe and
// photographed with E2E_SHOTS set. The example world, the clock pinned to
// Thursday 10 December 2026.
import type { Page } from "@playwright/test";
import { exampleIds } from "@pocket/shared/fixtures/example-world";
import { expect, expectAccessible, shotsDir, test } from "./fixtures";

const SIZES = [
  { width: 390, height: 844 },
  { width: 1280, height: 900 },
] as const;

const SCREENS: [name: string, url: string][] = [
  ["home", "/"],
  ["plan", "/plan"],
  ["accounts", "/accounts"],
  ["account", `/accounts/${exampleIds.accounts.livretA}`],
  ["pot", `/accounts/pots/${exampleIds.pots.voyage}`],
  ["loan", `/accounts/loans/${exampleIds.accounts.pretAuto}`],
  ["activity", "/activity"],
  ["subscriptions", "/subscriptions"],
  ["ahead", "/ahead"],
  ["year", "/ahead/year"],
  ["reports", "/reports"],
  ["close", "/close/2026-11"],
  ["settings", "/settings"],
];

async function settled(page: Page, url: string) {
  await page.goto(url);
  await expect(page.getByText("Chargement…")).toHaveCount(0);
  await expect(page.locator("main").first()).toBeVisible();
  // The close route renders its shell before the local store opens. Wait
  // for November's summary so axe can settle its entrance animation.
  if (url === "/close/2026-11") {
    await expect(
      page.getByRole("region", { name: "Lignes", exact: true }),
    ).toBeVisible();
  }
  await page.evaluate(() => document.fonts.ready);
}

for (const [name, url] of SCREENS) {
  test(`${name} passes axe at both sizes, light and dark`, async ({ page }) => {
    // Four scans: the longest page (year) needs half the usual limit alone.
    test.slow();
    const dir = shotsDir("web-visual");
    await page.emulateMedia({ reducedMotion: "reduce" });
    for (const size of SIZES) {
      await page.setViewportSize(size);
      await settled(page, url);
      for (const scheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme: scheme });
        await expectAccessible(page, `${name} ${size.width} ${scheme}`);
        if (dir) {
          await page.screenshot({
            path: `${dir}/${name}-${size.width}-${scheme}.png`,
            fullPage: true,
          });
        }
      }
      await page.emulateMedia({ colorScheme: "light" });
    }
  });
}
