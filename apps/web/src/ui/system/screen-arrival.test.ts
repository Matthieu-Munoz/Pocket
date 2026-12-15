// Screen arrival (06-motion § Screen arrival, WS-P2): once per navigation,
// forward or to a tab, and on first load once the store shows the budget;
// never on back, a refresh of the same screen, a sync or a data update.
import { describe, expect, it } from "vitest";
import {
  ArrivalTracker,
  arrivalStale,
  replayArrival,
  watchTraversals,
} from "./screen-arrival-logic";

describe("ArrivalTracker", () => {
  it("first load: arrives once the store can show the screen, not while it opens", () => {
    const t = new ArrivalTracker();
    expect(t.next(null, false)).toBe(false);
    expect(t.next("/plan", false)).toBe(true);
  });

  it("a navigation to another screen arrives; the same screen again (a sync, a query) does not", () => {
    const t = new ArrivalTracker();
    t.next("/", false);
    expect(t.next("/", false)).toBe(false);
    expect(t.next("/activity", false)).toBe(true);
    expect(t.next("/activity", false)).toBe(false);
  });

  it("back never arrives, and the next forward navigation does", () => {
    const t = new ArrivalTracker();
    t.next("/", false);
    t.next("/plan", false);
    expect(t.next("/", true)).toBe(false);
    expect(t.next("/settings", false)).toBe(true);
  });

  it("a back the store wasn't ready for is still a back", () => {
    const t = new ArrivalTracker();
    t.next("/", false);
    expect(t.next(null, true)).toBe(false);
    expect(t.next("/plan", true)).toBe(false);
  });
});

describe("cameBack", () => {
  it("is whether the current history entry was reached by a traversal", () => {
    const nav = new EventTarget() as EventTarget & {
      currentEntry: { key: string };
    };
    nav.currentEntry = { key: "a" };
    const back = watchTraversals(nav);
    expect(back()).toBe(false);
    // A link: a new entry, no traversal.
    nav.currentEntry = { key: "b" };
    expect(back()).toBe(false);
    // Back to the first entry.
    const traverse = Object.assign(new Event("navigate"), {
      navigationType: "traverse",
      destination: { key: "a" },
    });
    nav.dispatchEvent(traverse);
    nav.currentEntry = { key: "a" };
    expect(back()).toBe(true);
    // A link from there: a new entry again.
    nav.currentEntry = { key: "c" };
    expect(back()).toBe(false);
  });
});

describe("cameBack without the Navigation API (WF-1)", () => {
  it("a popstate to the current URL is a back; the next URL change isn't", () => {
    const win = Object.assign(new EventTarget(), {
      location: { href: "https://pocket.test/activity" },
    });
    const back = watchTraversals(undefined, win);
    expect(back()).toBe(false);
    // A link to Plan, then back to Activité.
    win.location.href = "https://pocket.test/plan";
    expect(back()).toBe(false);
    win.location.href = "https://pocket.test/activity";
    win.dispatchEvent(new Event("popstate"));
    expect(back()).toBe(true);
    // A tab to Plan, then a link to Activité again: forward, it arrives.
    win.location.href = "https://pocket.test/plan";
    expect(back()).toBe(false);
    win.location.href = "https://pocket.test/activity";
    expect(back()).toBe(false);
  });
});

describe("replayArrival", () => {
  type Fake = {
    name: string;
    classList: { add(c: string): void; remove(c: string): void };
    style: {
      setProperty(n: string, v: string): void;
      removeProperty(n: string): void;
    };
    readonly offsetWidth: number;
    getAnimations(): { finished: Promise<unknown> }[];
    children: Fake[];
  };
  function tree(shape: (string | [string, ...unknown[]])[] = []) {
    const log: string[] = [];
    const ends: (() => void)[] = [];
    const node = (name: string, children: Fake[] = []): Fake => ({
      name,
      classList: {
        add: (c) => log.push(`${name}+${c}`),
        remove: (c) => log.push(`${name}-${c}`),
      },
      style: {
        setProperty: (n, v) => log.push(`${name}${n}=${v}`),
        removeProperty: (n) => log.push(`${name}${n}=`),
      },
      get offsetWidth() {
        log.push("reflow");
        return 0;
      },
      getAnimations: () => [
        {
          finished: new Promise<unknown>((resolve) => {
            ends.push(() => resolve(undefined));
          }),
        },
      ],
      children,
    });
    const rows = shape.map((n) => node(String(n)));
    // The page's one wrapper, then its rows.
    const el = node("screen", [node("page", rows)]);
    return { el, log, ends };
  }
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it("its rows rise one after another, --i each (06-motion: stagger-list, capped in CSS)", () => {
    const { el, log } = tree(["a", "b", "c"]);
    replayArrival(el);
    expect(log.filter((l) => l.includes("--i="))).toEqual([
      "a--i=0",
      "b--i=1",
      "c--i=2",
    ]);
    expect(log.filter((l) => l.includes("+"))).toEqual([
      "a+pocket-arrive",
      "b+pocket-arrive",
      "c+pocket-arrive",
    ]);
    // One reflow restarts them all.
    expect(log.filter((l) => l === "reflow")).toHaveLength(1);
  });

  it("skips what isn't drawn: a route kept hidden beside the page", () => {
    const { el, log } = tree(["a", "b"]);
    const page = el.children[0] as Fake & { checkVisibility?: () => boolean };
    const hidden = { ...page, name: "hidden", checkVisibility: () => false };
    el.children = [hidden, page];
    replayArrival(el);
    expect(log.filter((l) => l.includes("+"))).toEqual([
      "a+pocket-arrive",
      "b+pocket-arrive",
    ]);
  });

  it("a display: contents wrapper is passed through: its children are rows", () => {
    const { el, log } = tree(["h1", "h2", "a", "b"]);
    const page = el.children[0] as Fake;
    const [h1, h2, a, b] = page.children as [Fake, Fake, Fake, Fake];
    const header = {
      ...page,
      name: "header",
      display: "contents",
      checkVisibility: () => false,
      children: [h1, h2],
    };
    page.children = [header, a, b];
    replayArrival(
      el,
      (n) => (n as { display?: string }).display === "contents",
    );
    expect(log.filter((l) => l.includes("--i="))).toEqual([
      "h1--i=0",
      "h2--i=1",
      "a--i=2",
      "b--i=3",
    ]);
  });

  it("is stale once the page swapped its rows (a skeleton for the content)", () => {
    const { el } = tree(["a", "b"]);
    const page = el.children[0] as Fake & { isConnected?: boolean };
    for (const row of page.children)
      Object.assign(row, { isConnected: true, closest: () => ({}) });
    replayArrival(el);
    expect(arrivalStale(el)).toBe(false);
    Object.assign(page.children[0] as Fake, { isConnected: false });
    expect(arrivalStale(el)).toBe(true);
  });

  it("isn't stale when a sync replaces or removes a row of the content (WS-P2)", () => {
    const { el } = tree(["a", "b"]);
    const page = el.children[0] as Fake;
    for (const row of page.children)
      Object.assign(row, {
        isConnected: true,
        closest: () => null,
        querySelector: () => null,
      });
    replayArrival(el);
    Object.assign(page.children[0] as Fake, { isConnected: false });
    expect(arrivalStale(el)).toBe(false);
  });

  it("a screen of one block arrives whole", () => {
    const { el, log } = tree([]);
    replayArrival(el);
    expect(log.filter((l) => l.includes("+"))).toEqual([
      "screen+pocket-arrive",
    ]);
  });

  it("takes the class and --i off once every row has arrived", async () => {
    const { el, log, ends } = tree(["a", "b"]);
    replayArrival(el);
    ends[0]?.();
    await tick();
    expect(log.at(-1)).toBe("b+pocket-arrive");
    ends[1]?.();
    await tick();
    // Nothing left filled once it ends (a kept `translate` would make the
    // screen the containing block of its fixed parts).
    expect(log.slice(-4)).toEqual([
      "a-pocket-arrive",
      "a--i=",
      "b-pocket-arrive",
      "b--i=",
    ]);
  });

  it("a newer arrival keeps its class when the older one ends", async () => {
    const { el, log, ends } = tree(["a"]);
    replayArrival(el);
    replayArrival(el);
    const count = log.length;
    ends[0]?.();
    await tick();
    expect(log.length).toBe(count);
    ends[1]?.();
    await tick();
    expect(log.at(-1)).toBe("screen--i=");
  });
});
