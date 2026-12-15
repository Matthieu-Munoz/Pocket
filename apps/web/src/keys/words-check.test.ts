// The kept words checked against the Pocket's envelope when Réglages opens
// and when the page comes back (Y5).
import { describe, expect, it } from "vitest";
import { watchWordsCheck } from "./words-check";

function page(visible = true) {
  const listeners = new Set<() => void>();
  return {
    doc: {
      get visibilityState() {
        return visible ? ("visible" as const) : ("hidden" as const);
      },
      addEventListener: (_: "visibilitychange", l: () => void) => {
        listeners.add(l);
      },
      removeEventListener: (_: "visibilitychange", l: () => void) => {
        listeners.delete(l);
      },
    },
    show: () => {
      visible = true;
      for (const l of listeners) l();
    },
    hide: () => {
      visible = false;
      for (const l of listeners) l();
    },
    listeners,
  };
}

describe("watchWordsCheck", () => {
  it("checks at once, then each time the page comes back; never while hidden; a failure is quiet", async () => {
    const p = page();
    let checks = 0;
    const stop = watchWordsCheck(async () => {
      checks++;
      throw new Error("offline");
    }, p.doc);
    expect(checks).toBe(1);
    await new Promise((r) => setTimeout(r, 0));
    p.hide();
    expect(checks).toBe(1);
    p.show();
    expect(checks).toBe(2);
    stop();
    expect(p.listeners.size).toBe(0);
    p.show();
    expect(checks).toBe(2);
  });

  it("one check at a time: a return while one runs doesn't start another", async () => {
    const p = page();
    let checks = 0;
    let finish = () => {};
    watchWordsCheck(() => {
      checks++;
      return new Promise<void>((r) => (finish = r));
    }, p.doc);
    p.hide();
    p.show();
    expect(checks).toBe(1);
    finish();
    await new Promise((r) => setTimeout(r, 0));
    p.hide();
    p.show();
    expect(checks).toBe(2);
  });
});
