// The app's surfaces in Chromium with its CSS, frame by frame (the motion
// round): skeletons, Add's exit, the slips' room, rows in and under a dialog.
import type { Page } from "@playwright/test";
import { addBundle } from "@pocket/shared";
import { exampleWorld as W } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { objectsData } from "@/app/kit/objects-data";
import { addDataFrom } from "@/ui/add/add-local";
import { type BrowserHarness, browserHarness } from "./browser-harness.testing";

const { accounts, below, tickets } = objectsData();
if (!accounts || !below || !tickets) throw new Error("kit data");
/** Plenty of days, to wrap past two rows at 1280. */
const days = Array.from({ length: 6 }, (_, i) =>
  tickets.days.map((day) => ({
    ...day,
    day: `${day.day}-${i}`,
    tickets: day.tickets.map((t) => ({ ...t, id: `${t.id}-${i}` })),
  })),
).flat();

const entry = `
  const ADD = ${JSON.stringify(addDataFrom(addBundle(stateFromWorld(W), { today: W.today })))};
  const TICKETS = ${JSON.stringify({ ...tickets, days })};
  const PATHS = ${JSON.stringify([accounts.path, below])};
  import { Activity, createElement as h, Fragment, useLayoutEffect, useRef, useState } from "react";
  import { createRoot } from "react-dom/client";
  import { flushSync } from "react-dom";
  import { AccountAmount } from "@/ui/accounts/account-balance";
  import { MonthHeading } from "@/ui/bars/month-heading";
  import { ScrollFlags } from "@/ui/bars/scroll-flags";
  import { SetupProgress } from "@/ui/plan/setup-progress";
  import { TextField } from "@/ui/system/text-field";
  import { LinePickerDialog } from "@/ui/add/line-picker";
  import digits from "@/ui/add/amount-motion.module.css";
  import { AccountPath } from "@/ui/objects/account-path";
  import { Tickets } from "@/ui/objects/ticket";
  import { BarFill } from "@/ui/system/bar-fill";
  import { CrossFade, SettlingAmounts } from "@/ui/system/cross-fade";
  import { useValueFade } from "@/ui/system/use-value-motion";
  import { PocketDrawing } from "@/ui/objects/filled-pocket";
  import { SlipStack } from "@/ui/objects/slip-stack";
  import { ownChange } from "@/ui/pocket/own-change";
  import { Dialog } from "@/ui/system/dialog";
  import { Disclosure, DisclosurePanel } from "@/ui/system/disclosure";
  import { leaveCopy } from "@/ui/system/leave-copy";
  import { Menu } from "@/ui/system/menu";
  import { Reveal } from "@/ui/system/reveal";
  import { RowFades } from "@/ui/system/row-fades";
  import { replayArrival } from "@/ui/system/screen-arrival-logic";

  const set = (name, fn) => { window[name] = (v) => flushSync(() => fn(v)); };
  const own = (name, fn) => { window[name] = (v) => ownChange(async () => flushSync(() => fn(v))); };

  // As AddDialog does.
  function Leaving({ children }) {
    const ref = useRef(null);
    useLayoutEffect(() => {
      const dialog = ref.current.querySelector("dialog");
      return () => leaveCopy(dialog);
    }, []);
    return h("div", { ref }, children);
  }
  function Leaves() {
    const [on, setOn] = useState(true);
    set("show", setOn);
    return h("div", null, on ? h(Leaving, null, h(Dialog, { open: true, onClose() {}, title: "Ajouter" },
      h("input", { id: "amount", name: "amount", defaultValue: "" }))) : null);
  }
  function Adding() {
    const [on, setOn] = useState(true);
    const [failed, setFailed] = useState(false);
    const [typed, setTyped] = useState(false);
    set("show", setOn); set("fail", setFailed); set("type", setTyped);
    return h("div", null, on ? h(Leaving, null, h(Dialog, { open: true, onClose() {}, title: "Ajouter" },
      h("div", { className: "pocket-step", "data-look": "step" }, "Formulaire",
        h(Reveal, { show: failed }, h("p", { "data-look": "error", style: { height: 40 } }, "Erreur")),
        typed ? h("span", { className: digits.enter, "data-look": "digit" }, "5") : null,
        typed ? h("span", { className: digits.leave, "data-look": "gone" }, "4") : null))) : null);
  }
  function Strips() {
    const [on, setOn] = useState(false);
    set("show", setOn);
    return h("div", null, on ? h("div", null, h(Tickets, { view: TICKETS, onOpen() {} }), h("p", { id: "after" }, "Après")) : null);
  }
  // Home's strip: \`?days=ab,c\` is a day with two tickets, then one with one.
  function Coming() {
    const [{ days, away }, setAt] = useState({ days: new URLSearchParams(location.search).get("days"), away: false });
    const to = (days) => setAt((was) => ({ ...was, days }));
    set("sync", to); own("mine", to); set("away", (away) => setAt((was) => ({ ...was, away })));
    const [first] = TICKETS.days;
    const list = days.split(",").filter(Boolean).map((ids) => ({ ...first, day: ids.at(-1), tickets: [...ids].map((id) => ({ ...first.tickets[0], id, name: id })) }));
    const view = { ...TICKETS, days: list, nothing: list.length ? null : "Plus rien à venir avant le 4 janvier" };
    return h(Activity, { mode: away ? "hidden" : "visible" }, h(RowFades, { scope: "", rows: "li, [data-row]", own: true },
      h(Tickets, { view, allHref: "/ahead", onOpen() {} }), h("p", { id: "end" }, "Fin")));
  }
  function Page({ v, open }) {
    const fade = useValueFade(v);
    return h("div", { id: "page" },
      h(Reveal, { show: open, swap: "s" + v }, h("p", { style: { height: 88 } }, "Erreur")),
      h("div", { style: { height: 24 } }, h(Reveal, { show: open, fade: true }, h("button", null, "Fermer"))),
      h(Reveal, { show: true, swap: "s" + v }, h("p", null, "Aide " + v)),
      h("div", { style: { position: "relative", height: 10 } }, h(BarFill, { className: "obj-level", style: { "--level": v / 10, inlineSize: v * 10 + "%" } })),
      h(AccountPath, { view: PATHS[v % 2] }),
      h("p", null, h("span", { ref: fade }, v)),
      h(SettlingAmounts, { scope: "" }, h("p", null, h(CrossFade, { text: v + " €" }))),
      h("p", null, h(AccountAmount, { text: v + ",00 €", month: "2026-12", editing: false, confirmed: null })),
      h(RowFades, { scope: "", rows: "li", own: true }, h("ul", null, Array.from({ length: v }, (_, i) => h("li", { key: i }, "Ligne " + i)))),
      h(Disclosure, { open: true, summary: "Détails" }, h("p", null, "Dedans")),
      h("p", { id: "end" }, "Fin"));
  }
  function Kept() {
    const [away, setAway] = useState(false);
    const [v, setV] = useState(3);
    const [open, setOpen] = useState(false);
    set("away", setAway); set("value", setV); set("open", setOpen);
    return h("div", null, h(Activity, { mode: away ? "hidden" : "visible" }, h(Page, { v, open })));
  }
  function Trial() {
    const [{ level, later, trial }, setPot] = useState({ level: 0.4, later: 0.6 });
    set("pot", setPot);
    return h("div", { style: { width: 100 } }, h(PocketDrawing, { size: "detail", trial, pot: { id: "p", name: "P", icon: "savings", color: "mimosa", amount: "", goal: "", spoken: "", level, laterLevel: later } }));
  }
  function Details() {
    return h("div", null, h(Disclosure, { id: "details", summary: "Date et compte" }, h("div", { id: "inside", style: { height: 100 } }, "Champ")));
  }
  // A list, its month header, and a detail in its place on a phone.
  function Header() {
    const [{ page, y }, go] = useState({ page: false, y: null });
    set("go", go);
    useLayoutEffect(() => { if (y !== null) window.scrollTo(0, y); }, [page, y]);
    return h("div", null,
      h("div", { style: { display: page ? "none" : undefined } },
        h("header", { id: "header", className: "month-header", style: { position: "sticky", top: 0 } }, h(ScrollFlags),
          h("p", { className: "month-name" }, "Décembre"), h("p", { className: "month-range" }, "5 déc.")),
        h("p", { id: "end", style: { marginTop: 100 } }, "Courses")),
      h("div", { style: { height: 3000 } }));
  }
  function Months() {
    const [{ month, away }, setAt] = useState({ month: "2026-12", away: false });
    set("month", setAt);
    return h(Activity, { mode: away ? "hidden" : "visible" }, h("div", { style: { padding: 60 } }, h(MonthHeading, { variant: "home", nav: { month, current: "2026-12", today: "2026-12-10",
      rules: [{ fromMonth: "2026-07", startDay: 5 }], min: "2026-07", max: "2027-12", hrefFor: (m) => "/?month=" + m } })));
  }
  function Owner() {
    const [on, setOn] = useState(true);
    set("show", setOn);
    return h("div", { style: { padding: 200 } }, on ? h(Menu, { items: [{ label: "Modifier" }, { label: "Supprimer", destructive: true, onSelect: () => window.gone && window.show(false) }] }) : null);
  }
  function Steps() {
    const [step, setStep] = useState(1);
    set("step", setStep);
    return h("div", { style: { width: 300 } }, h(SetupProgress, { current: step, total: 3 }));
  }
  function Word() {
    const [wrong, setWrong] = useState(true);
    set("wrong", setWrong);
    return h("div", null, h(TextField, { label: "Mot 1", errorAtOnce: true, errorText: wrong ? "« abeile » n’est pas dans la liste" : null }));
  }
  function Many() {
    const [{ keys, n, query }, setRows] = useState({ keys: "a", n: 2, query: "" });
    set("rows", setRows);
    own("mine", setRows);
    return h(RowFades, { scope: "", rows: "li", own: true, keys, query }, h("ul", null, Array.from({ length: n }, (_, i) => h("li", { key: i }, "Ligne " + i))));
  }
  function Picker() {
    return h(RowFades, { scope: "", rows: "li", own: true }, h(LinePickerDialog, { open: true, data: ADD, mode: "expense", planned: new Map(), onClose() {}, onPick() {} }));
  }
  // Activité's header and its search bar (WR13).
  function Search() {
    const [{ on, page }, setAt] = useState({ on: false, page: false });
    set("at", setAt);
    return h(RowFades, { scope: "", rows: "[data-row-part]", own: true },
      h("div", { "data-activity-full": on || page ? "" : undefined, style: { height: 2000, position: "relative" } },
        h("div", { className: "contents" }, h("div", { className: "contents", style: { display: on || page ? "none" : undefined } },
          h("header", { id: "header", "data-row-part": "", "data-row-swap": page ? undefined : "", style: { position: "sticky", top: 0, height: 66 } }, "Décembre")),
          on ? h("div", { "data-row-part": "", id: "bar", style: { height: 58 } }, h("input", { id: "field", autoFocus: true })) : null)),
      h("nav", { id: "dock", className: "pocket-dock-away", style: { position: "fixed", bottom: 0 } }, h("button", null, "Plan")));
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
  const view = { header: Header, months: Months, owner: Owner, steps: Steps, word: Word, many: Many, picker: Picker, search: Search, adding: Adding, strips: Strips, coming: Coming, kept: Kept, trial: Trial, details: Details, leaves: Leaves, slips: Slips, rows: Rows, strip: Strip, pot: Pot, panel: Panel, across: Across, arrives: Arrives }[mode];
  createRoot(document.getElementById("root")).render(h(view));
`;

let harness: BrowserHarness;
let page: Page | undefined;

beforeAll(async () => {
  harness = await browserHarness({
    name: "home-motion",
    entry,
    sources: [
      "src/ui/system/leave-copy.ts",
      "src/ui/bars/back-to-now.tsx",
      "src/ui/bars/month-heading.tsx",
      "src/ui/system/menu.tsx",
      "src/ui/objects/filled-pocket.tsx",
      "src/ui/objects/slip-stack.tsx",
      "src/ui/objects/ticket.tsx",
      "src/ui/plan/own-reveal.tsx",
      "src/ui/objects/account-path.tsx",
      ...["button", "dialog", "disclosure", "reveal"].map(
        (f) => `src/ui/system/${f}.tsx`,
      ),
    ],
  });
}, 120_000);

afterAll(async () => {
  await page?.close();
  await harness?.close();
});

async function at(mode: string, reduced = false, width = 390) {
  await page?.close();
  page = await harness.open(`mode=${mode}`, width);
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

describe("Add's copy is a picture, not a second arrival", () => {
  const look = (name: string) =>
    `(() => { const el = document.querySelector("body > [inert] [data-look=${name}]"); if (!el) return null; const s = getComputedStyle(el); return [s.opacity, s.translate, Math.round(el.getBoundingClientRect().left), Math.round(el.getBoundingClientRect().height)]; })()`;
  const here = (name: string) =>
    look(name).replace("body > [inert] ", "dialog[open] ");
  it("its step, a shown error and the digits stay as they were", async () => {
    const p = await at("adding");
    await p.evaluate("window.fail(true)");
    await p.evaluate("window.type(true)");
    await p.waitForTimeout(500);
    const names = ["step", "error", "digit", "gone"];
    const all = (f: typeof look) => `[${names.map(f).join()}]`;
    const before = await p.evaluate(all(here));
    const seen = await film<unknown[]>(p, "window.show(false)", all(look));
    const during = seen.filter((s) => s[0] !== null);
    expect(during.length).toBeGreaterThan(3);
    for (const frame of during) expect(frame).toEqual(before);
  });
  it("caught midway, it keeps what was painted", async () => {
    const p = await at("adding");
    const [painted, copied] = (await p.evaluate(`(() => {
      window.type(true);
      for (const a of document.getAnimations()) { a.pause(); a.currentTime = 40; }
      const before = ${here("gone")};
      window.show(false);
      return [before, ${look("gone")}];
    })()`)) as [string[], string[]];
    expect(Number(painted[0])).toBeLessThan(1);
    expect(Number(copied[0])).toBeCloseTo(Number(painted[0]), 2);
  });
  it("one that has begun to leave ends when its own exit would have", async () => {
    const p = await at("leaves");
    const [at50, left] = (await p.evaluate(`(() => {
      document.querySelector("dialog").close();
      const exit = document.querySelector("dialog").getAnimations().find((a) => a.transitionProperty === "opacity");
      for (const a of document.getAnimations()) { a.pause(); a.currentTime = 50; }
      window.show(false);
      const copy = document.querySelector("body > [inert]").getAnimations()[0];
      return [50, copy.effect.getComputedTiming().endTime];
    })()`)) as [number, number];
    expect(at50 + left).toBeLessThanOrEqual(150);
    expect(left).toBeGreaterThan(20);
  });
});

describe("the tickets' two rows", () => {
  it("are at rest from the first frame at 1280; _Tout afficher_ then leaves", async () => {
    const p = await at("strips", false, 1280);
    const top = `document.getElementById("after")?.getBoundingClientRect().top`;
    const seen = await film<number>(p, "window.show(true)", top);
    expect(
      await p.getByRole("button", { name: tickets.all ?? "" }).count(),
    ).toBe(1);
    expect(new Set(seen).size).toBe(1);
  });
});

describe("the last ticket leaves for a sentence, and comes back", () => {
  const strip = `document.querySelector(".obj-ticket-strip").getBoundingClientRect().top`;
  const look = `(() => {
    const said = [...document.querySelectorAll("p")].find((p) => p.textContent.startsWith("Plus rien"));
    const row = document.querySelector(".obj-ticket-strip [data-day]");
    let seen = said ? 1 : 0;
    for (let el = said; el && el.id !== "root"; el = el.parentElement) seen *= Number(getComputedStyle(el).opacity);
    return [${strip}, seen, row ? row.getBoundingClientRect().width : 0];
  })()`;
  type Look = [top: number, sentence: number, ticket: number];
  const open = async (days: string, reduced = false, width = 390) => {
    await page?.close();
    page = await harness.open(`mode=coming&days=${days}`, width);
    await page.emulateMedia({
      reducedMotion: reduced ? "reduce" : "no-preference",
    });
    await page.waitForTimeout(400);
    return page;
  };

  it.each([390, 1280])(
    "on the person's own change the strip glides, at %s",
    async (width) => {
      const p = await open("a", false, width);
      const there = await p.evaluate<number>(strip);
      const seen = await film<Look>(p, `window.mine("")`, look);
      const under = seen.at(-1)?.[0] ?? 0;
      // The sentence's line and the 12px under it.
      expect(under - there).toBeCloseTo(34, 0);
      expect(seen[0]?.[0]).toBeCloseTo(there, 0);
      const tops = seen.map(([top]) => top);
      expect(strictly(tops, there, under)).toBe(true);
      expect(seen.at(-1)?.slice(1)).toEqual([1, 0]);
      const back = await film<Look>(p, `window.mine("a")`, look);
      expect(back[0]?.[0]).toBeCloseTo(under, 0);
      expect(
        strictly(
          back.map(([top]) => top),
          there,
          under,
        ),
      ).toBe(true);
      expect(
        strictly(
          back.map(([, , w]) => w),
          0,
          back.at(-1)?.[2] ?? 0,
        ),
      ).toBe(true);
      expect(back.at(-1)?.[0]).toBeCloseTo(there, 0);
      expect(back.at(-1)?.[1]).toBe(0);
    },
  );
  it.each([
    ["a sync's", "sync", false],
    ["reduced, the person's", "mine", true],
  ] as const)("%s change only fades it", async (_, act, reduced) => {
    const p = await open("a", reduced);
    const there = await p.evaluate<number>(strip);
    for (const days of ["", "a"]) {
      const seen = await film<Look>(p, `window.${act}("${days}")`, look);
      const tops = seen.map(([top]) => top);
      expect(strictly(tops, there, there + 34)).toBe(false);
      expect(
        strictly(
          seen.map(([, said]) => said * 100),
          0,
          100,
        ),
      ).toBe(true);
    }
  });
  it("is at rest when first shown, and where Back leads to a sync's change", async () => {
    const p = await open("");
    const rest = `[document.getAnimations().length, ${look}]`;
    const [plays, [top, said]] = await p.evaluate<[number, Look]>(rest);
    expect([plays, said]).toEqual([0, 1]);
    await p.evaluate("history.pushState({}, '', '#sheet')");
    await p.evaluate("history.back()");
    await p.waitForTimeout(100);
    const seen = await film<Look>(p, `window.sync("a")`, look);
    for (const [at, said] of seen) {
      expect(at).toBeCloseTo(top - 34, 0);
      expect(said).toBe(0);
    }
  });
  it("undone before it is over, it turns back from where it is", async () => {
    const p = await open("a");
    const there = await p.evaluate<number>(strip);
    await p.evaluate(`void window.mine("")`);
    await p.waitForTimeout(60);
    await p.evaluate(`window.mine("a")`);
    await p.waitForTimeout(500);
    const [top, said] = await p.evaluate<Look>(look);
    expect(top).toBeCloseTo(there, 0);
    expect(said).toBe(0);
    expect(await p.locator("[data-day]").count()).toBe(1);
  });
});

describe("a page Next kept comes back at rest", () => {
  const playing = `[document.getAnimations().filter((a) => a.playState === "running" || a.playState === "paused").map((a) => a.animationName ?? a.transitionProperty ?? a.id ?? "js").join(), document.querySelectorAll("[data-row-out]").length, document.getElementById("end").getBoundingClientRect().top]`;
  it.each([false, true])("as it was left, reduced: %s", async (reduced) => {
    const p = await at("kept", reduced);
    await p.evaluate("window.open(true)");
    await p.waitForTimeout(400);
    const [, , end] = await p.evaluate<[string, number, number]>(playing);
    await p.evaluate("window.away(true)");
    await p.waitForTimeout(50);
    const seen = await film(p, "window.away(false)", playing);
    for (const frame of seen) expect(frame).toEqual(["", 0, end]);
  });
  it.each([false, true])(
    "with what changed meanwhile, reduced: %s",
    async (reduced) => {
      const p = await at("kept", reduced);
      await p.evaluate("window.open(true)");
      // Left before its entrance has settled, too.
      await p.evaluate("window.away(true)");
      await p.evaluate("window.value(6)");
      await p.waitForTimeout(400);
      const seen = await film(p, "window.away(false)", playing);
      const end = seen.at(-1)?.[2 as never];
      for (const frame of seen) expect(frame).toEqual(["", 0, end]);
    },
  );
  it.each([false, true])(
    "with what opened meanwhile, seen there before: %s",
    async (seenThere) => {
      // Its address says another month while it is hidden (WR30).
      const p = await at("kept");
      if (seenThere) {
        await p.evaluate("window.open(true)");
        await p.waitForTimeout(400);
      }
      await p.evaluate("window.away(true)");
      await p.evaluate("window.open(false)");
      await p.evaluate("window.open(true)");
      const back = await film(p, "window.away(false)", playing);
      const end = back.at(-1)?.[2 as never];
      for (const frame of back) expect(frame).toEqual(["", 0, end]);
    },
  );
  it("and what opens after it still moves", async () => {
    const p = await at("kept");
    await p.evaluate("window.away(true)");
    await p.evaluate("window.away(false)");
    const top = `document.getElementById("end").getBoundingClientRect().top`;
    const before = await p.evaluate<number>(top);
    for (const [open, from, to] of [
      [true, before, before + 88],
      [false, before + 88, before],
      [true, before, before + 88],
    ] as const) {
      const seen = await film<number>(p, `window.open(${open})`, top);
      expect(seen[0]).toBeCloseTo(from, 0);
      expect(seen.at(-1)).toBeCloseTo(to, 0);
      expect(strictly(seen, from, to)).toBe(true);
    }
  });
});

describe("a pot's page (M4)", () => {
  const sizes = `["later", "level"].map((k) => document.querySelector(".obj-pot-" + k + ":not([data-row-out])").getBoundingClientRect().height)`;
  it("a sync takes its new levels at once", async () => {
    const p = await at("trial");
    const seen = await film<number[]>(
      p,
      "window.pot({ level: 0.5, later: 0.9 })",
      sizes,
    );
    expect(new Set(seen.map(String)).size).toBe(1);
  });
  it("a trial moves the later one alone, over 250ms", async () => {
    const p = await at("trial");
    const seen = await film<number[]>(
      p,
      `window.pot({ level: 0.4, later: 0.9, trial: "100" })`,
      sizes,
    );
    const later = seen.map(([l]) => l as number);
    expect(strictly(later, later[0] as number, later.at(-1) as number)).toBe(
      true,
    );
    expect(later[9]).toBeLessThan(later.at(-1) as number);
    expect(new Set(seen.map(([, l]) => l)).size).toBe(1);
  });
});

it("a disclosure clips only while it moves, so a halo in it is whole", async () => {
  const p = await at("details");
  const clip = `[getComputedStyle(document.querySelector("#details"), "::details-content").overflowX, getComputedStyle(document.querySelector("#details > div")).overflowX]`;
  // In real time: `getAnimations` doesn't list a `::details-content`'s.
  const after = (open: boolean) =>
    p.evaluate<string[]>(
      `(document.querySelector("#details").open = ${open}, ${clip})`,
    );
  expect(await after(true)).toEqual(["clip", "visible"]);
  await p.waitForTimeout(500);
  expect(await p.evaluate(clip)).toEqual(["visible", "visible"]);
  expect(await after(false)).toEqual(["clip", "visible"]);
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
  it("a row removed before their motion is there just goes; the next one leaves", async () => {
    await page?.close();
    let arrive = () => {};
    const late = new Promise<void>((go) => {
      arrive = go;
    });
    page = await harness.open("mode=rows", 390, (p) =>
      p.route("**/row-fades-run.ts*", async (route) => {
        await late;
        await route.continue();
      }),
    );
    const p = page;
    await p.emulateMedia({ reducedMotion: "no-preference" });
    const rows = `[document.getElementById("row-a") !== null, document.getElementById("row-b") !== null, ${out}]`;
    await p.evaluate(`window.write(["b"])`);
    expect(await p.evaluate(rows)).toEqual([false, true, 0]);
    arrive();
    await p.waitForTimeout(500);
    expect(await p.evaluate(rows)).toEqual([false, true, 0]);
    const next = await film<number>(p, "window.write([])", out);
    expect(next[0]).toBe(1);
    expect(next.at(-1)).toBe(0);
  });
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
  it("Add's line picker fades the lines each letter brings and takes", async () => {
    const p = await at("picker");
    const field = p.getByRole("searchbox").or(p.getByRole("textbox")).first();
    await field.waitFor();
    const plays = `[...document.querySelectorAll("dialog [data-row-part]")].filter((el) => el.getAnimations().some((a) => a.id === "row-in")).length`;
    const type = (word: string) =>
      `(() => { const el = document.querySelector("dialog input"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, "${word}"); el.dispatchEvent(new Event("input", { bubbles: true })); })()`;
    const both = `[document.querySelectorAll("dialog [data-row-out]").length, ${plays}]`;
    const narrowed = await film<number[]>(p, type("cour"), both);
    expect(narrowed[0]?.[0]).toBeGreaterThan(0);
    expect(narrowed.at(-1)?.[0]).toBe(0);
    const back = await film<number[]>(p, type(""), both);
    expect(back[0]?.[1]).toBeGreaterThan(0);
  });
  it.each([false, true])(
    "search and the header cross-fade, the dock with them, reduced: %s",
    async (reduced) => {
      const p = await at("search", reduced);
      const look = `[
      document.querySelector("[data-row-out]")?.textContent ?? "",
      Number(getComputedStyle(document.querySelector("[data-row-out]") ?? document.body).opacity) * 100,
      Number(getComputedStyle(document.getElementById(document.getElementById("bar") ? "bar" : "header")).opacity) * 100,
      Number(getComputedStyle(document.getElementById("dock")).opacity) * 100,
      document.querySelector("[data-row-out]")?.getBoundingClientRect().top ?? 0,
      document.activeElement.id,
    ]`;
      const opening = await film<
        [string, number, number, number, number, string]
      >(p, "window.at({ on: true })", look);
      expect(opening[0]?.[0]).toBe("Décembre");
      for (const part of [1, 2, 3] as const)
        expect(
          strictly(
            opening.map((f) => f[part]),
            0,
            100,
          ),
        ).toBe(true);
      // Where it stood; and the field has the focus from the first frame.
      for (const f of opening) expect([f[4], f[5]]).toEqual([0, "field"]);
      expect(opening.at(-1)?.slice(0, 4)).toEqual(["", 100, 100, 0]);
      const closing = await film<[string, number, number, number]>(
        p,
        "window.at({})",
        look,
      );
      for (const part of [1, 2, 3] as const)
        expect(
          strictly(
            closing.map((f) => f[part]),
            0,
            100,
          ),
        ).toBe(true);
      // A detail has its own way in and out: the header isn't part of it.
      const detail = await film<[string]>(p, "window.at({ page: true })", look);
      const back = await film<[string, number, number]>(
        p,
        "window.at({})",
        look,
      );
      expect([...detail, ...back].every((f) => f[0] === "")).toBe(true);
      expect(back[0]?.[2]).toBe(100);
    },
  );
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

describe("the month's header", () => {
  const tall = `document.getElementById("header").offsetHeight`;
  const settle = (p: Page) => p.waitForTimeout(350);
  const frames = (p: Page, act: string) =>
    p.evaluate<number[]>(`(async () => {
      ${act};
      const seen = [];
      for (let i = 0; i < 20; i++) { await new Promise((go) => requestAnimationFrame(() => setTimeout(go))); seen.push(${tall}); }
      return seen;
    })()`);
  it("eases as the person scrolls", async () => {
    const p = await at("header");
    const full = await p.evaluate<number>(tall);
    await p.mouse.move(100, 300);
    await p.mouse.wheel(0, 1);
    const seen = await frames(p, "window.scrollTo(0, 300)");
    await settle(p);
    expect(strictly(seen, full, await p.evaluate<number>(tall))).toBe(true);
  });
  it("is compact at once on a page restored where it was", async () => {
    const p = await at("header");
    const seen = await frames(p, "window.go({ page: false, y: 300 })");
    await settle(p);
    expect(new Set(seen)).toEqual(new Set([await p.evaluate<number>(tall)]));
  });
  it("and back from a detail, whose top was on screen; full again at the top", async () => {
    const p = await at("header");
    await p.mouse.move(100, 300);
    await p.mouse.wheel(0, 300);
    await settle(p);
    const compact = await p.evaluate<number>(tall);
    const row = `document.getElementById("end").getBoundingClientRect().top`;
    const y = await p.evaluate<number>("scrollY");
    const before = await p.evaluate<number>(row);
    await p.evaluate("window.go({ page: true, y: 0 })");
    await settle(p);
    await p.mouse.down();
    await p.mouse.up();
    const back = await frames(p, `window.go({ page: false, y: ${y} })`);
    expect(new Set(back)).toEqual(new Set([compact]));
    expect(await p.evaluate<number>(row)).toBeCloseTo(before, 0);
    await p.evaluate("window.go({ page: true, y: 0 })");
    await settle(p);
    const top = await frames(p, "window.go({ page: false, y: 0 })");
    expect(new Set(top).size).toBe(1);
    expect(top[0]).toBeGreaterThan(compact);
  });
});

describe("the month's name changes with its month (navigation.month)", () => {
  const words = `[".month-name", ".month-range"].map((s) => { const el = document.querySelector(s); const look = getComputedStyle(el); return [el.textContent, Number(look.opacity), parseFloat(look.translate) || 0]; })`;
  type Look = [string, number, number][];
  it.each([
    ["2027-01", 1],
    ["2026-11", -1],
  ])("%s comes in from its side", async (month, side) => {
    const p = await at("months");
    const seen = await film<Look>(
      p,
      `window.month({ month: "${month}" })`,
      words,
    );
    for (const i of [0, 1]) {
      expect(seen[0]?.[i]?.[1]).toBeLessThan(0.1);
      expect((seen[0]?.[i]?.[2] ?? 0) * Number(side)).toBeGreaterThan(8);
      expect(seen.at(-1)?.[i]?.slice(1)).toEqual([1, 0]);
    }
  });
  it("fades in place under reduced motion", async () => {
    const p = await at("months", true);
    const seen = await film<Look>(
      p,
      `window.month({ month: "2027-01" })`,
      words,
    );
    expect(seen[0]?.[0]?.[1]).toBeLessThan(0.1);
    expect(new Set(seen.map((s) => s[0]?.[2]))).toEqual(new Set([0]));
  });
  it("is at rest on arrival, and when it changed while its page was hidden", async () => {
    const p = await at("months");
    await p.evaluate(`window.month({ month: "2026-12", away: true })`);
    await p.evaluate(`window.month({ month: "2027-01", away: true })`);
    const seen = await film<Look>(
      p,
      `window.month({ month: "2027-01" })`,
      words,
    );
    expect(new Set(seen.map((s) => s[0]?.[1]))).toEqual(new Set([1]));
  });
});

describe("a menu whose owner goes as it closes", () => {
  const copy = `document.querySelector("body > .pocket-menu[inert]")`;
  const open = async (reduced = false) => {
    const p = await at("owner", reduced);
    await p.click("[aria-haspopup=menu]");
    await p.waitForTimeout(500);
    return p;
  };
  it.each([false, true])("still fades out, reduced: %s", async (reduced) => {
    const p = await open(reduced);
    const box = await p.evaluate(
      `document.querySelector(".pocket-menu").getBoundingClientRect().toJSON()`,
    );
    const seen = await film<[number, unknown, number] | null>(
      p,
      `(window.gone = true, document.querySelector(".pocket-menu .text-error").click())`,
      `${copy} && [Number(getComputedStyle(${copy}).opacity), ${copy}.getBoundingClientRect().toJSON(), ${copy}.querySelectorAll("[id]").length]`,
    );
    expect(seen[0]?.slice(1)).toEqual([box, 0]);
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
  it("leaves nothing once it has closed, or was never open", async () => {
    const p = await open();
    await p.keyboard.press("Escape");
    await p.waitForTimeout(400);
    await p.evaluate("window.show(false)");
    expect(await p.evaluate(`${copy} === null`)).toBe(true);
    await p.evaluate("window.show(true)");
    await p.evaluate("window.show(false)");
    expect(await p.evaluate(`${copy} === null`)).toBe(true);
  });
});

it("a panel clips what it holds only while it moves: a focus ring isn't cut", async () => {
  const p = await at("panel");
  const clip = `getComputedStyle(document.querySelector("#panel > div")).overflowY`;
  expect(await p.evaluate(clip)).toBe("visible");
  await p.evaluate("window.open(false)");
  await p.waitForTimeout(400);
  expect(await p.evaluate(clip)).not.toBe("visible");
  const seen = await film<string>(p, "window.open(true)", clip);
  expect(seen[0]).not.toBe("visible");
  expect(seen[4]).not.toBe("visible");
  expect(seen.at(-1)).toBe("visible");
});

it("a write that changes the filter too brings other rows: none opens", async () => {
  const p = await at("many");
  const ids = `[...document.querySelectorAll("li")].flatMap((el) => el.getAnimations().map((a) => a.id)).join()`;
  const own = await film<string>(
    p,
    `window.mine({ keys: "b", n: 3, query: "" })`,
    ids,
  );
  expect(own[0]).toContain("row-open");
  const other = await film<string>(
    p,
    `window.mine({ keys: "c", n: 4, query: "pain" })`,
    ids,
  );
  expect(other[0]).toBe("row-in");
});

it("the setup's mark travels to the next step", async () => {
  const p = await at("steps");
  const left = (i: number) =>
    `document.querySelector("#root [aria-hidden]").children[1].children[${i}].getBoundingClientRect().left`;
  const first = await p.evaluate<number>(left(0));
  const second = await p.evaluate<number>(left(1));
  const seen = await film<number>(p, "window.step(2)", left(1));
  expect(seen[0]).toBeCloseTo(first, 0);
  expect(strictly(seen, first, second)).toBe(true);
  expect(seen.at(-1)).toBeCloseTo(second, 0);
});

it("an error that quotes a recovery word opens its room, and leaves at once", async () => {
  const p = await at("word");
  expect(await p.locator("#root").textContent()).toContain("abeile");
  await p.evaluate("window.wrong(false)");
  expect(await p.locator("#root").textContent()).not.toContain("abeile");
  const height = await p.evaluate(`(async () => {
    window.wrong(true);
    while (!document.querySelector("[id$=-support] > span")) await new Promise((done) => setTimeout(done));
    return document.querySelector("[id$=-support] > span").getBoundingClientRect().height;
  })()`);
  expect(height).toBeLessThan(8);
});

it("the same rows aren't measured again", async () => {
  const p = await at("many");
  const reads = (rows: object) =>
    p.evaluate<number>(`(() => {
      const own = Element.prototype.getBoundingClientRect;
      let n = 0;
      Element.prototype.getBoundingClientRect = function () { n += this.tagName === "LI"; return own.call(this); };
      window.rows(${JSON.stringify(rows)});
      Element.prototype.getBoundingClientRect = own;
      return n;
    })()`);
  expect(await reads({ keys: "a", n: 2 })).toBe(0);
  expect(await reads({ keys: "b", n: 3 })).toBeGreaterThan(0);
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
