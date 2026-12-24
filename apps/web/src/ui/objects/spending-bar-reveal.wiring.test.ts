// home.lines.reveal-above-the-dock, wired (the XV review of D14.4): Home's
// SpendingBars in Chromium, with the app's CSS and a 120 px dock padding.
// Each test fails if the wiring it names is undone, not only `revealBy`:
// - the scroll waits for the panel's own grid-template-rows transitionend;
// - with no transition, the 400 ms fallback measures instead;
// - the interrupt rule: a line opened while another closes is measured
//   once, on the settled layout, and the first one's pending measure is
//   cancelled;
// - reduced motion scrolls at once, instantly; closing and no dock, never.
import type { Page } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "../system/browser-harness.testing";

const DOCK = 120;
const VIEW = 800;
const MARGIN = 16;

const entry = `
  import { createElement as h } from "react";
  import { createRoot } from "react-dom/client";
  import { objectsData } from "@/app/kit/objects-data";
  import { SpendingBars } from "@/ui/objects/spending-bar";

  const query = new URLSearchParams(location.search);
  const data = objectsData();
  window.scrolls = [];
  const scrollBy = window.scrollBy.bind(window);
  window.scrollBy = (o) => {
    window.scrolls.push({ top: o.top, behavior: o.behavior, at: performance.now() });
    scrollBy(o);
  };
  function App() {
    return h("main", { id: "contenu", style: { paddingBottom: query.get("dock") + "px" } },
      h("div", { style: { height: "520px" } }),
      h(SpendingBars, { bars: data.lines.bars, onAction() {}, reveal: true }),
      h("div", { style: { height: "1600px" } }));
  }
  createRoot(document.getElementById("root")).render(h(App));
`;

type Scroll = { top: number; behavior: string; at: number };
/** A real browser on a busy machine: poll for longer than the 1 s default. */
const SLOW = { timeout: 5_000 };

let harness: BrowserHarness;
let page: Page | undefined;

beforeAll(async () => {
  harness = await browserHarness({
    name: "spending-bar-reveal",
    entry,
    sources: [
      "src/ui/objects/spending-bar.tsx",
      "src/ui/objects/spoken.tsx",
      "src/ui/system/button.tsx",
      "src/ui/system/icon.tsx",
    ],
  });
}, 120_000);

afterAll(async () => {
  await page?.close();
  await harness?.close();
});

async function at({
  reduced = false,
  dock = DOCK,
  still = false,
}: {
  reduced?: boolean;
  dock?: number;
  still?: boolean;
} = {}) {
  await page?.close();
  page = await harness.open(`dock=${dock}`);
  await page.setViewportSize({ width: 375, height: VIEW });
  await page.emulateMedia({
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  // No transition ran: what the fallback is for.
  if (still)
    await page.addStyleTag({
      content: ".obj-panel { transition: none !important; }",
    });
  await page.locator("[data-bar] button").first().waitFor();
  return page;
}

/** Presses bar `i`; the time it was pressed, on the page's clock. */
const press = (p: Page, i: number) =>
  p.evaluate((i) => {
    const button = document.querySelectorAll<HTMLElement>(
      "[data-bar] > div > button",
    )[i];
    const t = performance.now();
    button?.click();
    return t;
  }, i);

/**
 * Presses bar `i`, then bar `then` while `i`'s panel is still opening: both
 * in the page, so a slow round trip can't let the first one end. How many
 * scrolls had run by the second press.
 */
const pressDuring = (p: Page, i: number, then: number) =>
  p.evaluate(
    async ({ i, then }) => {
      const bars = document.querySelectorAll<HTMLElement>("[data-bar]");
      const press = (bar?: HTMLElement) =>
        bar?.querySelector<HTMLElement>(":scope > div > button")?.click();
      const opening = () =>
        bars[i]
          ?.getAnimations({ subtree: true })
          .some(
            (a) =>
              a instanceof CSSTransition &&
              a.transitionProperty === "grid-template-rows" &&
              a.playState === "running",
          );
      press(bars[i]);
      while (!opening()) await new Promise(requestAnimationFrame);
      const before = (window as unknown as { scrolls: unknown[] }).scrolls
        .length;
      press(bars[then]);
      return before;
    },
    { i, then },
  );

const scrolls = (p: Page) =>
  p.evaluate(() => (window as unknown as { scrolls: Scroll[] }).scrolls);

/** Where bar `i`'s line ends, in window pixels. */
const bottomOf = (p: Page, i: number) =>
  p.evaluate(
    (i) =>
      document.querySelectorAll("[data-bar]")[i]?.getBoundingClientRect()
        .bottom ?? 0,
    i,
  );

describe("SpendingBars with reveal (home.lines.reveal-above-the-dock)", () => {
  it("scrolls once its panel's transition has ended, smoothly, clear of the dock", async () => {
    const p = await at();
    const t = await press(p, 3);
    await expect.poll(() => scrolls(p).then((s) => s.length), SLOW).toBe(1);
    const [s] = await scrolls(p);
    expect(s?.behavior).toBe("smooth");
    // Not mid-transition (193 ms), and before the 400 ms fallback: both
    // timed from the press, so a slow machine can't fail it.
    expect((s?.at ?? 0) - t).toBeGreaterThanOrEqual(150);
    expect((s?.at ?? 0) - t).toBeLessThan(390);
    expect(s?.top).toBeGreaterThan(0);
    await expect
      .poll(() => bottomOf(p, 3), SLOW)
      .toBeLessThanOrEqual(VIEW - DOCK - MARGIN + 1);
    await p.waitForTimeout(500);
    expect(await scrolls(p)).toHaveLength(1);
  });

  it("no transition ran: the 400 ms fallback measures", async () => {
    const p = await at({ still: true });
    const t = await press(p, 3);
    // Not before the fallback: its one scroll comes at least 390 ms after
    // the press (timed from the press, so a slow machine can't fail it).
    await expect.poll(() => scrolls(p).then((s) => s.length), SLOW).toBe(1);
    const [s] = await scrolls(p);
    expect((s?.at ?? 0) - t).toBeGreaterThanOrEqual(390);
    await expect
      .poll(() => bottomOf(p, 3), SLOW)
      .toBeLessThanOrEqual(VIEW - DOCK - MARGIN + 1);
  });

  it("another line opened while the first closes: one measure, on the settled layout", async () => {
    const p = await at();
    expect(await pressDuring(p, 2, 3)).toBe(0);
    await expect.poll(() => scrolls(p).then((s) => s.length), SLOW).toBe(1);
    // The first one's pending measure was cancelled: still one.
    await p.waitForTimeout(600);
    expect(await scrolls(p)).toHaveLength(1);
    expect(
      await p.evaluate(() =>
        [...document.querySelectorAll("[data-bar] > div > button")].map((b) =>
          b.getAttribute("aria-expanded"),
        ),
      ),
    ).toEqual(["false", "false", "false", "true", "false", "false"]);
    await expect
      .poll(() => bottomOf(p, 3), SLOW)
      .toBeLessThanOrEqual(VIEW - DOCK - MARGIN + 1);
  });

  it("reduced motion: at once, instantly", async () => {
    const p = await at({ reduced: true });
    const t = await press(p, 3);
    await expect.poll(() => scrolls(p).then((s) => s.length), SLOW).toBe(1);
    const [s] = await scrolls(p);
    expect(s?.behavior).toBe("instant");
    expect((s?.at ?? 0) - t).toBeLessThan(150);
    expect(await bottomOf(p, 3)).toBeLessThanOrEqual(VIEW - DOCK - MARGIN + 1);
  });

  it("closing scrolls nothing", async () => {
    const p = await at({ reduced: true });
    await press(p, 3);
    await expect.poll(() => scrolls(p).then((s) => s.length), SLOW).toBe(1);
    await press(p, 3);
    await p.waitForTimeout(600);
    expect(await scrolls(p)).toHaveLength(1);
  });

  it("no dock (medium and up): nothing", async () => {
    const p = await at({ dock: 0 });
    await press(p, 3);
    await p.waitForTimeout(600);
    expect(await scrolls(p)).toEqual([]);
  });
});
