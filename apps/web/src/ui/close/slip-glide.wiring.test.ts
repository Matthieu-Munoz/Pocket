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
  import { SlipPocket, useCountTo, useSlipDrop } from "@/ui/close/slip-pocket";
  import { CloseDetail } from "@/ui/close/close-parts";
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
  // Clôture's bills: a slip much taller than its pocket.
  function Tall() {
    const control = useSlipDrop();
    const [left, setLeft] = useState(["Factures", "Le reste"]);
    window.answer = () => void control.drop(async () => setLeft((all) => all.slice(1)));
    return h("div", { style: { width: 360 } },
      h(SlipPocket, { control, slips: left.map((name) => ({ id: name, name })), frontLabel: "q", shut: false,
        front: h("div", { ...box(600) }, h("h2", { id: "q" }, left[0]), h("button", { id: "ok" }, "Valider")) },
        h("p", { id: "pocket", ...box(120) }, "Reste")),
      h("p", { id: "under", ...box(500) }, "Dessous"));
  }
  function Detail() {
    const [bills, setBills] = useState(["Loyer", "Eau"].map((name) => ({ name, note: "à confirmer", plan: null, amount: "10 €" })));
    window.write = () => ownChange(async () => flushSync(() => setBills((all) => all.map((b) => ({ ...b, note: null })))));
    const groups = [{ key: "bill", label: "À date fixe", amount: "20 €", pencil: false, rows: bills }];
    window.back = () => setBills((all) => all.map((b) => ({ ...b, note: "à confirmer" })));
    return h("div", null, h(CloseDetail, { late: null, open: location.search.includes("closed") ? [] : ["bill"], view: { title: "Novembre en détail", groups, total: { label: "Reste", amount: "1 €", pencil: false } } }), h("p", { id: "pocket" }, "Dessous"));
  }
  const mode = new URLSearchParams(location.search).get("mode");
  createRoot(document.getElementById("root")).render(h({ one: One, pages: Pages, back: Back, hold: Hold, part: Part, count: Count, tall: Tall, detail: Detail }[mode]));
`;

let harness: BrowserHarness;
let page: Page | undefined;

beforeAll(async () => {
  harness = await browserHarness({
    name: "slip-glide",
    entry,
    sources: [
      ...["close-parts", "slip-glide", "slip-pocket"].map(
        (f) => `src/ui/close/${f}.tsx`,
      ),
      ...["disclosure", "reveal"].map((f) => `src/ui/system/${f}.tsx`),
    ],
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
  // Every movement as it starts: a short one can end before a busy machine
  // looks at it.
  await page.evaluate(() => {
    const { animate } = Element.prototype;
    const started: Animation[] = [];
    Object.assign(window, { started });
    Element.prototype.animate = function (...how) {
      const play = animate.apply(this, how);
      started.push(play);
      return play;
    };
  });
  return page;
}

/**
 * Runs `act`; the first frame's `translate` and length of what moves. Without
 * one, of what has started since the last call, ended or not.
 */
const moves = (p: Page, act: string) =>
  p.evaluate(async (code) => {
    const { started } = window as never as { started: Animation[] };
    if (code) {
      new Function(code)();
      await new Promise((done) => queueMicrotask(() => done(null)));
    }
    const plays = code ? document.getAnimations() : [...started];
    started.length = 0;
    return Object.fromEntries(
      plays.flatMap((play) => {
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

describe("a slip taller than its pocket (Clôture)", () => {
  it("never comes out below it while it falls, and is whole at rest", async () => {
    const p = await at("tall");
    const seen = () =>
      p.evaluate(() => {
        const pocket = document.querySelector("[data-pocket]");
        const box = pocket?.getBoundingClientRect() ?? new DOMRect();
        const slip = document.querySelector<HTMLElement>("[data-slip-front]");
        // Leaving it is inert, which a hit test doesn't see.
        if (slip) slip.inert = false;
        const top = slip?.getBoundingClientRect().top ?? 0;
        const at = (y: number) =>
          document.elementsFromPoint(180, y).some((el) => slip?.contains(el));
        const rows = [];
        for (let y = 0; y < innerHeight; y += 4) if (at(y)) rows.push(y);
        return { first: rows[0], last: rows.at(-1), top, pocket: box.bottom };
      });
    await p.setViewportSize({ width: 600, height: 1600 });
    const rest = await seen();
    expect(rest.first).toBeLessThan(rest.top + 4);
    const frames = await p.evaluate(`(async () => {
      answer();
      await new Promise((done) => queueMicrotask(() => done()));
      const play = document.querySelector("[data-slip-front]").getAnimations()[0];
      play.pause();
      window.play = play;
      return play.effect.getTiming().duration;
    })()`);
    expect(frames).toBe(260);
    for (const at of [120, 200, 259]) {
      await p.evaluate(`window.play.currentTime = ${at}`);
      const { last = 0, pocket } = await seen();
      expect(last).toBeLessThan(pocket);
    }
  });
});

describe("the detail's rows once their bills are paid (M4)", () => {
  it("close up together: what follows doesn't jump", async () => {
    const p = await at("detail");
    const top = () =>
      p.evaluate(
        () => document.querySelector("#pocket")?.getBoundingClientRect().top,
      );
    const was = (await top()) ?? 0;
    const now = await p.evaluate(`(async () => {
      write();
      await new Promise((done) => queueMicrotask(() => done()));
      return document.querySelector("#pocket").getBoundingClientRect().top;
    })()`);
    expect(Math.abs(Number(now) - was)).toBeLessThan(1);
    // The group is open: they are seen closing, on the exit.
    expect(
      await p.evaluate(() =>
        [...document.querySelectorAll("details .m-reveal")].map((el) =>
          el.getAnimations().map((a) => a.effect?.getTiming().duration),
        ),
      ),
    ).toEqual([
      [150, 150],
      [150, 150],
    ]);
    await p.getByText("à confirmer").first().waitFor({ state: "detached" });
    expect(was - ((await top()) ?? 0)).toBeGreaterThan(20);
  });
  it("in a closed group there is nothing to see, nor to wait for", async () => {
    const p = await at("detail&closed");
    /** What still runs there after `act`, and whether its end is told. */
    const left = (act: string) =>
      p.evaluate(`(async () => {
        ${act};
        await new Promise((done) => setTimeout(done, 500));
        const told = Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))).then(() => true);
        return {
          told: await Promise.race([told, new Promise((done) => setTimeout(done, 500, false))]),
          notes: document.querySelectorAll("details small").length,
        };
      })()`);
    expect(await left("write()")).toEqual({ told: true, notes: 0 });
    expect(await left("back()")).toEqual({ told: true, notes: 2 });
  });
  it("a group closed while they leave: they are out of the page all the same", async () => {
    // Reduced: the group closes at once, over their fade.
    const p = await at("detail", true);
    const notes = await p.evaluate(`(async () => {
      const wait = (ms) => new Promise((done) => setTimeout(done, ms));
      write();
      await wait(50);
      document.querySelector("details").open = false;
      await wait(1500);
      return document.querySelectorAll("details small").length;
    })()`);
    expect(notes).toBe(0);
  });
});
