import { ApiError, type IsoDate } from "@pocket/shared";
import { afterEach, expect, it, vi } from "vitest";
import {
  browserPushHeld,
  FIRST_ENVELOPE,
  pendingEnvelopeItem,
  REFUSED_ENVELOPE,
} from "./first-envelope";
import { SyncRunner, type SyncTarget } from "./sync";

afterEach(() => vi.unstubAllGlobals());

it("a denied storage read holds this push until the next successful check", () => {
  const values = new Map([[pendingEnvelopeItem("one"), FIRST_ENVELOPE]]);
  let blocked = false;
  vi.stubGlobal("localStorage", {
    getItem(key: string) {
      if (blocked) throw new Error("blocked");
      return values.get(key) ?? null;
    },
  });
  expect(browserPushHeld("one")).toBe(true);
  expect(browserPushHeld("two")).toBe(false);
  blocked = true;
  expect(browserPushHeld("one")).toBe(true);
  blocked = false;
  values.set(pendingEnvelopeItem("one"), REFUSED_ENVELOPE);
  expect(browserPushHeld("one")).toBe(true);
  values.set(pendingEnvelopeItem("one"), "replacement");
  expect(browserPushHeld("one")).toBe(false);
  values.clear();
  expect(browserPushHeld("one")).toBe(false);
});

it("holds when storage itself is unavailable", () => {
  vi.stubGlobal("localStorage", undefined);
  expect(browserPushHeld("one")).toBe(true);
});

it("the leader still pulls and only attempts the queued push once storage is readable", async () => {
  vi.stubGlobal("localStorage", undefined);
  const calls: string[] = [];
  const stop = async (label: string) => {
    calls.push(label);
    throw new ApiError(409, "sync_off", "stopped");
  };
  const store = {
    cursor: 0,
    meta: { lastPulledAt: null },
    outboxCount: 1,
    pending: () => [
      {
        slot: Uint8Array.of(1),
        blob: Uint8Array.of(2),
        epoch: 1,
        hlc: "opaque",
      },
    ],
  } as unknown as SyncTarget;
  const runner = new SyncRunner(store, {
    client: { syncPull: () => stop("pull"), syncPush: () => stop("push") },
    holdPush: () => browserPushHeld("one"),
    wallMs: () => 0,
    today: () => "2026-12-11" as IsoDate,
  });
  try {
    expect((await runner.syncNow()).unsent).toBe(1);
    expect(calls).toEqual(["pull"]);
    vi.stubGlobal("localStorage", { getItem: () => null });
    await runner.syncNow();
    expect(calls).toEqual(["pull", "push"]);
  } finally {
    runner.stop();
  }
});
