// Screen arrival (06-motion § Screen arrival, WS-P2): once per navigation,
// forward or to a tab, and on first load once the store shows the budget;
// never on back, a refresh of the same screen, a sync or a data update.
import { describe, expect, it } from "vitest";
import {
  ArrivalTracker,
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

describe("replayArrival", () => {
  function element() {
    const log: string[] = [];
    const ends: (() => void)[] = [];
    const el = {
      classList: {
        add: (c: string) => log.push(`+${c}`),
        remove: (c: string) => log.push(`-${c}`),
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
    };
    return { el, log, ends };
  }
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it("restarts the animation (class off, a reflow, class on), then takes the class off once it ends", async () => {
    const { el, log, ends } = element();
    replayArrival(el);
    expect(log).toEqual(["-pocket-arrive", "reflow", "+pocket-arrive"]);
    ends[0]?.();
    await tick();
    // Nothing left filled once it ends (a kept `translate` would make the
    // screen the containing block of its fixed parts).
    expect(log.at(-1)).toBe("-pocket-arrive");
  });

  it("a newer arrival keeps its class when the older one ends", async () => {
    const { el, log, ends } = element();
    replayArrival(el);
    replayArrival(el);
    const count = log.length;
    ends[0]?.();
    await tick();
    expect(log.length).toBe(count);
    ends[1]?.();
    await tick();
    expect(log.at(-1)).toBe("-pocket-arrive");
  });
});
