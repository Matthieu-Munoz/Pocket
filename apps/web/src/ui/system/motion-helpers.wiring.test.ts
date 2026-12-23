// The shared motion helpers in Chromium with the app's CSS, read frame by
// frame (the motion round, M1 to M14): each test fails if the helper stops
// moving, moves under reduced motion, or leaves something behind.
import type { Page } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type BrowserHarness, browserHarness } from "./browser-harness.testing";

const entry = `
  import { createElement as h, useLayoutEffect, useRef, useState } from "react";
  import { createRoot } from "react-dom/client";
  import { flushSync } from "react-dom";
  import { ownChange } from "@/ui/pocket/own-change";
  import { ObjectSheet } from "@/ui/objects/sheet";
  import { BarFill } from "@/ui/system/bar-fill";
  import { Chip } from "@/ui/system/chip";
  import { Dialog, useShortDialog } from "@/ui/system/dialog";
  import { BackToNowAccessory, BackToNowButton } from "@/ui/bars/back-to-now";
  import { Chevron, Disclosure, DisclosurePanel } from "@/ui/system/disclosure";
  import { Reveal } from "@/ui/system/reveal";
  import { RowFades } from "@/ui/system/row-fades";
  import { SegmentedButtons } from "@/ui/system/segmented-buttons";
  import { TextField } from "@/ui/system/text-field";
  import { useBarHold } from "@/ui/system/use-bar-hold";
  import { sharedAxis } from "@/ui/system/shared-axis";

  const set = (name, fn) => { window[name] = (v) => flushSync(() => fn(v)); };
  const button = (id, onClick) => h("button", { type: "button", id, onClick }, id);

  function Form({ of }) {
    const [text, setText] = useState(of);
    return h("input", { id: "field", value: text, onChange: (e) => setText(e.target.value) });
  }
  // The owner's one state is both "open" and "what is shown" (WF4).
  function Sheets() {
    const [on, setOn] = useState(null);
    const [ask, setAsk] = useState(false);
    set("show", setOn);
    set("leave", () => { setOn(null); setAsk(false); });
    set("ask", setAsk);
    const Box = new URLSearchParams(location.search).get("box") === "dialog" ? Dialog : ObjectSheet;
    return h("div", null,
      button("opener", () => setOn("Loyer")),
      h("output", { id: "owner" }, String(on)),
      h(Box, { open: on !== null, onClose: () => setOn(null), title: on ?? "" },
        on ? h("div", null, h("p", { id: "body", style: { height: 300 } }, "Corps " + on), h(Form, { of: on }),
          h(Dialog, { open: ask, onClose: () => setAsk(false), title: "Abandonner" }, "Question")) : null));
  }
  function Reveals() {
    const [error, setError] = useState(null);
    const [help, setHelp] = useState(undefined);
    set("error", setError);
    set("help", setHelp);
    return h("div", null,
      h(Reveal, { show: true }, h("p", { id: "there" }, "Déjà là")),
      h("div", { id: "live", "aria-live": "polite" }, h(Reveal, { show: Boolean(error) }, h("p", { id: "said", style: { height: 40 } }, error))),
      h("p", { id: "under" }, "Dessous"),
      h(TextField, { label: "Nom", value: "", onChange() {}, supportingText: help, errorText: error }));
  }
  function Opens() {
    const [open, setOpen] = useState(false);
    set("open", setOpen);
    return h("div", null,
      h(DisclosurePanel, { id: "panel", open }, h("div", { style: { height: 200 } }, "Panneau")),
      h(Disclosure, { id: "details", summary: ["Détail", h(Chevron, { key: "c" })] }, h("div", { style: { height: 200 } }, "Lignes")));
  }
  function Bars() {
    const [level, setLevel] = useState(0);
    const [scope, setScope] = useState("a");
    set("sync", setLevel);
    set("choose", ([s, l]) => { setScope(s); setLevel(l); });
    window.write = (v) => ownChange(async () => flushSync(() => setLevel(v)));
    return h("div", { style: { position: "relative", width: 200, height: 40, "--fill": "blue", "--slant": "8px" } },
      h(BarFill, { id: "fill", scope, className: "obj-level", "data-some": level > 0 || undefined, style: { inlineSize: level + "%" } }),
      h(BarFill, { id: "stripes", scope, className: "obj-hatch", "data-off": level < 100 || undefined }));
  }
  function Rows() {
    const [rows, setRows] = useState(["a", "b", "c"]);
    set("sync", setRows);
    window.write = (v) => ownChange(async () => flushSync(() => setRows(v)));
    return h(RowFades, { scope: "x", rows: "li", own: true },
      h("ul", { id: "list", style: { display: "grid", gap: 10 } },
        rows.map((r) => h("li", { key: r, id: "row-" + r, style: { height: 50, padding: 5 } }, r))),
      h("p", { id: "under" }, "Dessous"));
  }
  function Axis() {
    const ref = useRef(null);
    window.play = (from, back) => { window.stop = sharedAxis(ref.current, from, back); };
    return h("div", { ref, id: "content" }, "Mois");
  }
  function Segments() {
    const [value, setValue] = useState("a");
    return h("div", { style: { width: 360 } }, h(SegmentedButtons, { label: "Vue", value, onChange: setValue,
      options: [{ value: "a", label: "Une" }, { value: "b", label: "Deux" }, { value: "c", label: "Trois" }] }));
  }
  function Chips() {
    const [on, setOn] = useState(false);
    return h("div", null, h(Chip, { selected: on, onClick: () => setOn(!on) }, "Courses"), h("span", { id: "beside" }, "x"));
  }
  function Hold() {
    const [open, setOpen] = useState(null);
    const { list, still, press } = useBarHold(open);
    return h("div", null, h("div", { style: { height: 600 } }),
      h("ul", { ref: list }, ["2026-11", "2026-12"].map((id) => h("li", { key: id, "data-bar": id },
        button("b" + id, () => { press(id); setOpen(open === id ? null : id); }),
        h(DisclosurePanel, { open: open === id, still: still === id }, h("div", { style: { height: 300 } }, id))))),
      h("div", { style: { height: 1500 } }));
  }
  // Add's two steps on a phone: the one that leaves lies over the other.
  function Steps() {
    const [[step, leaving], go] = useState(["amount", null]);
    const ref = useRef(null);
    const short = useShortDialog(ref, true);
    set("go", (to) => go([to, step]));
    set("gone", () => go([step, null]));
    useLayoutEffect(() => ref.current.showModal(), []);
    const pane = (name) => (step === name || leaving === name) && h("div", { key: name, id: name,
      "data-out": leaving === name || undefined,
      style: { display: "flex", flexDirection: "column", flex: "1 1 0", minHeight: 0, ...(leaving === name && { position: "absolute", inset: 0 }) } },
      h("div", { "data-scroller": "", style: { flex: "1 1 0", minHeight: 0, overflow: "auto" } }, h("p", { style: { height: name === "amount" ? 60 : 900, margin: 0 } }, name)),
      h("footer", { style: { height: name === "amount" ? 312 : 72 } }, name));
    return h("dialog", { ref, id: "add", "data-short": short || undefined, style: { width: 390, height: "100dvh", maxHeight: "none", padding: 0, border: 0 } },
      h("div", { style: { display: "flex", flexDirection: "column", height: "100%" } },
        h("div", { style: { position: "relative", display: "flex", flexDirection: "column", flex: "1 1 0", minHeight: 0 } }, pane("amount"), pane("what"))));
  }
  // Accueil's month, in the address: Back is the browser's.
  function Months() {
    const at = () => new URLSearchParams(location.search).get("month") ?? "2026-12";
    const [month, setMonth] = useState(at);
    useLayoutEffect(() => { const back = () => flushSync(() => setMonth(at())); addEventListener("popstate", back); return () => removeEventListener("popstate", back); }, []);
    window.month = (m) => { history.pushState(null, "", "?mode=months&month=" + m); flushSync(() => setMonth(m)); };
    const nav = { month, current: "2026-12", today: "2026-12-10", rules: [{ fromMonth: "2026-07", startDay: 5 }], min: "2026-07", max: "2027-12", onChange() {} };
    return h("div", null, h("div", { style: { display: "flex" } }, h("p", null, month), h(BackToNowButton, { nav })), h(BackToNowAccessory, { nav }), h("div", { className: "pocket-snacks", id: "snacks" }, "Enregistré"));
  }
  const mode = new URLSearchParams(location.search).get("mode");
  const view = { sheets: Sheets, reveals: Reveals, opens: Opens, bars: Bars, rows: Rows, axis: Axis, segments: Segments, chips: Chips, hold: Hold, steps: Steps, months: Months }[mode];
  createRoot(document.getElementById("root")).render(h(view));
`;

let harness: BrowserHarness;
let page: Page | undefined;

beforeAll(async () => {
  harness = await browserHarness({
    name: "motion-helpers",
    entry,
    sources: [
      "src/ui/objects/sheet.tsx",
      "src/ui/bars/back-to-now.tsx",
      ...[
        ...["bar-fill", "button", "chip", "dialog", "disclosure"],
        ...["field-frame", "icon", "icon-button", "reveal", "row-fades"],
        ...["segmented-buttons", "text-field", "tooltip"],
      ].map((f) => `src/ui/system/${f}.tsx`),
    ],
  });
}, 120_000);

afterAll(async () => {
  await page?.close();
  await harness?.close();
});

async function at(mode: string, { width = 390, reduced = false } = {}) {
  await page?.close();
  page = await harness.open(`mode=${mode}`, width);
  await page.emulateMedia({
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  return page;
}

type Frame = Record<string, string | number | null> & { t: number };

/**
 * Runs `act` in the page, holds every animation it started and reads `props`
 * of `selector` (a `::part` after it; `height`, `width` and `top` measured)
 * each 15ms of their clock for `ms`: the same on a busy machine. Then lets
 * them end and reads once more, unless `hold` leaves them there, midway.
 */
function watch(
  p: Page,
  act: string,
  selector: string,
  props: readonly string[],
  ms = 420,
  hold = false,
): Promise<Frame[]> {
  return p.evaluate(
    async ({ act, selector, props, ms, hold }) => {
      const [path = "", part] = selector.split("::");
      const frames: Frame[] = [];
      const read = (t: number) => {
        const el = document.querySelector(path);
        const frame: Frame = { t };
        for (const prop of props) {
          if (!el) frame[prop] = null;
          else if (prop === "height" || prop === "top" || prop === "width")
            frame[prop] = el.getBoundingClientRect()[prop];
          else
            frame[prop] = getComputedStyle(
              el,
              part && `::${part}`,
            ).getPropertyValue(prop);
        }
        frames.push(frame);
      };
      new Function(`return (${act})`)();
      // A click renders in a microtask.
      await new Promise((done) => queueMicrotask(() => done(null)));
      const plays = [
        ...new Set([
          ...document.getAnimations(),
          ...(document.querySelector(path)?.getAnimations({ subtree: true }) ??
            []),
        ]),
      ];
      for (const play of plays) play.pause();
      for (let t = 0; t <= ms; t += 15) {
        for (const play of plays) play.currentTime = t;
        read(t);
      }
      if (!hold) {
        for (const play of plays) play.finish();
        await new Promise((done) => setTimeout(done, 60));
        read(ms + 1);
      }
      return frames;
    },
    { act, selector, props: [...props], ms, hold },
  );
}

const num = (v: unknown) => Number.parseFloat(String(v ?? "NaN"));
const values = (frames: Frame[], prop: string) => frames.map((f) => f[prop]);
/** Whether `prop` was seen strictly between its two ends. */
const between = (frames: Frame[], prop: string, a: number, b: number) =>
  frames.some((f) => {
    const v = num(f[prop]);
    return v > Math.min(a, b) + 0.01 && v < Math.max(a, b) - 0.01;
  });
/** The vertical part of a `translate`, in % or px. */
const shift = (f: Frame) => {
  const [, y] = String(f.translate).split(" ");
  return num(y ?? 0);
};

describe("a sheet slides up, and down again (WF1, WF2, WA1)", () => {
  it("a phone's comes from under the bottom edge on standard-spatial-slow", async () => {
    const p = await at("sheets");
    const up = await watch(p, `show("Loyer")`, "dialog", [
      "translate",
      "scale",
      "opacity",
    ]);
    const y = up.map(shift);
    expect(Math.max(...y)).toBeGreaterThan(50);
    expect(y.at(-1)).toBe(0);
    // A real slide, and no centred scale under it.
    expect(y.filter((v) => v > 0 && v < 100).length).toBeGreaterThan(5);
    expect(new Set(values(up, "scale"))).toEqual(new Set(["1"]));
    const moved = up.findLast((f) => shift(f) > 0.5)?.t ?? 0;
    expect(moved).toBeGreaterThan(130);
    expect(moved).toBeLessThan(340);
  });

  it("goes down on exit, its scrim fading, and is gone by 150ms or so", async () => {
    const p = await at("sheets");
    await watch(p, `show("Loyer")`, "dialog", ["opacity"]);
    const down = await watch(p, "leave()", "dialog", [
      "translate",
      "display",
      "opacity",
    ]);
    const y = down.filter((f) => f.display !== "none").map(shift);
    expect(y.filter((v) => v > 0 && v < 100).length).toBeGreaterThan(2);
    const gone = down.find((f) => f.display === "none")?.t ?? 9999;
    expect(gone).toBe(150);
  });

  it("the scrim fades both ways", async () => {
    const p = await at("sheets");
    const inn = await watch(p, `show("Loyer")`, "dialog::backdrop", [
      "opacity",
    ]);
    expect(between(inn, "opacity", 0, 1)).toBe(true);
    expect(num(inn.at(-1)?.opacity)).toBe(1);
    const out = await watch(p, "leave()", "dialog::backdrop", ["opacity"], 120);
    expect(between(out, "opacity", 0, 1)).toBe(true);
  });

  it("from medium it scales and fades, and scales back out", async () => {
    const p = await at("sheets", { width: 900 });
    const inn = await watch(p, `show("Loyer")`, "dialog", [
      "scale",
      "translate",
    ]);
    expect(between(inn, "scale", 0.96, 1)).toBe(true);
    expect(inn.every((f) => shift(f) === 0)).toBe(true);
    const out = await watch(p, "leave()", "dialog", ["scale"], 120);
    expect(between(out, "scale", 0.96, 1)).toBe(true);
  });

  it("reduced motion: it fades and never moves, both ways", async () => {
    for (const width of [390, 900]) {
      const p = await at("sheets", { width, reduced: true });
      const props = ["translate", "scale", "opacity"];
      const inn = await watch(p, `show("Loyer")`, "dialog", props);
      const out = await watch(p, "leave()", "dialog", props, 120);
      expect(between(inn, "opacity", 0, 1)).toBe(true);
      expect(between(out, "opacity", 0, 1)).toBe(true);
      for (const f of [...inn, ...out])
        expect([f.translate, f.scale]).toEqual(["none", "none"]);
    }
  });

  it("closed while it opens, a dialog fades on from its scale (WF9)", async () => {
    const p = await at("sheets&box=dialog", { width: 900 });
    await watch(p, `show("Loyer")`, "dialog", ["scale"], 45, true);
    const out = await watch(p, "leave()", "dialog", ["scale", "display"], 120);
    const first = num(out[0]?.scale);
    expect(first).toBeLessThan(1);
    expect(first).toBeGreaterThan(0.95);
  });
});

describe.each(["sheet", "dialog"])(
  "what a %s shows until it has left (WF3, WF4)",
  (box) => {
    /** An exit long enough to look at, on any machine. */
    const slow = async () => {
      const p = await at(`sheets&box=${box}`);
      await p.addStyleTag({ content: ":root { --duration-exit: 1.5s }" });
      return p;
    };
    const words = () =>
      page?.evaluate(() => ({
        title: document.querySelector("dialog :is(h1, h2)")?.textContent,
        body: document.querySelector("#body")?.textContent,
        inert: document.querySelector("dialog")?.inert,
        open: document.querySelector("dialog")?.open,
        focus: document.activeElement?.id,
        owner: document.querySelector("#owner")?.textContent,
      }));

    it("keeps its title and form, inert, the focus already back; then empties", async () => {
      const p = await slow();
      await p.locator("#opener").click();
      await p.locator("#field").fill("Autre");
      await p.waitForTimeout(400);
      await p.keyboard.press("Escape");
      await p.waitForTimeout(30);
      expect(await words()).toEqual({
        title: "Loyer",
        body: "Corps Loyer",
        inert: true,
        open: false,
        focus: "opener",
        owner: "null",
      });
      await expect
        .poll(async () => (await words())?.body, { timeout: 5_000 })
        .toBeUndefined();
      expect((await words())?.inert).toBe(false);
    });

    it("opened again before it has left, a form starts again", async () => {
      const p = await slow();
      await p.locator("#opener").click();
      await p.locator("#field").fill("Autre");
      await p.evaluate(async () => {
        const w = window as unknown as Record<string, (v?: unknown) => void>;
        w.leave?.();
        await new Promise(requestAnimationFrame);
        w.show?.("Loyer");
      });
      expect(await p.locator("#field").inputValue()).toBe("Loyer");
      expect((await words())?.open).toBe(true);
      expect((await words())?.inert).toBe(false);
    });

    it("a question over it leaves with it", async () => {
      const p = await slow();
      await p.locator("#opener").click();
      await p.evaluate(() =>
        (window as unknown as { ask(v: boolean): void }).ask(true),
      );
      await p.waitForTimeout(350);
      await p.evaluate(() => (window as unknown as { leave(): void }).leave());
      expect(
        await p.evaluate(
          () => document.querySelectorAll("dialog[open]").length,
        ),
      ).toBe(0);
      expect((await words())?.focus).toBe("opener");
    });
  },
);

describe("Reveal (WF5, WF8)", () => {
  it("opens its height and fades in, in its live region; at rest when there from the start", async () => {
    const p = await at("reveals");
    expect(
      await p.evaluate(
        () =>
          document
            .querySelector("#there")
            ?.parentElement?.parentElement?.getAnimations().length,
      ),
    ).toBe(0);
    const y = await p.evaluate(
      () => document.querySelector("#under")?.getBoundingClientRect().top ?? 0,
    );
    const inn = await watch(p, `error("Indique un nom")`, "#under", ["top"]);
    expect(between(inn, "top", y, y + 40)).toBe(true);
    expect(num(inn.at(-1)?.top)).toBeCloseTo(y + 40, 0);
    expect(await p.locator("#live").textContent()).toBe("Indique un nom");
  });

  it("leaves within the exit, its words kept, then is out of the page", async () => {
    const p = await at("reveals");
    await watch(p, `error("Indique un nom")`, "#under", ["top"]);
    const out = await watch(p, "error(null)", "#live > div", [
      "height",
      "opacity",
    ]);
    expect(between(out, "height", 0, 40)).toBe(true);
    expect(num(out.find((f) => f.t === 150)?.height)).toBeCloseTo(0, 0);
    expect(await p.locator("#live").innerHTML()).toBe("");
  });

  it("reduced motion: the fade alone", async () => {
    const p = await at("reveals", { reduced: true });
    const inn = await watch(p, `error("Indique un nom")`, "#live > div", [
      "height",
      "opacity",
    ]);
    expect(new Set(values(inn, "height"))).toEqual(new Set([40]));
    expect(between(inn, "opacity", 0, 1)).toBe(true);
    const out = await watch(p, "error(null)", "#live > div", [
      "height",
      "opacity",
    ]);
    expect(new Set(values(out, "height"))).toEqual(new Set([40, null]));
    expect(between(out, "opacity", 0, 1)).toBe(true);
  });

  it("a field's error fades in where its helper line was", async () => {
    const p = await at("reveals");
    await watch(p, `help("Facultatif")`, "#under", ["top"], 250);
    const swap = await watch(
      p,
      `error("Indique un nom")`,
      "[id$=-support] > span",
      ["opacity"],
      120,
    );
    expect(num(swap[0]?.opacity)).toBeLessThan(0.5);
    expect(await p.locator("[id$=-support]").textContent()).toBe(
      "Indique un nom",
    );
  });
});

describe("Disclosure (WF7, WF17, WA9)", () => {
  it("a panel opens its height and closes on exit", async () => {
    const p = await at("opens");
    const inn = await watch(p, "open(true)", "#panel", ["height"]);
    expect(between(inn, "height", 0, 200)).toBe(true);
    expect(num(inn.at(-1)?.height)).toBeCloseTo(200, 0);
    const out = await watch(p, "open(false)", "#panel", ["height"]);
    expect(between(out, "height", 0, 200)).toBe(true);
    expect(out.find((f) => num(f.height) < 0.5)?.t).toBeLessThanOrEqual(150);
  });

  // Its content is a pseudo-element, whose transitions no script can hold:
  // slowed down, and looked at as they run.
  it("a details opens its height and closes on exit", async () => {
    const p = await at("opens");
    await p.addStyleTag({
      content:
        ":root { --duration-standard-spatial-default: 1.5s; --duration-exit: 1.4s }",
    });
    const slow = { timeout: 8_000 };
    const height = () =>
      p.evaluate(
        () => document.querySelector<HTMLElement>("#details")?.offsetHeight,
      );
    const midway = async () => {
      const h = (await height()) ?? 0;
      return h > 55 && h < 245;
    };
    await p.locator("summary").click();
    await expect.poll(midway, slow).toBe(true);
    await expect.poll(height, slow).toBe(250);
    await p.locator("summary").click();
    await expect.poll(midway, slow).toBe(true);
    await expect.poll(height, slow).toBe(50);
    expect(
      await p.evaluate(() => {
        const details = document.querySelector("#details") as Element;
        const { transitionProperty, transitionDuration } = getComputedStyle(
          details,
          "::details-content",
        );
        const at = transitionProperty.split(", ").indexOf("grid-template-rows");
        return transitionDuration.split(", ")[at];
      }),
    ).toBe("1.4s");
  });

  it("reduced motion: the height at once, the words fade in", async () => {
    const p = await at("opens", { reduced: true });
    const panel = await watch(p, "open(true)", "#panel", ["height"]);
    expect(new Set(values(panel, "height"))).toEqual(new Set([200]));
    const row = await watch(
      p,
      `document.querySelector("summary").click()`,
      "#details",
      ["height"],
    );
    expect(row.slice(1).every((f) => f.height === 250)).toBe(true);
  });

  it("the chevron turns over", async () => {
    const p = await at("opens");
    const turn = await watch(
      p,
      `document.querySelector("summary").click()`,
      ".m-chevron",
      ["rotate"],
    );
    expect(turn.at(-1)?.rotate).toBe("180deg");
    expect(turn.some((f) => num(f.rotate) > 5 && num(f.rotate) < 175)).toBe(
      true,
    );
  });
});

describe("BarFill (M12, M3, WA20, WA21)", () => {
  it("the first euro moves from zero on the person's write; at rest on arrival", async () => {
    const p = await at("bars");
    expect(await p.evaluate(() => document.getAnimations().length)).toBe(0);
    const inn = await watch(p, "write(60)", "#fill", ["width"]);
    expect(between(inn, "width", 0, 120)).toBe(true);
    expect(num(inn.at(-1)?.width)).toBeCloseTo(120, 0);
  });

  it("a sync takes its length at once and cross-fades", async () => {
    const p = await at("bars");
    await watch(p, "write(60)", "#fill", ["width"]);
    await p.waitForTimeout(150);
    const sync = await watch(p, "sync(20)", "#fill:not([data-row-out])", [
      "width",
      "opacity",
    ]);
    expect(
      values(sync, "width").every((w) => Math.abs(num(w) - 40) < 0.5),
    ).toBe(true);
    expect(between(sync, "opacity", 0, 1)).toBe(true);
    expect(await p.locator("[data-row-out]").count()).toBe(0);
  });

  it("another scope is the person's choice: it moves; the stripes grow", async () => {
    const p = await at("bars");
    const over = await watch(p, `choose(["b", 100])`, "#stripes", [
      "clip-path",
    ]);
    expect(over.at(-1)?.["clip-path"]).toBe("inset(0px)");
    expect(new Set(values(over, "clip-path")).size).toBeGreaterThan(5);
  });

  it("reduced motion: the final length at once", async () => {
    const p = await at("bars", { reduced: true });
    const inn = await watch(p, "write(60)", "#fill", ["width"]);
    expect(new Set(values(inn, "width"))).toEqual(new Set([120]));
  });
});

describe("RowFades own (M4, WA6, WA7)", () => {
  // Three rows of 50 and two gaps of 10.
  const FULL = 170;
  it("a row added opens its height, then fades in", async () => {
    const p = await at("rows");
    const inn = await watch(
      p,
      `write(["a", "n", "b", "c"])`,
      "#list",
      ["height"],
      500,
    );
    expect(num(inn[0]?.height)).toBeCloseTo(FULL, 0);
    expect(between(inn, "height", FULL, FULL + 60)).toBe(true);
    expect(num(inn.at(-1)?.height)).toBeCloseTo(FULL + 60, 0);
  });

  it("a row removed is held where it was, and closes within the exit", async () => {
    const p = await at("rows");
    const out = await watch(p, `write(["a", "c"])`, "#list", ["height"]);
    expect(num(out[0]?.height)).toBeCloseTo(FULL, 0);
    expect(between(out, "height", FULL - 60, FULL)).toBe(true);
    expect(
      out.find((f) => Math.abs(num(f.height) - (FULL - 60)) < 0.5)?.t,
    ).toBeLessThanOrEqual(150);
    await expect.poll(() => p.locator("#list > *").count()).toBe(2);
  });

  it("undone midway, it opens again from where it is", async () => {
    const p = await at("rows");
    await watch(p, `write(["a", "c"])`, "#list", ["height"], 90, true);
    const back = await watch(p, `write(["a", "b", "c"])`, "#list", ["height"]);
    const first = num(back[0]?.height);
    expect(first).toBeGreaterThan(FULL - 59);
    expect(first).toBeLessThan(FULL);
    // Never below where it turned back.
    expect(Math.min(...values(back, "height").map(num))).toBeGreaterThanOrEqual(
      first - 1,
    );
    expect(num(back.at(-1)?.height)).toBeCloseTo(FULL, 0);
    expect(await p.locator("#list > *").count()).toBe(3);
  });

  it("another device's rows cross-fade; the layout settles at once", async () => {
    const p = await at("rows");
    const sync = await watch(p, `sync(["a", "c", "d", "e"])`, "#list", [
      "height",
    ]);
    expect(
      new Set(values(sync, "height").map((h) => Math.round(num(h)))),
    ).toEqual(new Set([FULL + 60]));
  });

  it("reduced motion: its own rows fade only", async () => {
    const p = await at("rows", { reduced: true });
    const out = await watch(p, `write(["a", "c"])`, "#list", ["height"]);
    expect(
      new Set(values(out, "height").map((h) => Math.round(num(h)))),
    ).toEqual(new Set([FULL - 60]));
  });
});

describe("sharedAxis (WA3, WA15)", () => {
  const x = (f: Frame) => num(String(f.translate).split(" ")[0]);
  it.each([
    [1, 30],
    [-1, -30],
  ])("from %s: comes in 30px from its side and fades", async (from, px) => {
    const p = await at("axis");
    const play = await watch(p, `play(${from})`, "#content", [
      "translate",
      "opacity",
    ]);
    expect(x(play[0] as Frame)).toBeCloseTo(px, 0);
    expect(num(play[0]?.opacity)).toBeLessThan(0.1);
    expect(play.at(-1)).toMatchObject({ translate: "none", opacity: "1" });
  });
  it("in place, and under reduced motion: the fade alone", async () => {
    for (const [reduced, from] of [
      [false, 0],
      [true, 1],
    ] as const) {
      const p = await at("axis", { reduced });
      const play = await watch(p, `play(${from})`, "#content", [
        "translate",
        "opacity",
      ]);
      expect(new Set(values(play, "translate"))).toEqual(new Set(["none"]));
      expect(between(play, "opacity", 0, 1)).toBe(true);
    }
  });
  it("browser back plays nothing", async () => {
    const p = await at("axis");
    const play = await watch(
      p,
      "play(1, true)",
      "#content",
      ["translate", "opacity"],
      60,
    );
    expect(new Set(values(play, "opacity"))).toEqual(new Set(["1"]));
  });
});

describe("the selected segment's tint slides (M11)", () => {
  const look = (p: Page) =>
    p.evaluate(() => {
      const row = document.querySelector('[role="radiogroup"]') as HTMLElement;
      const mark = row.querySelector(".m-marker") as HTMLElement;
      const on = row.querySelector('[aria-checked="true"]') as HTMLElement;
      return {
        moving: row.hasAttribute("data-moving"),
        shown: getComputedStyle(mark).visibility,
        clip: getComputedStyle(mark).clipPath,
        fill: getComputedStyle(on).backgroundColor,
      };
    });
  it("from the old one to the new one, which has its own fill at rest", async () => {
    const p = await at("segments");
    const rest = await look(p);
    expect(rest).toMatchObject({ moving: false, shown: "hidden" });
    const frames = await watch(
      p,
      `document.querySelectorAll('[role=radio]')[2].click()`,
      ".m-marker",
      ["clip-path"],
      120,
      true,
    );
    expect(new Set(values(frames, "clip-path")).size).toBeGreaterThan(3);
    expect(await look(p)).toMatchObject({
      moving: true,
      shown: "visible",
      fill: "rgba(0, 0, 0, 0)",
    });
    await p.evaluate(() => {
      for (const play of document.getAnimations()) play.finish();
    });
    await expect.poll(async () => (await look(p)).moving).toBe(false);
    expect(await look(p)).toEqual({ ...rest, clip: "none" });
  });
  it("reduced motion: the marker stays out and the fills cross-fade", async () => {
    const p = await at("segments", { reduced: true });
    const frames = await watch(
      p,
      `document.querySelectorAll('[role=radio]')[2].click()`,
      '[role="radiogroup"] > :last-child',
      ["background-color"],
      160,
    );
    expect(new Set(values(frames, "background-color")).size).toBeGreaterThan(3);
    expect((await look(p)).shown).toBe("hidden");
  });
});

it("a chip's check opens its room beside the words (WF12)", async () => {
  const p = await at("chips");
  const width = () =>
    p.evaluate(() => document.querySelector("button")?.offsetWidth ?? 0);
  const before = await width();
  // 16px, the words, 16px and the border.
  expect(
    await p.evaluate(() => {
      const b = document.querySelector("button") as HTMLElement;
      return (
        (b.lastElementChild as HTMLElement).getBoundingClientRect().left -
        b.getBoundingClientRect().left -
        b.clientLeft
      );
    }),
  ).toBeCloseTo(16, 0);
  const frames = await watch(
    p,
    `document.querySelector("button").click()`,
    "button",
    ["width"],
    250,
  );
  // 8 + the check + 4, for 16.
  expect(num(frames.at(-1)?.width)).toBeCloseTo(before + 14, 0);
  expect(between(frames, "width", before, before + 14)).toBe(true);
});

it("a bar pressed under an open one stays under the pointer (WB6)", async () => {
  const p = await at("hold");
  await p.evaluate(() => window.scrollTo(0, 400));
  await p.evaluate(() => document.getElementById("b2026-11")?.click());
  await p.waitForTimeout(300);
  const top = () =>
    p.evaluate(
      () =>
        document.getElementById("b2026-12")?.getBoundingClientRect().top ?? 0,
    );
  const was = await top();
  const frames = await watch(
    p,
    `document.getElementById("b2026-12").click()`,
    "#b2026-12",
    ["top"],
    300,
  );
  for (const f of frames.slice(1))
    expect(Math.abs(num(f.top) - was)).toBeLessThan(2);
});

describe("a dialog whose step is leaving (Add's _Suivant_)", () => {
  const state = (p: Page) =>
    p.evaluate(() => ({
      short: document.querySelector("#add")?.hasAttribute("data-short"),
      keypad: document.querySelector("#amount footer")?.getBoundingClientRect()
        .top,
    }));

  it("isn't too short while both are there, either way", async () => {
    const p = await at("steps");
    const { keypad } = await state(p);
    await p.evaluate('go("what")');
    expect(await state(p)).toEqual({ short: false, keypad });
    await p.evaluate("gone()");
    expect(await state(p)).toEqual({ short: false, keypad: undefined });
    await p.evaluate('go("amount")');
    expect(await state(p)).toEqual({ short: false, keypad });
  });

  it("still is in a window with no room (the phone's keyboard)", async () => {
    const p = await at("steps");
    await p.evaluate('go("what"); gone()');
    await p.setViewportSize({ width: 390, height: 120 });
    await expect.poll(async () => (await state(p)).short).toBe(true);
    await p.setViewportSize({ width: 390, height: 800 });
    await expect.poll(async () => (await state(p)).short).toBe(false);
  });
});

describe("Back to another month (M6)", () => {
  const moving = (p: Page) =>
    p.evaluate(() =>
      document
        .getAnimations()
        .map((a) => (a as CSSTransition).transitionProperty),
    );
  for (const width of [390, 1280])
    it(`plays at ${width} when chosen, nothing on Back or Forward`, async () => {
      const p = await at("months", { width });
      await p.evaluate('month("2026-11")');
      expect((await moving(p)).length).toBeGreaterThan(0);
      await p.waitForTimeout(500);
      for (const [step, shown] of [
        ["back", "2026-12"],
        ["forward", "2026-11"],
      ]) {
        await p.evaluate(`window.seen = new Promise((done) =>
          addEventListener("popstate", () => queueMicrotask(() => done(document.getAnimations().map((a) => a.transitionProperty))), { once: true }));
          history.${step}()`);
        expect(await p.evaluate("window.seen")).toEqual([]);
        await p.getByText(shown as string, { exact: true }).waitFor();
        expect(await moving(p)).toEqual([]);
      }
      // Chosen again, it moves again.
      await p.evaluate('month("2026-12")');
      expect((await moving(p)).length).toBeGreaterThan(0);
    });
});
