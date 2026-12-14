// What a screen on the store shows before it can read (plan, Task WT1):
// its skeleton while the store opens (or waits for its key), and when it
// failed to open, the section error with _Réessayer_, which asks again.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StoreFailed, storeGate } from "./gate";
import type { TabPhase } from "./tabs";

describe("storeGate", () => {
  it("is the skeleton until ready, the error when failed", () => {
    const cases: [TabPhase, string][] = [
      ["opening", "loading"],
      ["locked", "loading"],
      ["failed", "failed"],
      ["ready", "ready"],
    ];
    for (const [phase, gate] of cases) expect(storeGate(phase)).toBe(gate);
  });

  it("waits for the first pull while this browser's copy is still empty", () => {
    const first = { empty: true, lastSyncedAt: null };
    expect(storeGate("ready", { ...first, state: "idle" })).toBe("loading");
    expect(storeGate("ready", { ...first, state: "syncing" })).toBe("loading");
    // Offline, or the pull failed: not the empty screens (they would say
    // the budget is new and invite setup over the relay's), not a skeleton
    // forever: the section error, whose Réessayer syncs again.
    expect(storeGate("ready", { ...first, state: "offline" })).toBe(
      "unreachable",
    );
    expect(storeGate("ready", { ...first, state: "failed" })).toBe(
      "unreachable",
    );
    expect(storeGate("ready", { ...first, state: "signedOut" })).toBe(
      "unreachable",
    );
    // Pulled once, or something to show already.
    expect(
      storeGate("ready", {
        empty: true,
        lastSyncedAt: "2026-12-10T10:00:00.000Z",
        state: "idle",
      }),
    ).toBe("ready");
    expect(
      storeGate("ready", {
        empty: false,
        lastSyncedAt: null,
        state: "syncing",
      }),
    ).toBe("ready");
  });
});

describe("StoreFailed", () => {
  it("says the section couldn't load and offers Réessayer", () => {
    const html = renderToStaticMarkup(<StoreFailed onRetry={() => {}} />);
    expect(html).toContain("Impossible de charger cette partie.");
    expect(html).toContain("Réessayer");
    expect(html).toMatch(/<button[^>]*>/);
  });
});
