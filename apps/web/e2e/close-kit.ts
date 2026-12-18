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

type Drop = { fell: number; rise: string[] };

/**
 * Full motion (`close.step.continue-or-return-through-the-review`): watches
 * the next answer. The front slip must stay until its fall ends, even when
 * the store commits first, and the next slip must rise in its place.
 * `dropped` gives how long the old slip stayed after the press and the
 * next slip's rise keyframes.
 */
export async function watchDrop(page: Page): Promise<() => Promise<Drop>> {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => {
    const old = document.querySelector(".cl-pk [data-slip-front]");
    if (!old) throw new Error("no front slip");
    let start = 0;
    document.addEventListener(
      "pointerdown",
      () => {
        start ||= performance.now();
      },
      { capture: true, once: true },
    );
    (window as unknown as { drop: Promise<Drop> }).drop = new Promise(
      (done) => {
        const watch = new MutationObserver(() => {
          if (old.isConnected) return;
          watch.disconnect();
          const next = document.querySelector(".cl-pk [data-slip-front]");
          done({
            fell: performance.now() - start,
            rise: (next?.getAnimations() ?? []).map((a) =>
              String(
                (a.effect as KeyframeEffect | null)?.getKeyframes()[0]
                  ?.translate,
              ),
            ),
          });
        });
        watch.observe(document.body, { childList: true, subtree: true });
      },
    );
  });
  return async () => {
    const drop = await page.evaluate(
      () => (window as unknown as { drop: Promise<Drop> }).drop,
    );
    await page.emulateMedia({ reducedMotion: "reduce" });
    return drop;
  };
}

/** The fall lasts --duration-standard-spatial-slow (296 ms); then the rise. */
export function expectDropped(drop: Drop) {
  expect(drop.fell).toBeGreaterThan(250);
  expect(drop.rise).toContainEqual(expect.stringMatching(/1\.75rem|28px/));
}
