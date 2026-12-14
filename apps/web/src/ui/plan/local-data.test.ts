import { ApiError, ERROR_MESSAGES, type LocalState } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import type { SyncState } from "@/local";
import { commandResult, hasLoaded } from "./local-data";

const empty: LocalState = {
  get: () => null,
  all: () => [],
  record: () => null,
  records: () => [],
};
const world = stateFromWorld(exampleWorld);
const sync = (state: SyncState, lastSyncedAt: string | null = null) => ({
  state,
  lastSyncedAt,
  quarantine: 0,
  error: null,
});

describe("hasLoaded", () => {
  it("waits for the store to open", () => {
    expect(hasLoaded({ phase: "opening", state: null, sync: null })).toBe(
      false,
    );
    expect(hasLoaded({ phase: "locked", state: null, sync: null })).toBe(false);
  });

  it("reads at once a store that holds records", () => {
    expect(
      hasLoaded({ phase: "ready", state: world, sync: sync("syncing") }),
    ).toBe(true);
  });

  it("waits for the first pull on an empty store (a new browser), not after", () => {
    expect(
      hasLoaded({ phase: "ready", state: empty, sync: sync("syncing") }),
    ).toBe(false);
    expect(hasLoaded({ phase: "ready", state: empty, sync: null })).toBe(false);
    expect(
      hasLoaded({
        phase: "ready",
        state: empty,
        sync: sync("idle", "2026-12-10T10:00:00.000Z"),
      }),
    ).toBe(true);
  });

  it("stops waiting when no pull can come (offline, sync off, failed)", () => {
    for (const state of ["offline", "off", "signedOut", "failed"] as const) {
      expect(
        hasLoaded({ phase: "ready", state: empty, sync: sync(state) }),
      ).toBe(true);
    }
  });
});

describe("commandResult", () => {
  it("answers a command's result", () => {
    expect(
      commandResult({ writes: [], result: { ok: true }, notes: [] }),
    ).toEqual({ ok: true });
  });

  it("throws a refusal as the API's error, with its French message", () => {
    const refusals = [
      ["invalid", 400],
      ["not_found", 404],
      ["conflict", 409],
    ] as const;
    for (const [code, status] of refusals) {
      let thrown: unknown;
      try {
        commandResult({ error: code, message: ERROR_MESSAGES.not_found });
      } catch (error) {
        thrown = error;
      }
      expect(thrown).toBeInstanceOf(ApiError);
      expect(thrown).toMatchObject({
        status,
        code,
        message: ERROR_MESSAGES.not_found,
      });
    }
  });
});
