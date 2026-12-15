import { describe, expect, it, vi } from "vitest";
import {
  bezierPoints,
  dismissOnScreenChange,
  INITIAL_SNACKBAR,
  SCREEN_SETTLE_MS,
  SHORT_MS,
  showWhenReady,
  snackbarBottom,
  snackbarHeight,
  snackbarLift,
  snackbarPlace,
  snackbarReducer,
  snackbarTimeout,
  UNDO_MS,
} from "./model";

const undo = { label: "Annuler", onPress: vi.fn() };

describe("snackbar state (system-components § Snackbars, R2)", () => {
  it("shows one snackbar", () => {
    const s = snackbarReducer(INITIAL_SNACKBAR, {
      type: "show",
      request: { message: "Dépense enregistrée", action: undo },
    });
    expect(s.current?.message).toBe("Dépense enregistrée");
    expect(s.current?.action).toBe(undo);
    expect(s.current?.id).toBe(1);
  });

  it("replaces the current one instead of queuing behind it", () => {
    let s = snackbarReducer(INITIAL_SNACKBAR, {
      type: "show",
      request: { message: "Dépense supprimée", action: undo },
    });
    s = snackbarReducer(s, {
      type: "show",
      request: { message: "Dépense supprimée", action: undo },
    });
    expect(s.current?.id).toBe(2);
    // Nothing waits behind it: dismissing leaves no snackbar.
    s = snackbarReducer(s, { type: "dismiss" });
    expect(s.current).toBeNull();
  });

  it("a stale dismiss (an older snackbar's timer) leaves the new one alone", () => {
    let s = snackbarReducer(INITIAL_SNACKBAR, {
      type: "show",
      request: { message: "Un" },
    });
    s = snackbarReducer(s, { type: "show", request: { message: "Deux" } });
    s = snackbarReducer(s, { type: "dismiss", id: 1 });
    expect(s.current?.message).toBe("Deux");
    s = snackbarReducer(s, { type: "dismiss", id: 2 });
    expect(s.current).toBeNull();
  });

  it("each show and each dismiss gives the native host a new key", () => {
    const a = snackbarReducer(INITIAL_SNACKBAR, {
      type: "show",
      request: { message: "Un" },
    });
    const b = snackbarReducer(a, { type: "dismiss" });
    const c = snackbarReducer(b, { type: "show", request: { message: "Un" } });
    const keys = new Set([INITIAL_SNACKBAR, a, b, c].map((s) => s.hostKey));
    expect(keys.size).toBe(4);
  });
});

describe("snackbarTimeout (system-components § Snackbars, Timing)", () => {
  it("8 s with an action, 4 s without", () => {
    expect(UNDO_MS).toBe(8000);
    expect(SHORT_MS).toBe(4000);
    expect(
      snackbarTimeout({
        hasAction: true,
        screenReader: false,
        recommended: (ms) => ms,
      }),
    ).toBe(8000);
    expect(
      snackbarTimeout({
        hasAction: false,
        screenReader: false,
        recommended: (ms) => ms,
      }),
    ).toBe(4000);
  });

  it("honours the system's Time to take action", () => {
    expect(
      snackbarTimeout({
        hasAction: true,
        screenReader: false,
        recommended: (ms) => Math.max(ms, 30000),
      }),
    ).toBe(30000);
  });

  it("an action stays while TalkBack is on (no timer)", () => {
    expect(
      snackbarTimeout({
        hasAction: true,
        screenReader: true,
        recommended: (ms) => ms,
      }),
    ).toBeNull();
    expect(
      snackbarTimeout({
        hasAction: false,
        screenReader: true,
        recommended: (ms) => ms,
      }),
    ).toBe(4000);
  });
});

describe("dismissOnScreenChange", () => {
  it("only under TalkBack, and not for the navigation that showed it", () => {
    expect(
      dismissOnScreenChange({
        screenReader: true,
        shownForMs: SCREEN_SETTLE_MS + 1,
      }),
    ).toBe(true);
    expect(dismissOnScreenChange({ screenReader: true, shownForMs: 100 })).toBe(
      false,
    );
    expect(
      dismissOnScreenChange({ screenReader: false, shownForMs: 60000 }),
    ).toBe(false);
  });
});

describe("placement", () => {
  it("sits above the dock (or the accessory) on the tabs, above the inset elsewhere", () => {
    // bars spec § Back-to-now accessory: snackbars stack above it, or
    // above the dock when it's hidden. `chrome` is chromeHeight's.
    expect(snackbarBottom({ inTabs: true, insetBottom: 24, chrome: 80 })).toBe(
      104,
    );
    expect(snackbarBottom({ inTabs: true, insetBottom: 24, chrome: 132 })).toBe(
      156,
    );
    expect(snackbarBottom({ inTabs: false, insetBottom: 24, chrome: 80 })).toBe(
      24,
    );
  });

  it("sits above the screen's fixed bottom panel, on the tabs or not (G-7)", () => {
    // Add's keypad: 4 rows of 72, 3 gaps of 8, 16 above and below, inset 24.
    for (const inTabs of [true, false])
      expect(
        snackbarBottom({ inTabs, insetBottom: 24, chrome: 80, panel: 368 }),
      ).toBe(368);
  });

  it("rides on the keyboard with the panel, whose inset goes behind it", () => {
    // BottomBar: 92 with the inset of 24; the keyboard is 300 tall. Open, the
    // bar's top is 300 + 92 - 24 from the edge.
    const bar = { bottom: 92, rides: true, behind: 24 };
    expect(snackbarLift({ ...bar, keyboard: 0, progress: 0 })).toBe(0);
    expect(snackbarLift({ ...bar, keyboard: 150, progress: 0.5 })).toBe(138);
    expect(snackbarLift({ ...bar, keyboard: 300, progress: 1 })).toBe(276);
  });

  it("goes above the keyboard when nothing rides on it", () => {
    const at = { bottom: 104, rides: false, behind: 0 };
    expect(snackbarLift({ ...at, keyboard: 0, progress: 0 })).toBe(0);
    expect(snackbarLift({ ...at, keyboard: 60, progress: 0.2 })).toBe(0);
    expect(snackbarLift({ ...at, keyboard: 300, progress: 1 })).toBe(196);
  });

  it("height: the shown snackbar plus its margin, 0 when none", () => {
    expect(snackbarHeight({ shown: false, measured: 56, margin: 8 })).toBe(0);
    expect(snackbarHeight({ shown: true, measured: 0, margin: 8 })).toBe(0);
    expect(snackbarHeight({ shown: true, measured: 48, margin: 8 })).toBe(56);
  });
});

// G-34: opening Add or a transaction, the dock is still drawn while the new
// screen comes in, so the snackbar stays above it.
describe("snackbarPlace (a screen coming in over the dock)", () => {
  const tabs = { key: "(tabs) /", name: "(tabs)", inTabs: true };
  const add = { key: "add /add", name: "add", inTabs: false };
  const ended = (name: string, count: number) => ({ name, count });
  const none = ended("", 0);
  const keypad = {};
  const atRest = snackbarPlace(null, {
    ...tabs,
    target: 104,
    panel: null,
    ended: none,
  });

  it("is where it should be at first, and follows the tabs' chrome", () => {
    expect(atRest).toMatchObject({ bottom: 104, moving: false });
    expect(
      snackbarPlace(atRest, {
        ...tabs,
        target: 156,
        panel: null,
        ended: none,
      }),
    ).toMatchObject({ bottom: 156, moving: false });
  });

  it("keeps its place, untouchable, until the new screen has come in", () => {
    const i = { ...add, target: 24, panel: null };
    const leaving = snackbarPlace(atRest, { ...i, ended: none });
    expect(leaving).toMatchObject({ bottom: 104, moving: true });
    // The tabs' own transition ending isn't the new screen's.
    const still = snackbarPlace(leaving, { ...i, ended: ended("(tabs)", 1) });
    expect(still).toMatchObject({ bottom: 104, moving: true });
    expect(
      snackbarPlace(still, { ...i, ended: ended("add", 2) }),
    ).toMatchObject({ bottom: 24, moving: false });
  });

  it("goes straight above a panel it knows: Add's keypad, opened before", () => {
    const open = (was: typeof atRest, count: number) => {
      const i = { ...add, target: 24, panel: null };
      const coming = snackbarPlace(was, { ...i, ended: ended("add", count) });
      const said = snackbarPlace(coming, {
        ...add,
        target: 368,
        panel: keypad,
        ended: ended("add", count),
      });
      // Its second step has a lower panel, here before Add has come in: the
      // tallest is the one it opens on.
      const inside = snackbarPlace(said, {
        ...add,
        target: 140,
        panel: keypad,
        ended: ended("add", count),
      });
      const back = snackbarPlace(inside, {
        ...tabs,
        target: 104,
        panel: null,
        ended: ended("add", count + 1),
      });
      return { coming, back };
    };
    const first = open(atRest, 0);
    expect(first.coming).toMatchObject({ bottom: 104, moving: true });
    expect(first.back).toMatchObject({ bottom: 104, moving: false });
    expect(open(first.back, 1).coming).toMatchObject({
      bottom: 368,
      moving: true,
    });
  });

  it("the panel of the screen it leaves isn't the new screen's", () => {
    const transaction = {
      key: "transaction/[id] /transaction/1",
      name: "transaction/[id]",
      inTabs: false,
    };
    const onAdd = snackbarPlace(
      snackbarPlace(atRest, { ...add, target: 24, panel: null, ended: none }),
      { ...add, target: 368, panel: keypad, ended: ended("add", 1) },
    );
    // Add's keypad is still there as the route changes, then it goes.
    const i = { ...transaction, ended: ended("add", 1) };
    const late = snackbarPlace(onAdd, { ...i, target: 368, panel: keypad });
    expect(late).toMatchObject({ bottom: 368, moving: true, panels: {} });
    const gone = snackbarPlace(late, { ...i, target: 24, panel: null });
    expect(gone).toMatchObject({ bottom: 368, moving: true, panels: {} });
    // A panel of its own counts at once.
    expect(
      snackbarPlace(gone, { ...i, target: 92, panel: { its: "own" } }),
    ).toMatchObject({ bottom: 92, panels: { "transaction/[id]": 92 } });
  });

  it("never comes down onto the dock for a low panel it knows", () => {
    const was = { ...atRest, panels: { add: 60 } };
    expect(
      snackbarPlace(was, { ...add, target: 24, panel: null, ended: none }),
    ).toMatchObject({ bottom: 104, moving: true });
  });

  it("goes above the new screen's panel at once, touchable once it has come in", () => {
    const leaving = snackbarPlace(atRest, {
      ...add,
      target: 24,
      panel: null,
      ended: none,
    });
    const above = snackbarPlace(leaving, {
      ...add,
      target: 392,
      panel: keypad,
      ended: none,
    });
    expect(above).toMatchObject({ bottom: 392, moving: true });
    expect(
      snackbarPlace(above, {
        ...add,
        target: 392,
        panel: keypad,
        ended: ended("add", 1),
      }),
    ).toMatchObject({ bottom: 392, moving: false });
  });

  it("an earlier visit's transition doesn't end this one", () => {
    const before = ended("add", 3);
    expect(
      snackbarPlace(atRest, {
        ...add,
        target: 24,
        panel: null,
        ended: before,
      }),
    ).toMatchObject({ bottom: 104, moving: true });
  });

  it("back on the tabs it is above the dock at once", () => {
    const i = { ...add, target: 392, panel: keypad, ended: none };
    const onAdd = snackbarPlace(atRest, i);
    expect(
      snackbarPlace(onAdd, {
        ...tabs,
        target: 104,
        panel: null,
        ended: none,
      }),
    ).toMatchObject({ bottom: 104, moving: false });
  });

  it("is the same object while nothing changes", () => {
    const i = { ...add, target: 24, panel: null, ended: none };
    const leaving = snackbarPlace(atRest, i);
    expect(snackbarPlace(leaving, i)).toBe(leaving);
  });
});

describe("bezierPoints", () => {
  it("reads the exit token's curve", () => {
    expect(bezierPoints("cubic-bezier(0.3, 0, 0.8, 0.15)")).toEqual([
      0.3, 0, 0.8, 0.15,
    ]);
    expect(() => bezierPoints("linear(0, 1)")).toThrow();
  });
});

describe("showWhenReady (a freshly remounted native host)", () => {
  const noWait = () => Promise.resolve();
  const notBound = () =>
    Promise.reject(
      new Error("No handler registered for AsyncFunction 'showSnackbar'"),
    );

  it("retries until the Compose host has bound showSnackbar", async () => {
    let calls = 0;
    const show = () => {
      calls += 1;
      if (calls === 1) return undefined; // the ref isn't attached yet
      if (calls < 4) return notBound();
      return Promise.resolve("actionPerformed" as const);
    };
    const result = await showWhenReady({
      show,
      live: () => true,
      wait: noWait,
    });
    expect(result).toBe("actionPerformed");
    expect(calls).toBe(4);
  });

  it("gives up after its tries, and stops once the snackbar is replaced", async () => {
    let calls = 0;
    const never = () => {
      calls += 1;
      return notBound();
    };
    expect(
      await showWhenReady({
        show: never,
        live: () => true,
        wait: noWait,
        tries: 5,
      }),
    ).toBeNull();
    expect(calls).toBe(5);
    calls = 0;
    let live = true;
    const replaced = () => {
      calls += 1;
      live = false;
      return notBound();
    };
    expect(
      await showWhenReady({ show: replaced, live: () => live, wait: noWait }),
    ).toBeNull();
    expect(calls).toBe(1);
  });

  it("waits between tries", async () => {
    const waits: number[] = [];
    let calls = 0;
    await showWhenReady({
      show: () => (++calls < 3 ? notBound() : Promise.resolve("dismissed")),
      live: () => true,
      wait: (ms) => {
        waits.push(ms);
        return Promise.resolve();
      },
      delayMs: 16,
    });
    expect(waits).toEqual([16, 16]);
  });
});
