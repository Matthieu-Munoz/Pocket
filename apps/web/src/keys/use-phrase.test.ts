// The words changed in one tab (made, noted, changed, a rotation): every
// other tab of the browser reads them again.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  onReturn,
  PHRASE_CHANNEL,
  phraseChanged,
  rereadWords,
} from "./use-phrase";

afterEach(() => vi.unstubAllGlobals());

describe("phraseChanged", () => {
  it("tells this tab and the browser's other tabs", async () => {
    const here = vi.fn();
    vi.stubGlobal("window", { dispatchEvent: here });
    const otherTab = new BroadcastChannel(PHRASE_CHANNEL);
    const heard = new Promise((resolve) => {
      otherTab.onmessage = (e) => resolve(e.data);
    });
    phraseChanged();
    expect(here).toHaveBeenCalled();
    await expect(heard).resolves.toBe("changed");
    otherTab.close();
  });
});

// Words changed on another device (Y5): the screens showing the words
// (/phrase, Réglages › Synchronisation) read them again, after the keys
// logic's check (core C2), when they open and when the browser comes back
// to the tab.
describe("onReturn", () => {
  function page(state: "visible" | "hidden") {
    const target = new EventTarget() as EventTarget & {
      visibilityState: DocumentVisibilityState;
    };
    target.visibilityState = state;
    return target;
  }

  it("runs when the tab becomes visible again, not when it hides", () => {
    const doc = page("visible");
    const run = vi.fn();
    const stop = onReturn(doc, run);
    doc.visibilityState = "hidden";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(run).not.toHaveBeenCalled();
    doc.visibilityState = "visible";
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(run).toHaveBeenCalledTimes(1);
    stop();
    doc.dispatchEvent(new Event("visibilitychange"));
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe("rereadWords", () => {
  it("checks the words against the envelope first, then reads the vault", async () => {
    const order: string[] = [];
    const kept = await rereadWords({
      check: async () => {
        order.push("check");
      },
      read: async () => {
        order.push("read");
        return null;
      },
    });
    expect(order).toEqual(["check", "read"]);
    expect(kept).toBeNull();
  });

  it("a check that fails (offline) still reads what the vault holds", async () => {
    const words = { words: ["a"], noted: true } as never;
    const kept = await rereadWords({
      check: () => Promise.reject(new Error("offline")),
      read: async () => words,
    });
    expect(kept).toBe(words);
  });
});
