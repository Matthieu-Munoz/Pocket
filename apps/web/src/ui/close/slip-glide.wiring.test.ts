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
  import { Activity, createElement as h, useRef, useState } from "react";
  import { createRoot } from "react-dom/client";
  import { flushSync } from "react-dom";
  import { ownChange } from "@/ui/pocket/own-change";
  import { OneSlip, SlipGlide } from "@/ui/close/slip-glide";
  import { useCountTo } from "@/ui/close/slip-pocket";
  import { useCloseHold } from "@/ui/close/use-close-hold";
  import { useLoaded } from "@/ui/subscriptions/use-loaded";

  const box = (height) => ({ style: { height } });
  function Pocket({ slip, name }) {
    return h("div", null, slip, h("div", { className: "obj-front", id: "pocket", ...box(100) }, name));
  }
  function One() {
    const [id, setId] = useState("a");
    window.sync = (v) => flushSync(() => setId(v));
    window.write = (v) => ownChange(async () => flushSync(() => setId(v)));
    return h("div", null,
      h(OneSlip, { slip: id && { id, node: h("div", { id: "slip-" + id, ...box(80) }, id) } },
        (slip) => h(Pocket, { slip })),
      h("section", { id: "under", "data-follows-pocket": "" }, "Dessous"),
      h("aside", { id: "beside", "data-follows-pocket": "", style: { position: "absolute", top: 0, left: 300 } }, "À côté"));
  }
  function Page({ slip, carry, name, only }) {
    const root = useRef(null);
    // As SlipPocket: the root inside the glide, still there when it unmounts.
    return h("div", null,
      h(SlipGlide, { root, is: name, carry }, h("div", { ref: root }, h(Pocket, { slip: slip ? h("div", box(80)) : null, name }))),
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
  function Back() {
    const [away, setAway] = useState(false);
    const [slip, setSlip] = useState(true);
    const carry = useRef({ own: false, tops: null });
    window.answer = () => { carry.current.own = true; };
    window.leave = (v) => flushSync(() => setAway(v));
    window.sync = (v) => flushSync(() => setSlip(v));
    return h("div", null, h(Activity, { mode: away ? "hidden" : "visible" },
      h(Page, { name: String(slip), carry, slip })));
  }
  function Hold() {
    const [month, setMonth] = useState("126 €");
    const { shown, hold } = useCloseHold(month);
    // As _Clôturer_: its catch-up is awaited in the render that was pressed.
    window.close_ = async () => {
      await new Promise((done) => setTimeout(done, 20));
      flushSync(() => setMonth("100 €"));
      await new Promise((done) => setTimeout(done, 20));
      flushSync(() => hold(true, false));
      flushSync(() => setMonth("clôturé"));
      const held = document.querySelector("#pocket").textContent;
      flushSync(() => hold(false, false));
      return [held, document.querySelector("#pocket").textContent];
    };
    return h("p", { id: "pocket" }, shown);
  }
  function Part() {
    const [ask, setAsk] = useState(0);
    const load = useRef(async () => {
      window.asked = (window.asked ?? 0) + 1;
      if (window.asked < 3) throw new Error("hors ligne");
      return "Formulaire";
    });
    const part = useLoaded(load.current, ask, () => { window.failed = (window.failed ?? 0) + 1; });
    window.press = () => setAsk((n) => n + 1);
    return h("p", { id: "pocket" }, part ?? "rien");
  }
  function Count() {
    const [[value, scope], set] = useState([0, "a"]);
    const shown = useCountTo(value, scope);
    window.sync = (v) => flushSync(() => set(v));
    window.write = (v) => ownChange(async () => flushSync(() => set(v)));
    return h("p", { id: "pocket" }, shown);
  }
  const mode = new URLSearchParams(location.search).get("mode");
  createRoot(document.getElementById("root")).render(h({ one: One, pages: Pages, back: Back, hold: Hold, part: Part, count: Count }[mode]));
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

const gone = (p: Page, id = "a") =>
  p.waitForFunction((slip) => !document.querySelector(`#slip-${slip}`), id);

describe("a slip settled in its pocket (WB1, WB22, M7)", () => {
  it("falls in 260 ms, then only what moved glides up in 350 ms", async () => {
    const p = await at("one");
    expect(await moves(p, "write(null)")).toEqual({ slip: ["0px", 260] });
    await gone(p);
    expect(await moves(p, "")).toEqual({
      pocket: ["0px 80px", 350],
      under: ["0px 80px", 350],
    });
  });

  it("another one waiting: it rises once the first has fallen, the pocket still", async () => {
    const p = await at("one");
    expect(await moves(p, 'write("b")')).toEqual({ slip: ["0px", 260] });
    expect(await p.locator("#slip-a").textContent()).toBe("a");
    expect(await p.locator("#slip-b").count()).toBe(0);
    await gone(p);
    const up = await moves(p, "");
    expect(Object.keys(up)).toEqual(["slip"]);
    expect(up.slip?.[0]).toMatch(/1\.75rem|28px/);
  });

  it("undone, the first is back at once: the second doesn't fall", async () => {
    const p = await at("one");
    await p.evaluate('write("b")');
    await gone(p);
    await p.waitForTimeout(500);
    expect(await moves(p, 'write("a")')).toEqual({});
    await gone(p, "b");
    expect(await p.locator("#slip-a").count()).toBe(1);
  });

  it("undone, the pocket makes room again", async () => {
    const p = await at("one");
    await p.evaluate("sync(null)");
    await gone(p);
    expect(await moves(p, 'write("a")')).toEqual({
      pocket: ["0px -80px", 350],
      under: ["0px -80px", 350],
    });
  });

  it("moves for nothing that comes from elsewhere", async () => {
    const p = await at("one");
    expect(await moves(p, "sync(null)")).toEqual({});
    await gone(p);
    expect(await moves(p, 'sync("a")')).toEqual({});
    expect(await moves(p, 'sync("b")')).toEqual({});
  });

  it("back before it had fallen, it owes the pocket nothing", async () => {
    const p = await at("one");
    await moves(p, 'write(null); sync("a")');
    await p.waitForTimeout(500);
    await p.evaluate("sync(null)");
    await gone(p);
    expect(await moves(p, "")).toEqual({});
  });

  it("reduced motion: in place at once", async () => {
    const p = await at("one", true);
    expect(await moves(p, "write(null)")).toEqual({});
    await gone(p);
    expect(await moves(p, 'write("a")')).toEqual({});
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

describe("the page hidden, then shown again (Back, M6)", () => {
  it("nothing glides, nor at the next change from elsewhere", async () => {
    const p = await at("back");
    await p.evaluate("answer()");
    await p.evaluate("leave(true)");
    // Settled elsewhere meanwhile: the pocket isn't where it was left.
    await p.evaluate("sync(false)");
    await p.waitForTimeout(200);
    expect(await moves(p, "leave(false)")).toEqual({});
    expect(await moves(p, "sync(true)")).toEqual({});
  });
});

describe("closing after a sync (D15)", () => {
  it("holds the month as synced, not as it was pressed, then lets go", async () => {
    const p = await at("hold");
    expect(await p.evaluate("close_()")).toEqual(["100 €", "clôturé"]);
  });
});

describe("a part that failed to load twice", () => {
  it("says so each time, and the next press brings it", async () => {
    const p = await at("part");
    await p.waitForFunction("window.failed === 1");
    await p.evaluate("press()");
    await p.waitForFunction("window.failed === 2");
    await p.evaluate("press()");
    await expect
      .poll(() => p.locator("#pocket").textContent())
      .toBe("Formulaire");
  });
});

describe("a figure that counts (M4)", () => {
  /** What it says just after `act`, then at rest. */
  const says = (p: Page, act: string) =>
    p.evaluate(async (code) => {
      new Function(code)();
      const now = document.querySelector("#pocket")?.textContent;
      await new Promise((done) => setTimeout(done, 700));
      return [now, document.querySelector("#pocket")?.textContent];
    }, act);

  it("for the person's write or choice; at once from elsewhere", async () => {
    const p = await at("count");
    expect(await says(p, 'sync([1000, "a"])')).toEqual(["1000", "1000"]);
    expect(await says(p, 'write([5000, "a"])')).toEqual(["1000", "5000"]);
    expect(await says(p, 'sync([9000, "b"])')).toEqual(["5000", "9000"]);
  });

  it("reduced motion: always at once", async () => {
    const p = await at("count", true);
    expect(await says(p, 'write([5000, "b"])')).toEqual(["5000", "5000"]);
  });
});
