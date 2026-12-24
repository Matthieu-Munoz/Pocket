// The real Plan screen in Chromium, for the browser tests beside it: opened
// at a URL, at rest, and what plays once something is done to it.
import { readdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import { afterAll, afterEach, beforeAll, vi } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "../system/browser-harness.testing";

const entry = `
  import { Activity, createElement as h, useEffect, useState } from "react";
  import { createRoot } from "react-dom/client";
  import { flushSync } from "react-dom";
  const root = createRoot(document.getElementById("root"));
  root.render(h("p", null, "…"));
  window.start = async () => {
    const [{ PlanRoute }, { SnackbarProvider }, { LeaveGuardProvider }, world, { addressParams }] =
      await Promise.all([
        import("@/app/(app)/plan/plan-route"),
        import("@/ui/system/snackbar"),
        import("@/ui/pocket/leave-guard"),
        import("@/ui/plan/plan-world.testing"),
        import("@/ui/pocket/address"),
      ]);
    const params = () => Object.fromEntries(addressParams(location.search, location.hash));
    window.sync = (command) => flushSync(() => world.sync(command));
    window.world = world;
    // The router's own links (the harness has plain ones).
    addEventListener("click", (event) => {
      const link = event.target.closest?.("a[href]");
      if (!link || event.defaultPrevented) return;
      event.preventDefault();
      world.useRouter().push(link.getAttribute("href"));
    });
    function App() {
      const [at, setAt] = useState(params);
      const [hidden, hide] = useState(false);
      useEffect(() => world.onNavigation(() => setAt(params())), []);
      window.hide = (value) => flushSync(() => hide(value));
      return h(SnackbarProvider, null, h(LeaveGuardProvider, null,
        h("main", { id: "contenu", style: { paddingBottom: innerWidth < 600 ? 112 : 0 } },
          h(Activity, { mode: hidden ? "hidden" : "visible" },
            h(PlanRoute, { params: at })))));
    }
    root.render(h(App));
  };
`;

const web = new URL("../../../", import.meta.url);
const sources = ["src/ui", "src/app/(app)/plan"].flatMap((dir) =>
  readdirSync(new URL(`${dir}/`, web), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test/.test(file))
    .map((file) => `${dir}/${file}`),
);

vi.setConfig({ testTimeout: 60_000 });

let harness: BrowserHarness;
export let page: Page;
/** In a test file: its own server, a page per test. */
export function planTests(name: string) {
  beforeAll(async () => {
    harness = await browserHarness({ name, entry, sources });
  }, 120_000);
  afterAll(() => harness?.close());
  afterEach(() => page?.close());
}

const stub = 'export * from "/src/ui/plan/plan-world.testing.tsx"';

/** Plan at `query`, at rest, with motion unless `reduced`. */
export async function plan(query: string, width: number, reduced = false) {
  page = await harness.open("boot", width);
  const css = await page.evaluate(
    () => [...document.head.querySelectorAll("style")].at(-1)?.textContent,
  );
  for (const module of [
    /next\/navigation/,
    /ui\/plan\/(local-data\.tsx|use-send\.ts)/,
  ])
    await page.route(module, (route) =>
      route.fulfill({ contentType: "text/javascript", body: stub }),
    );
  await page.goto(new URL(`/harness?${query}`, page.url()).href);
  await page.addStyleTag({
    content: `@layer theme, base, components, utilities;\n${css}`,
  });
  await page.emulateMedia({
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  await page.evaluate(() => (window as never as { start(): void }).start());
  await page
    .locator("[data-plan-list], [data-plan-archives]")
    .first()
    .waitFor();
  await page.waitForTimeout(700);
}

export type Play = {
  on: string;
  id: string;
  ms: number;
  props: string;
  from: string;
};

/**
 * Runs `act` in the page, then says what plays once it has rendered. The line
 * editor takes about 50 ms to draw, more on a busy machine: with `until`, waits
 * for something to move on an element of that class, and counts it even if it
 * has ended since.
 */
export function plays(act: string, wait = 40, until = ""): Promise<Play[]> {
  return page.evaluate(
    async ({ act, wait, until }) => {
      const { animate } = Element.prototype;
      const started: Animation[] = [];
      const moved = () =>
        started.some((play) =>
          (
            (play.effect as KeyframeEffect).target as HTMLElement
          ).className.includes(until),
        );
      if (until)
        Element.prototype.animate = function (...how) {
          const play = animate.apply(this, how);
          started.push(play);
          return play;
        };
      try {
        new Function(`return (${act})`)();
        await new Promise((done) => setTimeout(done, wait));
        const late = performance.now() + 10_000;
        while (until && !moved() && performance.now() < late)
          await new Promise((done) => setTimeout(done, 4));
      } finally {
        Element.prototype.animate = animate;
      }
      const all = new Set([
        ...document.getAnimations(),
        ...started.filter((play) => play.playState !== "idle"),
      ]);
      return [...all].map((play) => {
        const effect = play.effect as KeyframeEffect;
        const el = effect.target as HTMLElement;
        const frames = effect.getKeyframes();
        const name =
          el.getAttribute("aria-label") ??
          el.closest("[aria-label]")?.getAttribute("aria-label") ??
          "";
        return {
          on: `${el.tagName}.${el.className} «${name}»`,
          id:
            play.id ||
            (play as CSSTransition).transitionProperty ||
            (play as CSSAnimation).animationName ||
            "",
          ms: Number(effect.getComputedTiming().duration),
          props: Object.keys(frames[0] ?? {})
            .filter((k) => !/offset|easing|composite/i.test(k))
            .join(),
          from: JSON.stringify(frames[0]),
        };
      });
    },
    { act, wait, until },
  );
}
export const click = (selector: string, text = "") =>
  `[...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => el.textContent.includes(${JSON.stringify(text)}) && el.checkVisibility()).click()`;

export const own = (command: string) => `world.useRun()(${command})`;
export const line = (type: string, name: string, body = "undefined") =>
  `{ type: "line.${type}", id: world.idOf("${name}"), body: ${body} }`;
export const LATER = '[aria-label="Mois suivant"]';
export const slides = (all: Play[]) =>
  all.filter((p) => p.props.includes("translate")).map((p) => p.from);
export const on = (all: Play[], what: string) =>
  all.filter((p) => p.on.includes(what));
export const list = "pb-8";
export const pane = "large:sticky";
export const rest = (ms = 700) => page.waitForTimeout(ms);

// ---- a line's editor ----

/** Opens a line of the list, at rest. */
export async function open(name: string) {
  await page.evaluate(click("[role=option]", name));
  await rest();
}
/** The amount's field, in the open pane. */
export const amount = () => page.locator("[data-plan-detail] input").first();
export const save = () =>
  page.locator("[data-plan-detail] button[type=submit]:visible").first();
/** _Abandonner les modifications ?_, up. */
export const asks = () =>
  page.locator("dialog[open]:not([inert])", { hasText: "Abandonner les" });
export const focused = () =>
  page.evaluate(() => {
    const el = document.activeElement;
    return el === document.body || !el
      ? "page"
      : (el.getAttribute("aria-label") ?? el.textContent ?? "");
  });
/** What the store holds for a line. */
export const stored = (name: string) =>
  page.evaluate(`world.lineOf(${JSON.stringify(name)})`) as Promise<{
    amount: number;
    groupId: string;
  }>;
