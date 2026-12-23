// The privacy layer over the app, in Chromium with the app's CSS (WB27): it
// covers whole, with the app hidden, in the very change that asks for it,
// first or again while it fades away; only uncovering fades.
import type { Page } from "@playwright/test";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type BrowserHarness,
  browserHarness,
} from "@/ui/system/browser-harness.testing";

const entry = `
  import { createElement as h } from "react";
  import { createRoot } from "react-dom/client";
  import { api } from "@/lib/api";
  import { LocalStoreProvider } from "@/local";
  import { SyncModeGate } from "@/sync-mode/gate";
  import { SnackbarProvider } from "@/ui/system/snackbar";

  const me = (syncMode) => ({
    user: { id: "u", email: "", name: "" }, deviceId: "d", devices: [],
    pocket: { id: "p", syncMode, homeDevice: null, keyEpoch: 1, pendingKeyEpoch: null },
  });
  let mode = "cloud";
  api.me = async () => me(mode);
  // The tab comes back: the gate reads the mode again.
  window.turn = (next) => { mode = next; document.dispatchEvent(new Event("visibilitychange")); };

  // What each change to the page leaves, before anything is painted.
  window.seen = [];
  const look = () => {
    const app = document.querySelector("#app");
    const layer = document.querySelector("body > .fixed");
    window.seen.push({
      app: Boolean(app?.checkVisibility()),
      layer: Boolean(layer),
      leaving: Boolean(layer?.hasAttribute("data-out")),
      opacity: layer ? Number(getComputedStyle(layer).opacity) : null,
    });
  };
  new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true });
  window.frames_ = () => { look(); requestAnimationFrame(window.frames_); };
  requestAnimationFrame(window.frames_);

  createRoot(document.getElementById("root")).render(
    h(LocalStoreProvider, { pocketId: null, deviceId: null, pinnedToday: "2026-12-05" },
      h(SnackbarProvider, null, h(SyncModeGate, null, h("p", { id: "app" }, "1 234 €")))));
`;

type Seen = {
  app: boolean;
  layer: boolean;
  leaving: boolean;
  opacity: number | null;
};

let harness: BrowserHarness;
let page: Page | undefined;

beforeAll(async () => {
  harness = await browserHarness({
    name: "data-home",
    entry,
    sources: [
      "src/sync-mode/data-home.tsx",
      "src/sync-mode/gate.tsx",
      "src/ui/system/button.tsx",
    ],
  });
}, 120_000);

afterAll(async () => {
  await page?.close();
  await harness?.close();
});

/** An uncovering slow enough to be caught midway, on any machine. */
async function at(reduced: boolean) {
  await page?.close();
  page = await harness.open("", 390);
  await page.emulateMedia({
    reducedMotion: reduced ? "reduce" : "no-preference",
  });
  await page.addStyleTag({ content: ":root { --duration-exit: 3s }" });
  await page.locator("#app").waitFor();
  return page;
}

const turn = (p: Page, mode: "cloud" | "local") =>
  p.evaluate((next) => {
    const w = window as unknown as {
      seen: unknown[];
      turn(mode: string): void;
    };
    w.seen.length = 0;
    w.turn(next);
  }, mode);
const seen = (p: Page) =>
  p.evaluate(() => (window as unknown as { seen: Seen[] }).seen);
const LAYER = "body > .fixed";

/** Never the app and no whole layer over it, from the first change on. */
function covered(frames: Seen[]) {
  const from = frames.findIndex((f) => f.layer && !f.leaving);
  expect(from).toBeGreaterThanOrEqual(0);
  for (const f of frames.slice(from))
    expect(f).toEqual({ app: false, layer: true, leaving: false, opacity: 1 });
}

describe.each([false, true])("reduced motion: %s", (reduced) => {
  it("covers whole, the app hidden in the same change", async () => {
    const p = await at(reduced);
    await turn(p, "local");
    await p.locator(LAYER).waitFor();
    await p.waitForTimeout(300);
    covered(await seen(p));
  });

  it("uncovers with a fade that touches nothing", async () => {
    const p = await at(reduced);
    await turn(p, "local");
    await p.locator(LAYER).waitFor();
    await turn(p, "cloud");
    await p.locator(`${LAYER}[data-out]`).waitFor();
    expect(
      await p.evaluate(() => {
        const layer = document.querySelector<HTMLElement>("body > .fixed");
        return {
          app: document.querySelector("#app")?.checkVisibility(),
          reachable: !document.querySelector("#root")?.hasAttribute("inert"),
          pointer: layer && getComputedStyle(layer).pointerEvents,
        };
      }),
    ).toEqual({ app: true, reachable: true, pointer: "none" });
  });

  it("covers again at once while it fades away, and can be used", async () => {
    const p = await at(reduced);
    await turn(p, "local");
    await p.locator(LAYER).waitFor();
    await turn(p, "cloud");
    // Midway, really.
    await p.waitForFunction(() => {
      const layer = document.querySelector("body > .fixed[data-out]");
      const o = layer ? Number(getComputedStyle(layer).opacity) : 1;
      return o > 0 && o < 0.95;
    });
    await turn(p, "local");
    await p.locator(`${LAYER}:not([data-out])`).waitFor();
    await p.waitForTimeout(300);
    covered(await seen(p));
    expect(
      await p.evaluate(
        () => document.querySelector<HTMLElement>("body > .fixed")?.inert,
      ),
    ).toBe(false);
  });
});
