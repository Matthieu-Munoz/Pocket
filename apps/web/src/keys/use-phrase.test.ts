// The words changed in one tab (made, noted, changed, a rotation): every
// other tab of the browser reads them again.
import { afterEach, describe, expect, it, vi } from "vitest";
import { holdsNoWords } from "./shown-phrase";
import { onReturn, PHRASE_CHANNEL, phraseChanged } from "./use-phrase";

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

// The screens showing the words (/phrase, Réglages › Synchronisation) read
// them again when the browser comes back to the tab; words changed on
// another device are forgotten by `useWordsCheck` (Y5, words-check.ts).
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

// /phrase typed by hand (G-1): nothing to show, so it goes to Réglages; but
// a new Pocket's first page may read the vault before its words are made.
describe("holdsNoWords", () => {
  const words = { words: ["abeille"], noted: false };

  it("waits while the words are read and while the store is locked or opening", async () => {
    const read = vi.fn(async () => null);
    expect(await holdsNoWords({ kept: undefined, ready: true, read })).toBe(
      false,
    );
    expect(await holdsNoWords({ kept: null, ready: false, read })).toBe(false);
    expect(read).not.toHaveBeenCalled();
  });

  it("reads once more when the store is open: a new Pocket keeps its words before it opens", async () => {
    const read = async () => words;
    expect(await holdsNoWords({ kept: null, ready: true, read })).toBe(false);
  });

  it("is sure once the open store's browser still has none", async () => {
    const read = async () => null;
    expect(await holdsNoWords({ kept: null, ready: true, read })).toBe(true);
  });

  it("stays on the page when the words can't be read", async () => {
    const read = () => Promise.reject(new Error("idb"));
    expect(await holdsNoWords({ kept: null, ready: true, read })).toBe(false);
  });
});
