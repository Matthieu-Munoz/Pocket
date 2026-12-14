import { ApiError, CAUGHT_UP_MS, ERROR_MESSAGES } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { LeaderLostError, NoLeaderError, type SyncStatus } from "@/local";
import {
  CommandRefused,
  catchUp,
  closeGate,
  isCaughtUp,
  materializeDue,
  localErrorMessage,
  resultOf,
} from "./local-run";

const NOW = Date.parse("2026-12-10T10:00:00.000Z");
const at = (ms: number) => new Date(ms).toISOString();
const status = (s: Partial<SyncStatus> = {}): SyncStatus => ({
  state: "idle",
  lastSyncedAt: at(NOW - 1000),
  lastPulledAt: at(NOW - 1000),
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

describe("materializeDue (the months' pages log the automatic entries)", () => {
  const today = "2026-12-10" as never;
  it("runs once the store opens", () => {
    expect(materializeDue(null, 1, today)).toBe(true);
  });

  it("a sync that changed nothing (a new lastSyncedAt, the same records) doesn't run it again: no loop", () => {
    expect(materializeDue({ version: 4, today }, 4, today)).toBe(false);
  });

  it("runs again when the records changed (a pull brought rows) or the day did", () => {
    expect(materializeDue({ version: 4, today }, 5, today)).toBe(true);
    expect(
      materializeDue({ version: 4, today }, 4, "2026-12-11" as never),
    ).toBe(true);
  });
});
