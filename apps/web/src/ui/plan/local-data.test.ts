import { ApiError, ERROR_MESSAGES, type LocalState } from "@pocket/shared";
import { exampleWorld } from "@pocket/shared/fixtures/example-world";
import { stateFromWorld } from "@pocket/shared/fixtures/state-from-world";
import { describe, expect, it } from "vitest";
import type { SyncState } from "@/local";
import { commandResult, firstPullDone, hasLoaded } from "./local-data";

const empty: LocalState = {
  get: () => null,
  all: () => [],
  record: () => null,
  records: () => [],
};
const world = stateFromWorld(exampleWorld);
const sync = (state: SyncState, lastPulledAt: string | null = null) => ({
  state,
  lastSyncedAt: null,
  lastPulledAt,
  quarantine: 0,
  unsent: 0,
  pulled: false,
  progress: null,
  error: null,
});
const PULLED = "2026-12-10T10:00:00.000Z";
/** Some of the Pocket, but not its settings: a first pull cut before the record's page. */
const half: LocalState = {
  get: () => null,
  all: (kind: string) => (kind === "settings" ? [] : world.all(kind as never)),
  record: () => null,
  records: (kind: string) =>
    kind === "settings" ? [] : world.records(kind as never),
} as LocalState;

describe("hasLoaded", () => {
  it("waits for the store to open", () => {
    expect(hasLoaded({ phase: "opening", state: null, sync: null })).toBe(
      false,
    );
    expect(hasLoaded({ phase: "locked", state: null, sync: null })).toBe(false);
  });

  it("reads a store that has pulled to the end once, even offline after a reload", () => {
    for (const state of ["idle", "syncing", "offline", "failed"] as const) {
      expect(
        hasLoaded({ phase: "ready", state: world, sync: sync(state, PULLED) }),
      ).toBe(true);
      expect(
        hasLoaded({ phase: "ready", state: empty, sync: sync(state, PULLED) }),
      ).toBe(true);
    }
  });

  it("never reads a half-pulled store: records but no settings, no complete pull", () => {
    for (const state of [
      "idle",
      "syncing",
      "offline",
      "signedOut",
      "failed",
    ] as const) {
      expect(
        hasLoaded({ phase: "ready", state: half, sync: sync(state) }),
      ).toBe(false);
      expect(
        hasLoaded({ phase: "ready", state: world, sync: sync(state) }),
      ).toBe(false);
      expect(
        hasLoaded({ phase: "ready", state: empty, sync: sync(state) }),
      ).toBe(false);
    }
    expect(hasLoaded({ phase: "ready", state: half, sync: null })).toBe(false);
  });

  it("reads a never-pulled store as it is only with sync off (local mode)", () => {
    expect(hasLoaded({ phase: "ready", state: empty, sync: sync("off") })).toBe(
      true,
    );
  });
});

describe("firstPullDone", () => {
  it("is done once a pull went through (the store's, kept across launches), or with sync off", () => {
    expect(firstPullDone({ sync: null })).toBe(false);
    for (const state of [
      "idle",
      "syncing",
      "offline",
      "signedOut",
      "failed",
    ] as const) {
      expect(firstPullDone({ sync: sync(state) })).toBe(false);
      expect(firstPullDone({ sync: sync(state, PULLED) })).toBe(true);
    }
    expect(firstPullDone({ sync: sync("off") })).toBe(true);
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
