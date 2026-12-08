import { describe, expect, it } from "vitest";
import {
  type LinkClick,
  leavingHref,
  TraversalGuard,
} from "./leave-guard-logic";

const here = "https://pocket.test/plan?line=3";
const click = (over: Partial<LinkClick> = {}): LinkClick => ({
  href: "/accounts",
  button: 0,
  modified: false,
  defaultPrevented: false,
  ...over,
});

describe("leavingHref (patterns § Leaving unsaved changes, Web)", () => {
  it("catches a plain click on a link to another page of the app", () => {
    expect(leavingHref(click(), here)).toBe("/accounts");
    expect(leavingHref(click({ href: "/plan?month=2027-01" }), here)).toBe(
      "/plan?month=2027-01",
    );
  });

  it("lets through what doesn't leave the screen in this tab", () => {
    expect(leavingHref(click({ href: "/plan?line=3" }), here)).toBeNull();
    expect(leavingHref(click({ href: "#contenu" }), here)).toBeNull();
    expect(leavingHref(click({ target: "_blank" }), here)).toBeNull();
    expect(leavingHref(click({ download: true }), here)).toBeNull();
    expect(leavingHref(click({ modified: true }), here)).toBeNull();
    expect(leavingHref(click({ button: 1 }), here)).toBeNull();
    expect(leavingHref(click({ defaultPrevented: true }), here)).toBeNull();
    expect(
      leavingHref(click({ href: "https://example.org/" }), here),
    ).toBeNull();
  });
});

describe("TraversalGuard (browser back and forward with unsaved changes)", () => {
  /** A session history of entries 0..last, at `index`, that moves on go(). */
  const history = (index: number, last: number) => {
    const h = {
      index,
      calls: [] as number[],
      go(delta: number) {
        h.calls.push(delta);
        const to = h.index + delta;
        if (to >= 0 && to <= last) h.index = to;
      },
    };
    return h;
  };

  it("lets every step through while nothing is unsaved", () => {
    const h = history(1, 2);
    const guard = new TraversalGuard(1, h);
    expect(guard.popped(0, false)).toBe("pass");
    expect(guard.popped(1, false)).toBe("pass");
    expect(h.calls).toEqual([]);
  });

  it("undoes a Back, then takes it again on Abandonner", () => {
    // /activity (0) → /plan?line=1 (1), dirty, Back.
    const h = history(0, 1);
    const guard = new TraversalGuard(1, h);
    const asked = guard.popped(0, true);
    expect(h.calls).toEqual([1]);
    expect(guard.popped(h.index, true)).toBe("swallow");
    if (typeof asked !== "object") throw new Error("expected a question");
    asked.retake();
    expect(h.calls).toEqual([1, -1]);
    expect(h.index).toBe(0);
    expect(guard.popped(h.index, false)).toBe("pass");
  });

  it("undoes a Forward backwards, and Abandonner goes forward again", () => {
    // /plan?line=1 (0), /activity (1); Back to 0 (clean), edit, then Forward.
    const h = history(1, 1);
    const guard = new TraversalGuard(1, h);
    h.index = 0;
    expect(guard.popped(0, false)).toBe("pass");
    h.index = 1;
    const asked = guard.popped(1, true);
    expect(h.calls).toEqual([-1]);
    expect(h.index).toBe(0);
    expect(guard.popped(h.index, true)).toBe("swallow");
    // Continuer l’édition: the next real Back or Forward still asks.
    h.index = 1;
    expect(typeof guard.popped(1, true)).toBe("object");
    expect(guard.popped(0, true)).toBe("swallow");
    if (typeof asked !== "object") throw new Error("expected a question");
    asked.retake();
    expect(h.index).toBe(1);
    expect(guard.popped(h.index, false)).toBe("pass");
  });

  it("undoes a jump of several entries by the same count", () => {
    const h = history(0, 3);
    const guard = new TraversalGuard(3, h);
    const asked = guard.popped(0, true);
    expect(h.calls).toEqual([3]);
    expect(guard.popped(h.index, true)).toBe("swallow");
    if (typeof asked !== "object") throw new Error("expected a question");
    asked.retake();
    expect(h.calls).toEqual([3, -3]);
  });

  it("follows pushes, so the next step is measured from the new entry", () => {
    const h = history(2, 2);
    const guard = new TraversalGuard(0, h);
    guard.moved(2);
    guard.popped(1, true);
    expect(h.calls).toEqual([1]);
  });

  it("falls back to undoing a Back when the browser gives no index", () => {
    const h = history(0, 1);
    const guard = new TraversalGuard(null, h);
    guard.popped(null, true);
    expect(h.calls).toEqual([1]);
  });
});
