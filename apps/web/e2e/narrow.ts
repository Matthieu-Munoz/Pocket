// Nothing is cut on a phone at 200 % zoom (10-accessibility § Text size and
// zoom): what a narrow window cuts, for compact-width.spec.ts, which sweeps
// the screens, and plan.spec.ts, on each step of Premiers pas.
import type { Page } from "@playwright/test";
import { expect, shotsDir } from "./fixtures";

/**
 * What a narrow window cuts (10-accessibility § Text size and zoom): the
 * texts past the window's edge, hidden by an ancestor, out of their own
 * button, card or pill, or drawn over another text, and the fields too
 * short for what they hold. Left out: what scrolls sideways by itself (the
 * chips' row, the year's table), what only a screen reader reads, the
 * dock's labels, the figure's cents, set closer than their boxes, and what
 * stays over the page (the bars, Add). An icon only
 * counts when an ancestor hides a third of it: its box has air.
 */
async function cutTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found = new Set<string>();
    const name = (el: Element) =>
      `<${el.tagName.toLowerCase()} class="${(el.getAttribute("class") ?? "").slice(0, 90)}">`;
    const say = (el: Element, text: string, why: string) =>
      found.add(`"${text.trim().slice(0, 40)}" ${why} ${name(el)}`);
    const spokenOnly = (el: Element) =>
      el.closest(".sr-only") !== null ||
      (el.clientWidth <= 1 && el.clientHeight <= 1 && el.tagName !== "SPAN");
    const drawn = (el: Element) =>
      el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const texts: { text: string; parent: Element; lines: DOMRect[] }[] = [];
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? "";
      const parent = node.parentElement;
      // The dot between two figures is clipped where they wrap, on purpose.
      if (!parent || text.trim() === "" || text.trim() === "·") continue;
      if (
        parent.closest(
          "script, style, noscript, title, option, .icon, .pocket-dock-label",
        )
      )
        continue;
      if (spokenOnly(parent) || !drawn(parent)) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const box = range.getBoundingClientRect();
      if (box.width === 0) continue;
      let scrolls = false;
      let cut = false;
      let over = false;
      let boxed = false;
      let under = false;
      for (
        let el: Element | null = parent;
        el && el !== document.body;
        el = el.parentElement
      ) {
        const style = getComputedStyle(el);
        if (style.position === "fixed" || style.position === "sticky")
          over = true;
        if (style.display === "inline" || style.display === "contents")
          continue;
        const edge = el.getBoundingClientRect();
        if (
          ["auto", "scroll"].includes(style.overflowX) &&
          el.scrollWidth > el.clientWidth
        ) {
          scrolls = true;
          break;
        }
        const outX = box.left < edge.left - 1 || box.right > edge.right + 1;
        // A text's line box is taller than its glyphs: a few px are air.
        const outY =
          !under && (box.top < edge.top - 4 || box.bottom > edge.bottom + 4);
        const hides = (overflow: string) =>
          overflow === "hidden" || overflow === "clip";
        if (
          (hides(style.overflowX) && outX) ||
          (hides(style.overflowY) && outY)
        ) {
          say(el, text, "is cut by");
          cut = true;
          break;
        }
        // Further down a list that scrolls: in reach.
        if (
          ["auto", "scroll"].includes(style.overflowY) &&
          el.scrollHeight > el.clientHeight
        )
          under = true;
        const drawnBox =
          Number.parseFloat(style.borderLeftWidth) > 0 ||
          style.backgroundColor !== "rgba(0, 0, 0, 0)";
        if (drawnBox && !boxed) {
          boxed = true;
          if (outX || outY) {
            say(el, text, "spills out of");
            cut = true;
            break;
          }
        }
      }
      if (!scrolls && !cut && (box.left < -1 || box.right > innerWidth + 1))
        say(parent, text, "passes the window's edge in");
      if (!scrolls && !over && !cut)
        texts.push({ text, parent, lines: [...range.getClientRects()] });
    }
    for (const icon of document.querySelectorAll(".icon")) {
      if (spokenOnly(icon) || !drawn(icon)) continue;
      const box = icon.getBoundingClientRect();
      for (
        let el = icon.parentElement;
        el && el !== document.body;
        el = el.parentElement
      ) {
        const { overflowX, display } = getComputedStyle(el);
        if (display === "inline" || display === "contents") continue;
        if (overflowX === "auto" || overflowX === "scroll") break;
        if (overflowX === "visible") continue;
        const edge = el.getBoundingClientRect();
        if (
          edge.width > 1 &&
          (edge.left - box.left > box.width / 3 ||
            box.right - edge.right > box.width / 3)
        )
          say(el, "an icon", "is cut by");
      }
    }
    for (const [i, a] of texts.entries()) {
      const figure = a.parent.closest(".obj-figure-text");
      for (const b of texts.slice(i + 1)) {
        if (figure?.contains(b.parent)) continue;
        const meet = a.lines.some((p) =>
          b.lines.some(
            (q) =>
              Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 &&
              Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 6,
          ),
        );
        if (meet) say(a.parent, a.text, `is drawn over "${b.text.trim()}" in`);
      }
    }
    const ink = document.createElement("canvas").getContext("2d");
    for (const field of document.querySelectorAll<HTMLInputElement>(
      "input:not([type=checkbox], [type=radio], [type=file]), textarea",
    )) {
      if (spokenOnly(field) || !drawn(field)) continue;
      const style = getComputedStyle(field);
      let needs = field.scrollWidth;
      const hint = getComputedStyle(field, "::placeholder").color;
      if (
        ink &&
        field.value === "" &&
        field.tagName === "INPUT" &&
        hint !== "rgba(0, 0, 0, 0)"
      ) {
        ink.font = style.font;
        needs =
          ink.measureText(field.placeholder).width +
          Number.parseFloat(style.paddingLeft) +
          Number.parseFloat(style.paddingRight);
      }
      if (needs > field.clientWidth + 1)
        say(
          field,
          field.value || field.placeholder,
          `needs ${Math.round(needs)} px, has ${field.clientWidth}, in`,
        );
    }
    return [...found];
  });
}

/** A phone at 200 % zoom, and 320 px. */
export const NARROW = [
  [195, 422],
  [320, 640],
] as const;

/** Nothing is cut and the page doesn't scroll sideways, as it stands. */
export async function expectNothingCut(page: Page, name: string) {
  const { width } = page.viewportSize() ?? { width: 0 };
  const dir = shotsDir("p7-web-last");
  if (dir)
    await page.screenshot({
      path: `${dir}/${name}-${width}.png`,
      fullPage: true,
    });
  const label = `${name} at ${width}px`;
  expect.soft(await cutTexts(page), label).toEqual([]);
  // What makes the page wider than its window, if anything does.
  const wide = await page.evaluate(() => {
    if (document.documentElement.scrollWidth <= innerWidth) return [];
    const past = [...document.body.querySelectorAll("*")].filter(
      (el) => el.getBoundingClientRect().right > innerWidth + 0.5,
    );
    return past
      .slice(-5)
      .concat(past.slice(0, 5))
      .map((el) => el.outerHTML.slice(0, 160));
  });
  expect.soft(wide, `${label} scrolls sideways`).toEqual([]);
}

/** The page as it stands, at each narrow size; the viewport is put back. */
export async function expectNothingCutNarrow(page: Page, name: string) {
  const size = page.viewportSize();
  for (const [width, height] of NARROW) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(250);
    await expectNothingCut(page, name);
  }
  if (size) await page.setViewportSize(size);
}
