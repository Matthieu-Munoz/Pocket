// Plan's motion on the real screen, in Chromium: what moves, what fades and
// what stays still, for the person's own change, a sync's, Back and reduced
// motion (the shared helpers' own tests are in ui/system).
import { readdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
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
    const [{ PlanRoute }, { SnackbarProvider }, { LeaveGuardProvider }, world] =
      await Promise.all([
        import("@/app/(app)/plan/plan-route"),
        import("@/ui/system/snackbar"),
        import("@/ui/pocket/leave-guard"),
        import("@/ui/plan/plan-world.testing"),
      ]);
    const params = () => Object.fromEntries(new URLSearchParams(location.search));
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
        h("main", { id: "contenu" },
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
let page: Page;
beforeAll(async () => {
  harness = await browserHarness({ name: "plan-motion", entry, sources });
}, 120_000);
afterAll(() => harness?.close());
afterEach(() => page?.close());

const stub = 'export * from "/src/ui/plan/plan-world.testing.tsx"';

/** Plan at `query`, at rest, with motion unless `reduced`. */
async function plan(query: string, width: number, reduced = false) {
  page = await harness.open("boot", width);
  const css = await page.evaluate(
    () => [...document.head.querySelectorAll("style")].at(-1)?.textContent,
  );
  for (const module of [/next\/navigation/, /ui\/plan\/local-data\.tsx/])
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

type Play = { on: string; id: string; ms: number; props: string; from: string };

/** Runs `act` in the page, then says what plays once it has rendered. */
function plays(act: string, wait = 40): Promise<Play[]> {
  return page.evaluate(
    async ({ act, wait }) => {
      new Function(`return (${act})`)();
      await new Promise((done) => setTimeout(done, wait));
      return document.getAnimations().map((play) => {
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
    { act, wait },
  );
}
const click = (selector: string, text = "") =>
  `[...document.querySelectorAll(${JSON.stringify(selector)})].find((el) => el.textContent.includes(${JSON.stringify(text)}) && el.checkVisibility()).click()`;

const own = (command: string) => `world.useRun()(${command})`;
const line = (type: string, name: string, body = "undefined") =>
  `{ type: "line.${type}", id: world.idOf("${name}"), body: ${body} }`;
const LATER = '[aria-label="Mois suivant"]';
const slides = (all: Play[]) =>
  all.filter((p) => p.props.includes("translate")).map((p) => p.from);
const on = (all: Play[], what: string) =>
  all.filter((p) => p.on.includes(what));
const list = "pb-8";
const pane = "large:sticky";
const rest = (ms = 700) => page.waitForTimeout(ms);

describe("the screen's own moves", () => {
  it("goes to a later month from the end, and Back plays nothing", async () => {
    await plan("month=2026-12", 1280);
    const next = await plays(click(LATER));
    expect(on(next, list).map((p) => p.props)).toEqual([
      "opacity",
      "translate",
    ]);
    expect(slides(next)[0]).toContain("calc(1 *");
    // The other pane shows another month's months: in place.
    expect(on(next, pane).map((p) => p.props)).toEqual(["opacity"]);
    // Another month's bars are at rest.
    expect(on(next, "plan-slice")).toEqual([]);
    expect(on(next, "m-bar")).toEqual([]);
    await rest();
    const back = await plays("history.back()", 80);
    expect(on(back, "SECTION")).toEqual([]);
    expect(on(back, "plan-slice")).toEqual([]);
  });

  it("on a phone a line comes from the end and the list back from the start", async () => {
    await plan("month=2026-12", 390);
    const opened = await plays(click("[role=option]", "Courses"));
    expect(slides(on(opened, pane))[0]).toContain("calc(1 *");
    await rest();
    const closed = await plays(
      click("[data-plan-detail] button", "arrow_back"),
    );
    expect(slides(on(closed, list))[0]).toContain("calc(-1 *");
    expect(
      await page.evaluate(() => document.activeElement?.textContent),
    ).toContain("Courses");
    await rest();
    // Back to the line, by the browser: nothing.
    expect(on(await plays("history.back()", 80), "SECTION")).toEqual([]);
  });

  it("reduced motion keeps the fade alone", async () => {
    await plan("month=2026-12", 390, true);
    const opened = await plays(click("[role=option]", "Courses"));
    expect(on(opened, pane).map((p) => p.props)).toEqual(["opacity"]);
    expect(slides(opened)).toEqual([]);
  });

  it("a line in the wide pane fades, the list still", async () => {
    await plan("month=2026-12", 1280);
    const opened = await plays(click("[role=option]", "Courses"));
    expect(on(opened, pane).map((p) => p.props)).toEqual(["opacity"]);
    expect(on(opened, list)).toEqual([]);
  });
});

describe("the figures", () => {
  it("an own change moves the split, the levels and the slip together", async () => {
    await plan("month=2026-12", 1280);
    const change = own(line("patch", "Loyer", "{ amount: 190000 }"));
    const all = await plays(change);
    const split = on(all, "plan-slice");
    expect(split.length).toBeGreaterThan(3);
    expect(new Set(split.map((p) => p.ms))).toEqual(new Set([450]));
    expect(on(all, "obj-level").every((p) => p.ms === 450)).toBe(true);
    const slip = on(all, "plan-slip");
    expect(slip.map((p) => [p.id, p.ms])).toEqual([
      ["grid-template-rows", 350],
    ]);
    await rest();
    const down = await plays(own(line("patch", "Loyer", "{ amount: 78000 }")));
    expect(on(down, "plan-slip").map((p) => [p.id, p.ms])).toEqual([
      ["grid-template-rows", 260],
    ]);
  });

  it("a sync's never moves", async () => {
    await plan("month=2026-12", 1280);
    const all = await plays(
      `sync(${line("patch", "Loyer", "{ amount: 190000 }")})`,
    );
    expect(all.length).toBeGreaterThan(0);
    expect(new Set(all.map((p) => p.props))).toEqual(new Set(["opacity", ""]));
    expect(on(all, "plan-slice")).toEqual([]);
  });

  it("reduced motion takes the new lengths at once", async () => {
    await plan("month=2026-12", 1280, true);
    const all = await plays(own(line("patch", "Loyer", "{ amount: 190000 }")));
    expect(all.filter((p) => /width|left|margin|rows/.test(p.id))).toEqual([]);
  });

  it("shown again after another page, the figures are at rest", async () => {
    await plan("month=2026-12", 1280);
    await plays(own(line("patch", "Loyer", "{ amount: 90000 }")));
    await page.evaluate("hide(true)");
    await rest(50);
    const all = await plays("hide(false)");
    expect(on(all, "plan-slice")).toEqual([]);
    expect(on(all, "SECTION")).toEqual([]);
    expect(all.filter((p) => p.id === "plan-mark")).toEqual([]);
  });
});

describe("the rows", () => {
  it("an own row closes, a sync's fades, two swap places", async () => {
    await plan("month=2026-12", 1280);
    const gone = await plays(own(line("delete", "Prêt auto")));
    expect(gone.map((p) => p.id)).toContain("row-close");
    await rest();
    const swapped = await plays('world.move("Téléphone", "Netflix")');
    expect(slides(swapped)).toHaveLength(2);
    await rest();
    const elsewhere = await plays(`sync(${line("delete", "Téléphone")})`);
    expect(elsewhere.map((p) => p.id)).toContain("row-out");
    expect(elsewhere.map((p) => p.id)).not.toContain("row-close");
  });

  it("a row that closes goes on when a line is chosen", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate(own(line("delete", "Prêt auto")));
    const all = await plays(click("[role=option]", "Électricité"), 30);
    expect(all.map((p) => p.id)).toContain("row-close");
  });

  it("the row's menu closes on its words once its line has left", async () => {
    await plan("month=2026-12", 1280);
    await page
      .getByRole("option", { name: /^Netflix/ })
      .click({ button: "right" });
    const menu = page.getByRole("menu", {
      name: "Plus d’actions pour Netflix",
    });
    await menu.waitFor();
    await page.evaluate(own(line("delete", "Netflix")));
    expect(await menu.getByRole("menuitem").count()).toBeGreaterThan(3);
  });
});

describe("the dialogs a press needs", () => {
  it("arrive with their menu, or say so and try again", async () => {
    await plan("month=2026-12", 1280);
    let offline = true;
    await page.route(/ui\/plan\/move-sheet/, (route) =>
      offline ? route.abort() : route.continue(),
    );
    await page.getByRole("option", { name: /^Courses/ }).click({
      button: "right",
    });
    await page.getByRole("menuitem", { name: /Prendre sur/ }).click();
    const retry = page.getByRole("button", { name: "Réessayer" });
    await retry.waitFor();
    offline = false;
    // Chromium keeps a failed module for the document: Next's own loader
    // fetches a chunk again, so only the question asked again is seen here.
    await retry.click();
    await retry.waitFor();
  });

  it("open once their menu was", async () => {
    await plan("month=2026-12", 1280);
    await page.getByRole("option", { name: /^Courses/ }).click({
      button: "right",
    });
    await page.getByRole("menuitem", { name: /Prendre sur/ }).click();
    const sheet = page.getByRole("dialog");
    await sheet.waitFor();
    await rest(500);
    const all = await plays(click("dialog button", "Annuler"), 20);
    expect(all.filter((p) => p.on.startsWith("DIALOG"))).not.toEqual([]);
    await rest();
    expect(await sheet.count()).toBe(0);
  });
});

describe("the archives", () => {
  it("a line taken out closes its row and leaves the focus on the next", async () => {
    await plan("month=2026-12", 390);
    for (const name of ["Coiffeur", "Animaux"])
      await page.evaluate(`sync(${line("archive", name)})`);
    const opened = await plays('world.useRouter().push("/plan?archived=1")');
    expect(slides(opened)[0]).toContain("calc(1 *");
    await rest();
    const out = page.getByRole("button", { name: /^Désarchiver/ });
    expect(await out.count()).toBeGreaterThanOrEqual(2);
    const left = (await out.count()) - 1;
    await out.first().focus();
    await page.keyboard.press("Enter");
    const all = await plays("0", 10);
    expect(all.map((p) => p.id)).toContain("row-close");
    await rest();
    expect(await out.count()).toBe(left);
    expect(
      await page.evaluate(() =>
        document.activeElement?.getAttribute("aria-label"),
      ),
    ).toMatch(/^Désarchiver/);
  });
});

describe("a folded group", () => {
  it("opens its lines, then the page brings them above the dock", async () => {
    await plan("month=2026-12", 390);
    await page.evaluate('world.copies("Cadeaux", 6)');
    await rest();
    const cadeaux = page.locator('button[aria-expanded="false"]', {
      hasText: "Cadeaux",
    });
    await cadeaux.evaluate((el) => {
      const { bottom } = el.getBoundingClientRect();
      scrollBy(0, bottom - innerHeight + 20);
    });
    await rest(100);
    const from = await page.evaluate(() => scrollY);
    await cadeaux.click();
    const opened = await plays("0", 10);
    expect(on(opened, "obj-panel").map((p) => p.id)).toContain(
      "grid-template-rows",
    );
    await rest(1200);
    expect(await page.evaluate(() => scrollY)).toBeGreaterThan(from);
    // A sync's removal in a folded group draws nothing over the others.
    await page.locator('button[aria-expanded="true"]').first().click();
    await rest();
    const gone = await plays(`sync(${line("delete", "Cadeaux 1")})`);
    expect(gone.filter((p) => p.id === "row-out")).toEqual([]);
  });
});

describe("a line's editor", () => {
  it("its fields open and close with what they depend on", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate(click("[role=option]", "Courses"));
    await rest();
    await page.getByLabel("Quand", { exact: true }).selectOption("yearly");
    const rows = (await plays("0", 10)).filter(
      (p) => p.id === "grid-template-rows",
    );
    expect(rows.map((p) => p.ms).sort()).toEqual(
      expect.arrayContaining([150, 193]),
    );
  });

  it("asks before it goes, and the question leaves with its motion", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate(click("[role=option]", "Courses"));
    await rest();
    await page.getByLabel("Quand", { exact: true }).selectOption("monthly");
    await page.evaluate(click("[role=option]", "Loyer"));
    const ask = page.getByRole("alertdialog");
    await ask.waitFor();
    await rest(400);
    const all = await plays(click("dialog button", "Abandonner"), 20);
    expect(all.filter((p) => /DIALOG|pocket-dialog/.test(p.on))).not.toEqual(
      [],
    );
    await rest();
    expect(await ask.count()).toBe(0);
    expect(
      await page.locator("[data-plan-detail] h2").first().textContent(),
    ).toContain("Loyer");
  });

  it("keeps its place and its form's focus when its line is saved", async () => {
    await plan("month=2026-12", 1280);
    await page.evaluate(click("[role=option]", "Courses"));
    await rest();
    const same = await page.evaluateHandle(() =>
      document.querySelector("[data-plan-detail] form"),
    );
    await plays(own(line("patch", "Courses", "{ amount: 4000 }")));
    expect(await same.evaluate((form) => form?.isConnected ?? false)).toBe(
      true,
    );
    expect(
      await page.locator("[data-plan-detail] input").first().inputValue(),
    ).toContain("40");
  });
});
