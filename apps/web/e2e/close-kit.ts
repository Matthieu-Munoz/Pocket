// The month close's E2E helpers (close.spec.ts on 10 December,
// close-january.spec.ts on 6 January): screenshots at the lock's widths and
// the no-sideways-scroll check.
import type { Page } from "@playwright/test";
import { expect, shotsDir, skipShots } from "./fixtures";

export async function settle(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: "nextjs-portal { display: none !important; }",
  });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
}

/** The screen as it stands at 320, 360, 390 and 1440, light and dark. */
export async function shoot(page: Page, name: string, fullPage = true) {
  const dir = shotsDir("x-web-close-point");
  if (!dir) return skipShots(page, { width: 1280, height: 900 });
  for (const width of [320, 360, 390, 1440]) {
    await page.setViewportSize({ width, height: width < 600 ? 844 : 900 });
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
