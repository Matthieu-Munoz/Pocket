import { describe, expect, it } from "vitest";
import { firstSyncShows } from "./first-sync";

describe("the first sync after a pairing (pairing.md § Added: first sync)", () => {
  const base = {
    state: "sending",
    outbox: 0,
    quarantine: 0,
    lastSyncedAt: null,
    error: null,
  } as const;

  it("shows until the store's first pull is done, with the pull's progress", () => {
    expect(firstSyncShows({ ...base, pulled: false, progress: 0.4 })).toBe(
      true,
    );
    expect(firstSyncShows({ ...base, pulled: true, progress: null })).toBe(
      false,
    );
  });

  it("a clock correction forgets the pull's time, not that it happened: done", () => {
    expect(
      firstSyncShows({
        ...base,
        state: "idle",
        pulled: true,
        lastSyncedAt: null,
      }),
    ).toBe(false);
  });

  it("offline, refused, signed out, sync off or local: Home, which says so", () => {
    for (const state of [
      "offline",
      "failed",
      "expired",
      "syncOff",
      "local",
    ] as const) {
      expect(firstSyncShows({ ...base, state, pulled: false })).toBe(false);
    }
  });
});
