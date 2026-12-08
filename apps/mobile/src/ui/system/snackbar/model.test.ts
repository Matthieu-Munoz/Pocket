import { describe, expect, it, vi } from "vitest";
import {
  bezierPoints,
  dismissOnScreenChange,
  INITIAL_SNACKBAR,
  SCREEN_SETTLE_MS,
  SHORT_MS,
  snackbarBottom,
  snackbarHeight,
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
  it("sits above the navigation bar on the tabs, above the inset elsewhere", () => {
    expect(
      snackbarBottom({ inTabs: true, insetBottom: 24, navigationBar: 80 }),
    ).toBe(104);
    expect(
      snackbarBottom({ inTabs: false, insetBottom: 24, navigationBar: 80 }),
    ).toBe(24);
  });

  it("height: the shown snackbar plus its margin, 0 when none", () => {
    expect(snackbarHeight({ shown: false, measured: 56, margin: 8 })).toBe(0);
    expect(snackbarHeight({ shown: true, measured: 0, margin: 8 })).toBe(0);
    expect(snackbarHeight({ shown: true, measured: 48, margin: 8 })).toBe(56);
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
