// What a screen on the store shows before it can read (plan, Task WT1):
// its skeleton while the store opens (or waits for its key), and when it
// failed to open, the section error with _Réessayer_, which asks again.

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StoreFailed, storeGate } from "./gate";
import type { SyncState, SyncStatus } from "./sync";
import type { TabPhase } from "./tabs";

const PULLED = "2026-12-10T10:00:00.000Z";
const sync = (
  state: SyncState,
  lastPulledAt: string | null = null,
): SyncStatus => ({
  state,
  lastSyncedAt: null,
  lastPulledAt,
  quarantine: 0,
  unsent: 0,
  pulled: false,
  progress: null,
  error: null,
});

describe("storeGate", () => {
  it("is the skeleton until ready, the error when failed", () => {
    const cases: [TabPhase, string][] = [
      ["opening", "loading"],
      ["locked", "loading"],
      ["failed", "failed"],
      ["ready", "ready"],
    ];
    for (const [phase, gate] of cases)
      expect(storeGate(phase, sync("idle", PULLED))).toBe(gate);
  });

  it("waits for the first complete pull, whatever the copy holds already", () => {
    expect(storeGate("ready", null)).toBe("loading");
    expect(storeGate("ready", sync("idle"))).toBe("loading");
    expect(storeGate("ready", sync("syncing"))).toBe("loading");
    // Offline, or the pull failed: not the screens (an empty or half-pulled
    // copy would say the budget is new and invite setup over the relay's),
    // not a skeleton forever: the section error, whose Réessayer syncs again.
    for (const state of ["offline", "failed", "signedOut"] as const)
      expect(storeGate("ready", sync(state)), state).toBe("unreachable");
    // Sync off (local only): the copy is the Pocket.
    expect(storeGate("ready", sync("off"))).toBe("ready");
  });

  it("reads a copy that pulled to the end once, also offline after a reload", () => {
    for (const state of ["idle", "syncing", "offline", "failed"] as const)
      expect(storeGate("ready", sync(state, PULLED)), state).toBe("ready");
  });
});

describe("StoreFailed", () => {
  it("says the section couldn't load and offers Réessayer", () => {
    const html = renderToStaticMarkup(<StoreFailed onRetry={() => {}} />);
    expect(html).toContain("Cette partie n’a pas pu s’afficher. Réessaie.");
    expect(html).toContain("Réessayer");
    expect(html).toMatch(/<button[^>]*>/);
  });
});
