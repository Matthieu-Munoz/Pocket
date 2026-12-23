// The bar of Activité's pocket in Chromium with the app's CSS: which changes
// move its parts (M4, M12), read on the animations' own clock.
import type { Page } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "../system/browser-harness.testing";

const entry = `
  import { createElement as h, useState } from "react";
  import { createRoot } from "react-dom/client";
  import { flushSync } from "react-dom";
  import { ownChange } from "@/ui/pocket/own-change";
  import { SnackbarProvider } from "@/ui/system/snackbar";
  import { SpendingPocket } from "@/ui/activity/activity-pocket";
  import { EMPTY_QUERY } from "@/ui/activity/query";

  const data = (amounts, month = "2026-12") => {
    const total = Object.values(amounts).reduce((a, b) => a + b, 0);
    return { month, current: "2026-12", today: "2026-12-10", searching: false,
      lines: [], accounts: [], pots: [], tags: [], groups: [], rows: [],
      pocket: { rows: [], total, label: "Dépensé", hint: null, bills: [], flows: [], duplicates: [],
        segments: Object.entries(amounts).map(([key, amount]) => ({ key, name: key, amount, share: amount / total, icon: "shopping_cart",
          group: key === "unplanned" ? null : { color: "menthe", icon: "shopping_cart" } })) } };
  };
  const START = { courses: 5000, sorties: 3000, animaux: 1000, unplanned: 1000 };
  function View() {
    const [now, setNow] = useState({ data: data(START), query: EMPTY_QUERY });
    const [hidden, setHidden] = useState(false);
    const put = (next) => flushSync(() => setNow((was) => ({ ...was, ...next })));
    window.START = START;
    window.sync = (a) => put({ data: data(a) });
    window.write = (a) => ownChange(async () => put({ data: data(a) }));
    window.search = (a) => put({ data: data(a), query: { ...EMPTY_QUERY, q: "x" } });
    window.choose = (focus) => put({ query: { ...EMPTY_QUERY, focus } });
    window.month = (a) => put({ data: data(a, "2026-11") });
    window.ownMonth = (a) => ownChange(async () => put({ data: data(a, "2026-11") }));
    window.again = () => put({});
    window.hide = (v) => flushSync(() => setHidden(v));
    return h("div", { style: { width: 358, display: hidden ? "none" : undefined } },
      h(SpendingPocket, { data: now.data, query: now.query, filter() {}, remove() {} }));
  }
  createRoot(document.getElementById("root")).render(h(SnackbarProvider, null, h(View)));
`;

// Two thirds of the outings gone.
const LESS = "{ courses: 5000, sorties: 1100, animaux: 1000, unplanned: 1000 }";
const NO_PETS = "{ courses: 5000, sorties: 3000, unplanned: 1000 }";

let harness: BrowserHarness;
let page: Page | undefined;

beforeAll(async () => {
  harness = await browserHarness({
    name: "activity-pocket",
    entry,
    sources: [
      "src/ui/activity/activity-pocket.tsx",
      ...["look.ts", "pocket-close.tsx", "pocket-pager.tsx", "sheet.tsx"].map(
        (f) => `src/ui/objects/${f}`,
      ),
      "src/ui/objects/total-figure.tsx",
      ...["bar-fill", "button", "icon", "reveal", "snackbar"].map(
        (f) => `src/ui/system/${f}.tsx`,
      ),
    ],
  });
}, 120_000);

afterAll(async () => {
  await page?.close();
  await harness?.close();
});

async function open(reduced = false) {
  await page?.close();
  page = await harness.open("", 390);
  await page.emulateMedia({
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  await page.locator('[aria-label="Par ligne"]').waitFor();
  await page.waitForTimeout(150);
  return page;
}

type Frame = { t: number; parts: { name: string; x: number; w: number }[] };

/** Every part's place on the bar while `act` plays, 15ms apart; then at rest. */
function bar(p: Page, act: string, until = 450): Promise<Frame[]> {
  return p.evaluate(
    async ({ act, until }) => {
      const row = document.querySelector(
        '[aria-label="Par ligne"]',
      ) as HTMLElement;
      const read = (t: number) => ({
        t,
        parts: [...row.children].map((el) => {
          const { x, width } = el.getBoundingClientRect();
          return {
            name: el.querySelector("button")?.ariaLabel?.split(",")[0] ?? "",
            x: x - row.getBoundingClientRect().x,
            w: width,
          };
        }),
      });
      const frames = [read(-1)];
      new Function(`return (${act})`)();
      await new Promise((done) => setTimeout(done));
      const plays = [...row.children].flatMap((el) => el.getAnimations());
      for (const play of plays) play.pause();
      for (let t = 0; t <= until; t += 15) {
        for (const play of plays) play.currentTime = t;
        frames.push(read(t));
      }
      if (until < 450) for (const play of plays) play.play();
      else for (const play of plays) play.finish();
      return frames;
    },
    { act, until },
  );
}

const part = (f: Frame | undefined, name: string) =>
  f?.parts.find((p) => p.name === name) ?? { name, x: Number.NaN, w: 0 };
/** How far a part's start is from where it stood, on the first frame drawn. */
const jump = ([before, first]: Frame[]) =>
  Math.max(
    ...(before?.parts ?? []).map((p) => {
      const { x } = part(first, p.name);
      return Number.isNaN(x) ? 0 : Math.abs(x - p.x);
    }),
  );
const widths = (frames: Frame[], name: string) =>
  new Set(frames.slice(1).map((f) => Math.round(part(f, name).w)));
const still = (frames: Frame[]) =>
  expect(
    new Set(frames.slice(1).map((f) => JSON.stringify(f.parts))).size,
  ).toBe(1);

describe("the parts of the pocket's bar", () => {
  it("are at rest on arrival", async () => {
    const p = await open();
    expect(
      await p.evaluate(
        () =>
          [
            ...document.querySelectorAll('[aria-label="Par ligne"] > *'),
          ].flatMap((el) => el.getAnimations()).length,
      ),
    ).toBe(0);
    expect(await p.locator(".m-bar-plan").count()).toBe(0);
  });

  it("move on the person's own edit or delete, 450ms, with no jump", async () => {
    const p = await open();
    const frames = await bar(p, `write(${LESS})`);
    expect(widths(frames, "courses").size).toBeGreaterThan(8);
    // From where they stood, and at most the 3px gap beside a part that comes or goes.
    expect(jump(frames)).toBeLessThan(3.1);
    const late = frames.find((f) => f.t === 390);
    expect(part(late, "courses").w).not.toBeCloseTo(
      part(frames.at(-1), "courses").w,
      3,
    );
  });

  it("a line's last purchase deleted closes its part; its undo opens it again", async () => {
    const p = await open();
    const out = await bar(p, `write(${NO_PETS})`);
    expect(jump(out)).toBeLessThan(3.1);
    expect(part(out[1], "animaux").w).toBeGreaterThan(30);
    expect(part(out.at(-1), "animaux").w).toBeCloseTo(0, 1);
    // Once closed, nothing of it is left.
    const all = p.locator('[aria-label="Par ligne"] > *');
    await expect.poll(() => all.count()).toBe(3);
    expect(await p.getByRole("button", { name: /^animaux/ }).count()).toBe(0);
    const back = await bar(p, "write(START)");
    expect(jump(back)).toBeLessThan(3.1);
    expect(part(back[1], "animaux").w).toBeLessThan(5);
    expect(part(back.at(-1), "animaux").w).toBeGreaterThan(30);
    expect(await all.count()).toBe(4);
  });

  it("while a part closes, it is no one's to press, read or focus", async () => {
    const p = await open();
    await p.evaluate(`choose("animaux")`);
    await p.waitForTimeout(500);
    await bar(p, `write(${NO_PETS})`, 90);
    const gone = p.locator('[aria-label="Par ligne"] > [aria-hidden]');
    expect(await gone.count()).toBe(1);
    expect(await gone.evaluate((el) => (el as HTMLElement).inert)).toBe(true);
    // Its own button is gone: the title takes the focus.
    await p.getByRole("button", { name: "Tout afficher" }).click();
    expect(await p.evaluate(() => document.activeElement?.tagName)).toBe("P");
  });

  it("two lines that trade places: no jump, then the new order", async () => {
    const p = await open();
    // The outings pass the groceries.
    const frames = await bar(
      p,
      "write({ courses: 1500, sorties: 3000, animaux: 1000, unplanned: 1000 })",
    );
    expect(jump(frames)).toBeLessThan(3.1);
    expect(widths(frames, "courses").size).toBeGreaterThan(8);
    expect(widths(frames, "sorties").size).toBeGreaterThan(8);
    const order = () =>
      p
        .locator('[aria-label="Par ligne"] > *')
        .evaluateAll((els) =>
          els.map((el) => el.querySelector("button")?.ariaLabel?.split(",")[0]),
        );
    await expect
      .poll(order)
      .toEqual(["sorties", "courses", "animaux", "unplanned"]);
    // A sync's order is there at once.
    await p.waitForTimeout(150);
    await p.evaluate("sync(START)");
    expect(await order()).toEqual([
      "courses",
      "sorties",
      "animaux",
      "unplanned",
    ]);
  });

  it("a line never seen before opens from nothing", async () => {
    const p = await open();
    const frames = await bar(
      p,
      "write({ courses: 5000, sorties: 3000, cadeaux: 2000, animaux: 1000, unplanned: 1000 })",
    );
    expect(part(frames[1], "cadeaux").w).toBeLessThan(5);
    expect(widths(frames, "cadeaux").size).toBeGreaterThan(8);
    expect(jump(frames)).toBeLessThan(3.1);
  });

  it("undone midway, they turn back from where they are", async () => {
    const p = await open();
    const out = await bar(p, `write(${NO_PETS})`, 90);
    const back = await bar(p, "write(START)");
    expect(part(back[1], "courses").w).toBeCloseTo(
      part(out.at(-1), "courses").w,
      -1,
    );
    expect(part(back.at(-1), "courses").w).toBeCloseTo(
      part(out[0], "courses").w,
      0,
    );
  });

  it("a sync's are there at once, right after the person's own too", async () => {
    const p = await open();
    still(await bar(p, `sync(${NO_PETS})`));
    expect(await p.locator('[aria-label="Par ligne"] > *').count()).toBe(3);
    await bar(p, "write(START)");
    await p.waitForTimeout(150);
    still(await bar(p, `sync(${NO_PETS})`));
    expect(await p.locator('[aria-label="Par ligne"] > *').count()).toBe(3);
  });

  it("another month's are there at once, even as a write lands", async () => {
    const p = await open();
    still(await bar(p, `month(${LESS})`));
    const again = await open();
    still(await bar(again, `ownMonth(${NO_PETS})`));
  });

  it("choosing a line moves no part; a search resizes them (activity.pocket.filter)", async () => {
    const p = await open();
    still(await bar(p, `choose("sorties")`));
    const found = await bar(p, `search(${LESS})`);
    expect(widths(found, "courses").size).toBeGreaterThan(8);
  });

  it("play nothing when the page is hidden and shown again", async () => {
    const p = await open();
    await bar(p, `write(${NO_PETS})`);
    await bar(p, "write(START)");
    await p.waitForTimeout(150);
    await p.evaluate("hide(true)");
    await p.waitForTimeout(50);
    still(await bar(p, "hide(false)"));
  });

  it("a redraw, or a sync that changes nothing, cuts nothing midway", async () => {
    for (const act of ["again()", `sync(${LESS})`]) {
      const p = await open();
      await bar(p, `write(${LESS})`, 90);
      // The write is no longer the change landing now.
      await p.waitForTimeout(120);
      const rest = await bar(p, act);
      expect(widths(rest, "courses").size, act).toBeGreaterThan(5);
    }
  });

  it("reduced motion: the final lengths at once", async () => {
    const p = await open(true);
    still(await bar(p, `write(${NO_PETS})`));
    still(await bar(p, "write(START)"));
  });
});
