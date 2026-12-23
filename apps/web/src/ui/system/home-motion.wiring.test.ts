// The app's surfaces in Chromium with its CSS, frame by frame (the motion
// round): skeletons, Add's exit, the slips' room, rows in and under a dialog.
import type { Page } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type BrowserHarness, browserHarness } from "./browser-harness.testing";

const entry = `
  import { createElement as h, Fragment, useLayoutEffect, useRef, useState } from "react";
  import { createRoot } from "react-dom/client";
  import { flushSync } from "react-dom";
  import { PocketDrawing } from "@/ui/objects/filled-pocket";
  import { SlipStack } from "@/ui/objects/slip-stack";
  import { ownChange } from "@/ui/pocket/own-change";
  import { Dialog } from "@/ui/system/dialog";
  import { DisclosurePanel } from "@/ui/system/disclosure";
  import { LeavingDialog } from "@/ui/system/leaving-dialog";
  import { Reveal } from "@/ui/system/reveal";
  import { RowFades } from "@/ui/system/row-fades";
  import { replayArrival } from "@/ui/system/screen-arrival-logic";

  const set = (name, fn) => { window[name] = (v) => flushSync(() => fn(v)); };
  const own = (name, fn) => { window[name] = (v) => ownChange(async () => flushSync(() => fn(v))); };

  function Leaves() {
    const [on, setOn] = useState(true);
    set("show", setOn);
    return h("div", null, on ? h(LeavingDialog, null, h(Dialog, { open: true, onClose() {}, title: "Ajouter" },
      h("input", { id: "amount", name: "amount", defaultValue: "" }))) : null);
  }
  const slip = (id) => ({ id, key: id, title: id, detail: "Détail", button: "Fait", spoken: id });
  function Slips() {
    const [slips, setSlips] = useState([slip("a")]);
    own("write", setSlips);
    set("sync", setSlips);
    window.slip = slip;
    return h("div", { style: { paddingTop: 20 } }, h("div", { className: "obj-pocket" },
      h(SlipStack, { slips, onAct: () => Promise.resolve(true), onAll() {} }),
      h("div", { className: "obj-front", id: "front", style: { height: 200 } })));
  }
  function Rows() {
    const [rows, setRows] = useState(["a", "b"]);
    const [open, setOpen] = useState(false);
    const [inner, setInner] = useState(["x", "y"]);
    own("write", setRows);
    own("writeInner", setInner);
    set("open", setOpen);
    const list = (all) => h("ul", null, all.map((r) => h("li", { key: r, id: "row-" + r, style: { height: 40 } }, r)));
    return h(RowFades, { scope: "", rows: "li", own: true }, list(rows),
      h(Dialog, { open, onClose: () => setOpen(false), title: "Dessus" },
        h(RowFades, { scope: "", rows: "li", own: true }, list(inner))));
  }
  function Strip() {
    const [rows, setRows] = useState(["a", "b", "c"]);
    own("write", setRows);
    return h(RowFades, { scope: "", rows: "li", own: true }, h("ul", { style: { display: "flex", gap: 10, width: 150, overflowX: "auto" } },
      rows.map((r) => h("li", { key: r, id: "row-" + r }, h("div", { style: { width: 100, height: 40 } }, r)))));
  }
  function Pot() {
    const [later, setLater] = useState(0.4);
    set("later", setLater);
    return h("div", { style: { width: 100 } }, h(PocketDrawing, { size: "tile", pot: { id: "p", name: "P", icon: "savings", color: "mimosa", amount: "", goal: "", spoken: "", level: 0.4, laterLevel: later } }));
  }
  function Panel() {
    const [open, setOpen] = useState(true);
    set("open", setOpen);
    return h(DisclosurePanel, { id: "panel", open }, h("p", { style: { height: 80 } }, "Dedans"));
  }
  function Across() {
    const [on, setOn] = useState(false);
    set("show", setOn);
    return h("div", { style: { display: "flex", gap: 8, width: 300, justifyContent: "flex-end" } },
      h("span", { id: "beside" }, "x"),
      h(Reveal, { as: "span", across: true, show: on, className: "whitespace-nowrap [--reveal-gap:--spacing(2)]" }, h("span", { id: "back" }, "Revenir")));
  }
  function Arrives() {
    const ref = useRef(null);
    const [ready, setReady] = useState(false);
    set("ready", setReady);
    useLayoutEffect(() => { window.played = replayArrival(ref.current, undefined, ready); }, [ready]);
    return h("div", { ref }, h(Fragment, { key: String(ready) }, h("h1", { id: "head" }, "Titre"),
      ready ? h("p", { id: "list" }, "Contenu") : h("p", { "data-skeleton": "" }, "…")));
  }
  const mode = new URLSearchParams(location.search).get("mode");
  const view = { leaves: Leaves, slips: Slips, rows: Rows, strip: Strip, pot: Pot, panel: Panel, across: Across, arrives: Arrives }[mode];
  createRoot(document.getElementById("root")).render(h(view));
`;

let harness: BrowserHarness;
let page: Page | undefined;

beforeAll(async () => {
  harness = await browserHarness({
    name: "home-motion",
    entry,
    sources: [
      "src/ui/bars/back-to-now.tsx",
      "src/ui/objects/filled-pocket.tsx",
      "src/ui/objects/slip-stack.tsx",
      ...["button", "dialog", "leaving-dialog", "reveal"].map(
        (f) => `src/ui/system/${f}.tsx`,
      ),
    ],
  });
}, 120_000);

afterAll(async () => {
  await page?.close();
  await harness?.close();
});

async function at(mode: string, reduced = false) {
  await page?.close();
  page = await harness.open(`mode=${mode}`, 390);
  await page.emulateMedia({
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  await page.waitForTimeout(400);
  return page;
}

/**
 * Runs `act`, then reads `look` (an expression) every 25ms of the clock of
 * the animations it started, paused, for 300ms; then once they have ended.
 */
function film<T>(p: Page, act: string, look: string): Promise<T[]> {
  return p.evaluate(
    async ({ act, look }) => {
      const read = new Function(`return (${look})`);
      const done = new Function(`return (${act})`)();
      await new Promise((go) => queueMicrotask(() => go(null)));
      await new Promise((go) => queueMicrotask(() => go(null)));
      const plays = document.getAnimations();
      for (const play of plays) play.pause();
      const seen = [];
      for (let t = 0; t <= 300; t += 25) {
        for (const play of plays) play.currentTime = t;
        seen.push(read());
      }
      for (const play of plays) play.finish();
      await done;
      await new Promise((go) => setTimeout(go, 80));
      seen.push(read());
      return seen;
    },
    { act, look },
  ) as Promise<T[]>;
}
const strictly = (seen: number[], a: number, b: number) =>
  seen.some((v) => v > Math.min(a, b) + 0.5 && v < Math.max(a, b) - 0.5);

describe("a skeleton never arrives (WR5)", () => {
  it("waits, then its content comes in alone, the header still", async () => {
    const p = await at("arrives");
    expect(await p.evaluate("window.played")).toBe(false);
    expect(await p.evaluate("document.getAnimations().length")).toBe(0);
    const seen = await film<[string, string]>(
      p,
      "window.ready(true)",
      `["head", "list"].map((id) => getComputedStyle(document.getElementById(id)).opacity)`,
    );
    expect(new Set(seen.map(([head]) => head))).toEqual(new Set(["1"]));
    expect(Number(seen[0]?.[1])).toBeLessThan(0.1);
    expect(seen.at(-1)?.[1]).toBe("1");
  });
});

describe("Add leaves when its route goes first (WR9)", () => {
  const copy = `document.querySelector("body > [aria-hidden=true][inert] dialog")`;
  it.each([false, true])("fades on a copy, reduced: %s", async (reduced) => {
    const p = await at("leaves", reduced);
    await p.fill("#amount", "12");
    const box = await p.evaluate(
      `document.querySelector("dialog").getBoundingClientRect().toJSON()`,
    );
    const seen = await film<[number, string, unknown, number] | null>(
      p,
      "window.show(false)",
      `${copy} && [Number(getComputedStyle(${copy}.parentElement).opacity), ${copy}.querySelector("input").value, ${copy}.getBoundingClientRect().toJSON(), ${copy}.querySelectorAll("[id], [name]").length]`,
    );
    expect(seen[0]?.slice(1)).toEqual(["12", box, 0]);
    expect(seen[0]?.[0]).toBeGreaterThan(0.95);
    expect(
      strictly(
        seen.map((s) => (s?.[0] ?? 0) * 100),
        0,
        100,
      ),
    ).toBe(true);
    expect(seen.at(-1)).toBeNull();
  });
  it("leaves no copy of a dialog that has had its exit", async () => {
    const p = await at("leaves");
    await p.evaluate(`document.querySelector("dialog").close()`);
    await p.waitForTimeout(400);
    await p.evaluate("window.show(false)");
    expect(await p.evaluate(`${copy} === null`)).toBe(true);
  });
});

describe("the pocket glides with its slips (WR7)", () => {
  const top = `document.getElementById("front").getBoundingClientRect().top`;
  it("up when the last one goes, down when it comes back", async () => {
    const p = await at("slips");
    const with1 = await p.evaluate<number>(top);
    const up = await film<number>(p, "window.write([])", top);
    const without = up.at(-1) as number;
    expect(without).toBe(20);
    expect(up[0]).toBeCloseTo(with1, 0);
    expect(strictly(up, with1, without)).toBe(true);
    const down = await film<number>(p, `window.write([slip("a")])`, top);
    expect(down[0]).toBeCloseTo(without, 0);
    expect(strictly(down, without, with1)).toBe(true);
    expect(down.at(-1)).toBe(with1);
  });
  it("at once for a sync, and under reduced motion", async () => {
    const synced = await film<number>(
      await at("slips"),
      "window.sync([])",
      top,
    );
    expect(new Set(synced)).toEqual(new Set([20]));
    const still = await film<number>(
      await at("slips", true),
      "window.write([])",
      top,
    );
    expect(new Set(still)).toEqual(new Set([20]));
  });
});

describe("rows of one surface (WA6)", () => {
  const out = `document.querySelectorAll("[data-row-out]").length`;
  it("a list in a dialog has its own; a dialog over a list plays nothing under it", async () => {
    const p = await at("rows");
    await p.evaluate("window.open(true)");
    await p.waitForTimeout(400);
    const inside = await film<[number, number]>(
      p,
      `window.writeInner(["y"])`,
      `[document.querySelectorAll("dialog [data-row-out]").length, ${out}]`,
    );
    expect(inside[0]).toEqual([1, 1]);
    expect(inside.at(-1)).toEqual([0, 0]);
    const under = await film<number>(p, `window.write(["b"])`, out);
    expect(under[0]).toBe(1);
    expect(under.at(-1)).toBe(0);
  });
  it("a strip closes the row's width, and its gap", async () => {
    const p = await at("strip");
    const left = `document.getElementById("row-b").getBoundingClientRect().left`;
    const seen = await film<number>(p, `window.write(["b", "c"])`, left);
    expect(seen[0]).toBeCloseTo(110, 0);
    expect(strictly(seen, 110, 0)).toBe(true);
    expect(seen.at(-1)).toBe(0);
  });
});

it("a chosen pot's later level goes back as it came (WR10)", async () => {
  const p = await at("pot");
  const height = `document.querySelector(".obj-pot-later").offsetHeight / document.querySelector(".obj-pot").offsetHeight`;
  expect(await p.evaluate<number>(height)).toBeCloseTo(0.4, 1);
  await p.evaluate("window.later(0.8)");
  await p.waitForTimeout(500);
  expect(await p.evaluate<number>(height)).toBeCloseTo(0.8, 1);
  expect(
    await p.evaluate(`document.querySelector(".obj-pot").ariaHidden`),
  ).toBe("true");
});

it("under reduced motion a panel's words still fade as it closes (WR37)", async () => {
  const p = await at("panel", true);
  const seen = await film<[number, number]>(
    p,
    "window.open(false)",
    `[Number(getComputedStyle(document.querySelector("#panel > div")).opacity) * 100, document.getElementById("panel").offsetHeight]`,
  );
  expect(
    strictly(
      seen.map(([o]) => o),
      0,
      100,
    ),
  ).toBe(true);
  expect(seen.at(-1)).toEqual([0, 0]);
});

it("what comes beside opens its width (WA27)", async () => {
  const p = await at("across");
  const left = `document.getElementById("beside").getBoundingClientRect().left`;
  const before = await p.evaluate<number>(left);
  const seen = await film<number>(p, "window.show(true)", left);
  const after = seen.at(-1) as number;
  expect(after).toBeLessThan(before - 20);
  expect(seen[0]).toBeCloseTo(before, 0);
  expect(strictly(seen, before, after)).toBe(true);
  const back = await film<number>(p, "window.show(false)", left);
  expect(back[0]).toBeCloseTo(after, 0);
  expect(back.at(-1)).toBeCloseTo(before, 0);
});
