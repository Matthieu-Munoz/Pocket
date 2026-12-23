// The pocket under its slips, in Chromium: what moved with an answer glides
// from where it was painted, what stood beside it stays, and nothing moves
// for a change from elsewhere or with reduced motion.
import type { Page } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "@/ui/system/browser-harness.testing";

const entry = `
  import { createElement as h, useRef, useState } from "react";
  import { createRoot } from "react-dom/client";
  import { flushSync } from "react-dom";
  import { ownChange } from "@/ui/pocket/own-change";
  import { OneSlip, SlipGlide } from "@/ui/close/slip-glide";

  const box = (height) => ({ style: { height } });
  function Pocket({ slip, name }) {
    return h("div", null, slip, h("div", { className: "obj-front", id: "pocket", ...box(100) }, name));
  }
  function One() {
    const [on, setOn] = useState(true);
    window.sync = (v) => flushSync(() => setOn(v));
    window.write = (v) => ownChange(async () => flushSync(() => setOn(v)));
    return h("div", null,
      h(OneSlip, { slip: on ? h("div", { id: "slip", ...box(80) }, "Slip") : null },
        (slip) => h(Pocket, { slip })),
      h("section", { id: "under", "data-follows-pocket": "" }, "Dessous"),
      h("aside", { id: "beside", "data-follows-pocket": "", style: { position: "absolute", top: 0, left: 300 } }, "À côté"));
  }
  function Page({ slip, carry, name, only }) {
    const root = useRef(null);
    return h("div", { ref: root },
      h(SlipGlide, { root, is: name, carry }, h(Pocket, { slip: slip ? h("div", box(80)) : null, name })),
      only ? h("p", { id: "only", "data-follows-pocket": "new" }, "Nouveau") : null);
  }
  function Pages() {
    const [closed, setClosed] = useState(false);
    const carry = useRef({ own: false, tops: null });
    window.swap = (own) => { carry.current.own = own; flushSync(() => setClosed(true)); };
    return closed
      ? h(Page, { key: "b", name: "b", carry, only: true })
      : h(Page, { key: "a", name: "a", carry, slip: true });
  }
  const mode = new URLSearchParams(location.search).get("mode");
  createRoot(document.getElementById("root")).render(h(mode === "one" ? One : Pages));
`;

let harness: BrowserHarness;
let page: Page | undefined;

beforeAll(async () => {
  harness = await browserHarness({
    name: "slip-glide",
    entry,
    sources: ["src/ui/close/slip-glide.tsx"],
  });
}, 120_000);

afterAll(async () => {
  await page?.close();
  await harness?.close();
});

async function at(mode: string, reduced = false) {
  await page?.close();
  page = await harness.open(`mode=${mode}`, 600);
  await page.emulateMedia({
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  await page.locator("#pocket").waitFor();
  return page;
}

/** Runs `act`; the first frame's `translate` and length of what moves. */
const moves = (p: Page, act: string) =>
  p.evaluate(async (code) => {
    new Function(code)();
    await new Promise((done) => queueMicrotask(() => done(null)));
    return Object.fromEntries(
      document.getAnimations().flatMap((play) => {
        const effect = play.effect as KeyframeEffect;
        const from = effect.getKeyframes()[0]?.translate;
        const id = (effect.target as Element).id || "slip";
        return from === undefined
          ? []
          : [[id, [String(from), Number(effect.getTiming().duration)]]];
      }),
    );
  }, act);

describe("a slip settled in its pocket (WB1, WB22, M7)", () => {
  it("falls in 260 ms, then only what moved glides up in 350 ms", async () => {
    const p = await at("one");
    expect(await moves(p, "write(false)")).toEqual({
      slip: ["0px", 260],
    });
    await p.waitForFunction(() => !document.querySelector("#slip"));
    const up = await moves(p, "");
    expect(up).toEqual({
      pocket: ["0px 80px", 350],
      under: ["0px 80px", 350],
    });
  });

  it("undone, the pocket makes room again", async () => {
    const p = await at("one");
    await p.evaluate("sync(false)");
    await p.waitForFunction(() => !document.querySelector("#slip"));
    expect(await moves(p, "write(true)")).toEqual({
      pocket: ["0px -80px", 350],
      under: ["0px -80px", 350],
    });
  });

  it("moves for nothing that comes from elsewhere", async () => {
    const p = await at("one");
    expect(await moves(p, "sync(false)")).toEqual({});
    await p.waitForFunction(() => !document.querySelector("#slip"));
    expect(await moves(p, "sync(true)")).toEqual({});
  });

  it("reduced motion: in place at once", async () => {
    const p = await at("one", true);
    expect(await moves(p, "write(false)")).toEqual({});
    await p.waitForFunction(() => !document.querySelector("#slip"));
    expect(await moves(p, "write(true)")).toEqual({});
  });
});

describe("another page in this one's place (WR10)", () => {
  it("its pocket starts where the last one was, what it adds with it", async () => {
    const p = await at("pages");
    expect(await moves(p, "swap(true)")).toEqual({
      pocket: ["0px 80px", 350],
      only: ["0px 80px", 350],
    });
  });

  it("stays put when nobody here asked, or with reduced motion", async () => {
    expect(await moves(await at("pages"), "swap(false)")).toEqual({});
    expect(await moves(await at("pages", true), "swap(true)")).toEqual({});
  });
});
