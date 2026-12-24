import { describe, expect, it } from "vitest";
import {
  type LinkClick,
  leavingHref,
  TraversalGuard,
} from "./leave-guard-logic";

const here = "https://pocket.test/plan#line=3";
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

  it("catches another record on the same page, and its list", () => {
    expect(leavingHref(click({ href: "/plan#line=4" }), here)).toBe(
      "/plan#line=4",
    );
    expect(leavingHref(click({ href: "/plan" }), here)).toBe("/plan");
  });

  it("lets through what doesn't leave the screen in this tab", () => {
    expect(leavingHref(click({ href: "/plan#line=3" }), here)).toBeNull();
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

  describe("with the Navigation API's navigate event", () => {
    /**
     * A browser with entries 0..last at `index`: each traversal fires
     * navigate (cancelable or not), then, unless the guard cancelled it,
     * moves and fires popstate. The page's own go() is queued, as the
     * browser runs it later, and is cancelable (page-initiated).
     */
    const browser = (index: number, last: number) => {
      const b = {
        index,
        dirty: false,
        calls: [] as number[],
        queued: [] as number[],
        guard: undefined as unknown as TraversalGuard,
        traverse(delta: number, cancelable: boolean) {
          if (
            b.guard.cancels({ navigationType: "traverse", cancelable }, b.dirty)
          )
            return "cancelled" as const;
          b.index = Math.min(last, Math.max(0, b.index + delta));
          return b.guard.popped(b.index, b.dirty);
        },
        go(delta: number) {
          b.calls.push(delta);
          b.queued.push(delta);
        },
        /** Runs the page's queued go() calls, in order. */
        flush() {
          const results = [];
          while (b.queued.length > 0) {
            results.push(b.traverse(b.queued.shift() as number, true));
          }
          return results;
        },
      };
      b.guard = new TraversalGuard(index, b);
      return b;
    };

    it("cancels a cancelable Back or Forward while dirty, and nothing else", () => {
      const b = browser(1, 1);
      const back = { navigationType: "traverse", cancelable: true };
      expect(b.guard.cancels(back, true)).toBe(true);
      expect(b.guard.cancels(back, false)).toBe(false);
      expect(b.guard.cancels({ ...back, cancelable: false }, true)).toBe(false);
      expect(b.guard.cancels({ ...back, navigationType: "push" }, true)).toBe(
        false,
      );
    });

    it("lets its own undo of an uncancelable Back through, then asks again on the next Back", () => {
      // /subscriptions (0) → /plan?line=1 (1), dirty; a Back the page can't cancel.
      const b = browser(1, 1);
      b.dirty = true;
      const asked = b.traverse(-1, false);
      expect(typeof asked).toBe("object");
      expect(b.calls).toEqual([1]);
      // The undo is page-initiated, so cancelable: the guard must not cancel it.
      expect(b.flush()).toEqual(["swallow"]);
      expect(b.index).toBe(1);
      // Continuer l’édition: the next Back still asks, and is undone again.
      expect(typeof b.traverse(-1, false)).toBe("object");
      expect(b.flush()).toEqual(["swallow"]);
      expect(b.index).toBe(1);
      // Abandonner: the step is taken again, and lands on /subscriptions.
      if (typeof asked !== "object") throw new Error("expected a question");
      asked.retake();
      expect(b.flush()).toEqual(["pass"]);
      expect(b.index).toBe(0);
    });

    it("lets its own retake through even if a screen is still dirty", () => {
      const b = browser(1, 1);
      b.dirty = true;
      const asked = b.traverse(-1, false);
      b.flush();
      if (typeof asked !== "object") throw new Error("expected a question");
      asked.retake();
      expect(b.flush()).toEqual(["pass"]);
      expect(b.index).toBe(0);
    });
  });

  describe("with a dialog open over a page with nothing unsaved (WB-30)", () => {
    it("cancels a Back, never a Forward", () => {
      const guard = new TraversalGuard(1, history(1, 2));
      const step = { navigationType: "traverse", cancelable: true };
      expect(guard.cancels({ ...step, to: 0 }, false, true)).toBe(true);
      expect(guard.cancels({ ...step, to: -1 }, false, true)).toBe(true);
      expect(guard.cancels({ ...step, to: 2 }, false, true)).toBe(false);
      expect(guard.cancels({ ...step, to: 0 }, false, false)).toBe(false);
    });

    it("undoes a Back it couldn't cancel, and lets a Forward through", () => {
      const h = history(0, 2);
      const guard = new TraversalGuard(1, h);
      expect(typeof guard.popped(0, false, true)).toBe("object");
      expect(h.calls).toEqual([1]);
      expect(guard.popped(h.index, false, false)).toBe("swallow");
      h.index = 2;
      expect(guard.popped(2, false, true)).toBe("pass");
      expect(h.calls).toEqual([1]);
    });
  });

  it("falls back to undoing a Back when the browser gives no index", () => {
    const h = history(0, 1);
    const guard = new TraversalGuard(null, h);
    guard.popped(null, true);
    expect(h.calls).toEqual([1]);
  });
});
