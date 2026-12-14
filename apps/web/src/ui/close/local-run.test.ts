import { ApiError, CAUGHT_UP_MS, ERROR_MESSAGES } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { LeaderLostError, NoLeaderError, type SyncStatus } from "@/local";
import {
  CommandRefused,
  catchUp,
  closeGate,
  isCaughtUp,
  isSettled,
  localErrorMessage,
  resultOf,
} from "./local-run";

const NOW = Date.parse("2026-12-10T10:00:00.000Z");
const at = (ms: number) => new Date(ms).toISOString();
const status = (s: Partial<SyncStatus> = {}): SyncStatus => ({
  state: "idle",
  lastSyncedAt: at(NOW - 1000),
  quarantine: 0,
  error: null,
  ...s,
});

describe("resultOf", () => {
  it("gives a command's result", () => {
    expect(resultOf({ writes: [], result: { ok: true }, notes: [] })).toEqual({
      ok: true,
    });
  });

  it("throws the refusal with its French message", () => {
    const refusal = () =>
      resultOf({ error: "conflict", message: "Clôture d’abord octobre." });
    expect(refusal).toThrow(CommandRefused);
    expect(refusal).toThrow("Clôture d’abord octobre.");
    // Read as an API error's by what already says one (apiErrorMessage).
    expect(refusal).toThrow(ApiError);
  });
});

describe("localErrorMessage", () => {
  it("says a refusal's message, an API error's, else the server's line", () => {
    expect(localErrorMessage(new CommandRefused("not_found", "Non."))).toBe(
      "Non.",
    );
    expect(
      localErrorMessage(new ApiError(409, "conflict", "Déjà clôturé.")),
    ).toBe("Déjà clôturé.");
    expect(localErrorMessage(new NoLeaderError())).toBe(ERROR_MESSAGES.network);
    expect(localErrorMessage(new LeaderLostError())).toBe(
      ERROR_MESSAGES.network,
    );
  });
});

describe("isCaughtUp", () => {
  it("is a complete sync within the last 30 s", () => {
    expect(isCaughtUp(status(), NOW)).toBe(true);
    expect(
      isCaughtUp(status({ lastSyncedAt: at(NOW - CAUGHT_UP_MS) }), NOW),
    ).toBe(true);
    expect(
      isCaughtUp(status({ lastSyncedAt: at(NOW - CAUGHT_UP_MS - 1) }), NOW),
    ).toBe(false);
  });

  it("is not with no sync yet, one ahead of the clock, or a failing relay", () => {
    expect(isCaughtUp(null, NOW)).toBe(false);
    expect(isCaughtUp(status({ lastSyncedAt: null }), NOW)).toBe(false);
    expect(isCaughtUp(status({ lastSyncedAt: at(NOW + 5000) }), NOW)).toBe(
      false,
    );
    for (const state of ["offline", "failed", "signedOut", "syncing"] as const)
      expect(isCaughtUp(status({ state }), NOW), state).toBe(false);
  });
});

describe("closeGate", () => {
  it("closes at once when caught up, catches up first otherwise", () => {
    expect(closeGate(status(), true, NOW)).toBe("ready");
    expect(closeGate(status({ lastSyncedAt: null }), true, NOW)).toBe(
      "catchUp",
    );
    expect(closeGate(null, true, NOW)).toBe("catchUp");
  });

  it("says Disponible en ligne offline with Cloud Sync on", () => {
    expect(closeGate(status(), false, NOW)).toBe("offline");
    expect(closeGate(status({ state: "offline" }), true, NOW)).toBe("catchUp");
  });

  it("closes offline with Cloud Sync off", () => {
    expect(closeGate(status({ state: "off" }), false, NOW)).toBe("ready");
  });
});

describe("catchUp", () => {
  /** A relay that answers after `after` polls with `then`. */
  function world(after: number, then: Partial<SyncStatus>) {
    let clock = NOW;
    let polls = 0;
    let asked = 0;
    let current = status({ lastSyncedAt: at(NOW - 60_000) });
    return {
      deps: {
        read: () => current,
        syncNow: () => {
          asked++;
        },
        now: () => clock,
        sleep: async (ms: number) => {
          clock += ms;
          polls++;
          if (polls === after)
            current = status({ lastSyncedAt: at(clock), ...then });
        },
      },
      asked: () => asked,
    };
  }

  it("asks for a sync and waits until one completes", async () => {
    const w = world(3, { state: "idle" });
    expect(await catchUp(w.deps)).toBe(true);
    expect(w.asked()).toBe(1);
  });

  it("gives up when the relay doesn't answer", async () => {
    const w = world(2, { state: "offline", lastSyncedAt: at(NOW - 60_000) });
    expect(await catchUp({ ...w.deps, timeoutMs: 2000 })).toBe(false);
  });

  it("goes on when Cloud Sync turns out to be off", async () => {
    const w = world(1, { state: "off", lastSyncedAt: null });
    expect(await catchUp(w.deps)).toBe(true);
  });

  it("asks nothing when already caught up", async () => {
    const w = world(99, {});
    const deps = { ...w.deps, read: () => status() };
    expect(await catchUp(deps)).toBe(true);
    expect(w.asked()).toBe(0);
  });
});

describe("isSettled (a fresh browser waits for its first pull)", () => {
  it("reads a store that holds the budget at once", () => {
    expect(isSettled(true, null)).toBe(true);
  });

  it("waits for the first sync on an empty store", () => {
    expect(isSettled(false, null)).toBe(false);
    expect(
      isSettled(false, status({ state: "syncing", lastSyncedAt: null })),
    ).toBe(false);
    expect(
      isSettled(false, status({ state: "idle", lastSyncedAt: null })),
    ).toBe(false);
    expect(isSettled(false, status())).toBe(true);
  });

  it("stops waiting when no sync can come (offline, off, refused)", () => {
    for (const state of ["offline", "off", "failed", "signedOut"] as const)
      expect(
        isSettled(false, status({ state, lastSyncedAt: null })),
        state,
      ).toBe(true);
  });
});
