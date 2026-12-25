import { DatabaseSync } from "node:sqlite";
import {
  ApiError,
  type Id,
  type IsoDate,
  LocalStore,
  PUSH_MAX_BYTES,
  type SealedRow,
} from "@pocket/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { relayApiOf } from "./relay";
import { createSqliteAdapter, type SqliteAdapter } from "./sqlite-adapter";
import {
  createSyncRunner,
  type RelayApi,
  type SyncMode,
  type SyncRunner,
  type SyncStore,
} from "./sync-runner";
import {
  FakeRelay,
  OTHER_DEVICE_ID,
  provider,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
  testDb,
  testKeys,
} from "./test-support";

const DAY = "2026-12-13" as IsoDate;
const SERVER_MS = Date.parse("2026-12-13T10:00:00.000Z");

type Device = {
  store: LocalStore;
  adapter: SqliteAdapter;
  raw: DatabaseSync;
  clock: { ms: number };
};

let idSeq = 0;
async function device(
  deviceId: Id = TEST_DEVICE_ID,
  raw = new DatabaseSync(":memory:"),
  clock = { ms: SERVER_MS },
): Promise<Device> {
  const adapter = createSqliteAdapter(testDb(raw));
  const store = await LocalStore.open(adapter, provider, await testKeys(), {
    pocketId: TEST_POCKET_ID,
    deviceId,
    wallMs: () => clock.ms++,
    today: () => DAY,
    newId: () =>
      `01939a00-0000-7000-8000-${(++idSeq).toString(16).padStart(12, "0")}` as Id,
  });
  return { store, adapter, raw, clock };
}

const account = (name: string) =>
  ({
    type: "account.create",
    body: {
      name,
      kind: "current",
      startingBalance: 10_000,
      startingDate: "2026-12-01",
      sortOrder: 0,
    },
  }) as const;

/** The relay as the API answers it, with hooks to fail a call. */
function relayApi(relay: FakeRelay) {
  const calls = { push: 0, pull: [] as number[] };
  const hooks: {
    beforePush?: (rows: SealedRow[]) => void;
    afterPush?: () => void;
    beforePull?: (after: number) => void;
  } = {};
  const api: RelayApi = {
    async push(rows) {
      calls.push++;
      hooks.beforePush?.(rows);
      const answer = relay.push(rows);
      hooks.afterPush?.();
      return answer;
    },
    async pull(after) {
      calls.pull.push(after);
      hooks.beforePull?.(after);
      return relay.pull(after);
    },
  };
  return { api, calls, hooks };
}

const offline = () => new ApiError(0, "network", "Pocket ne répond pas.");

function runner(
  d: Device,
  api: RelayApi,
  extra: Partial<Parameters<typeof createSyncRunner>[0]> = {},
): SyncRunner {
  const r = createSyncRunner({
    store: d.store,
    relay: api,
    outboxCount: () => d.adapter.outboxCount(),
    syncMode: () => "cloud",
    now: () => d.clock.ms,
    ...extra,
  });
  return r;
}

const live: SyncRunner[] = [];
const started = (r: SyncRunner) => {
  live.push(r);
  return r;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  for (const r of live.splice(0)) r.stop();
  vi.useRealTimers();
});

describe("the sync runner", () => {
  it("pushes the outbox, then pulls, and records when", async () => {
    const relay = new FakeRelay();
    const { api, calls } = relayApi(relay);
    const a = await device();
    await a.store.run(account("Compte courant"));
    const r = started(runner(a, api));
    await r.syncNow();

    expect(calls.push).toBe(1);
    expect(calls.pull).toEqual([0]);
    expect(relay.slots.size).toBeGreaterThan(0);
    expect(a.store.cursor).toBe(relay.seq);
    expect(await a.adapter.outboxCount()).toBe(0);
    expect(r.getStatus()).toMatchObject({
      state: "idle",
      outbox: 0,
      quarantine: 0,
    });
    expect(r.getStatus().lastSyncedAt).not.toBeNull();
  });

  it("two devices converge through the relay", async () => {
    const relay = new FakeRelay();
    const a = await device();
    const b = await device(OTHER_DEVICE_ID);
    await a.store.run(account("Compte courant"));
    await b.store.run(account("Livret A"));
    const ra = started(runner(a, relayApi(relay).api));
    const rb = started(runner(b, relayApi(relay).api));
    await ra.syncNow();
    await rb.syncNow();
    await ra.syncNow();
    const names = (d: Device) =>
      d.store.state
        .all("account")
        .map((x) => x.name)
        .sort();
    expect(names(a)).toEqual(["Compte courant", "Livret A"]);
    expect(names(b)).toEqual(names(a));
  });

  it("a save triggers a sync by itself", async () => {
    const relay = new FakeRelay();
    const { api, calls } = relayApi(relay);
    const a = await device();
    const r = started(runner(a, api));
    r.start();
    await r.settled();
    expect(calls.pull).toEqual([0]); // the launch trigger
    await a.store.run(account("Compte courant"));
    await r.settled();
    expect(calls.push).toBe(1);
    expect(await a.adapter.outboxCount()).toBe(0);
  });

  it("offline: nothing is sent; the network coming back sends", async () => {
    const relay = new FakeRelay();
    const { api, calls } = relayApi(relay);
    const a = await device();
    const r = started(runner(a, api));
    r.setOnline(false);
    await a.store.run(account("Compte courant"));
    await r.syncNow();
    expect(calls.push).toBe(0);
    expect(r.getStatus()).toMatchObject({ state: "offline" });
    expect(r.getStatus().outbox).toBeGreaterThan(0);

    r.setOnline(true);
    await r.settled();
    expect(calls.push).toBe(1);
    expect(r.getStatus()).toMatchObject({ state: "idle", outbox: 0 });
  });

  it("an unreachable server backs off 5 s, 30 s, 2 min, then waits for a trigger", async () => {
    const relay = new FakeRelay();
    const { api, calls, hooks } = relayApi(relay);
    hooks.beforePush = () => {
      throw offline();
    };
    const a = await device();
    await a.store.run(account("Compte courant"));
    const r = started(runner(a, api));
    await r.syncNow();
    expect(calls.push).toBe(1);
    expect(r.getStatus().state).toBe("offline");

    for (const [wait, expected] of [
      [4_999, 1],
      [1, 2],
      [30_000, 3],
      [120_000, 4],
      [600_000, 4],
    ] as const) {
      await vi.advanceTimersByTimeAsync(wait);
      await r.settled();
      expect(calls.push).toBe(expected);
    }

    hooks.beforePush = undefined;
    await r.onForeground();
    expect(calls.push).toBe(5);
    expect(r.getStatus().state).toBe("idle");
  });

  it("keeps retrying server errors every two minutes while the server is reachable", async () => {
    const { api, calls, hooks } = relayApi(new FakeRelay());
    hooks.beforePush = () => {
      throw new ApiError(503, "server", "Pocket ne répond pas.");
    };
    const a = await device();
    await a.store.run(account("Compte courant"));
    const r = started(runner(a, api));
    await r.syncNow();
    for (const wait of [5000, 30000, 120000]) {
      await vi.advanceTimersByTimeAsync(wait);
      await r.settled();
    }
    expect(calls.push).toBe(4);
    expect(r.getStatus().state).toBe("failed");
    expect(r.getStatus().outbox).toBeGreaterThan(0);
    hooks.beforePush = undefined;
    await vi.advanceTimersByTimeAsync(119999);
    expect(calls.push).toBe(4);
    await vi.advanceTimersByTimeAsync(1);
    await r.settled();
    expect(calls.push).toBe(5);
    expect(r.getStatus()).toMatchObject({ state: "idle", outbox: 0 });
    await vi.advanceTimersByTimeAsync(120000);
    expect(calls.push).toBe(5);
  });

  it("a server error shows failed and backs off; Réessayer sends again", async () => {
    const relay = new FakeRelay();
    const { api, calls, hooks } = relayApi(relay);
    hooks.beforePush = () => {
      throw new ApiError(500, "server", "Pocket ne répond pas.");
    };
    const a = await device();
    await a.store.run(account("Compte courant"));
    const r = started(runner(a, api));
    await r.syncNow();
    expect(r.getStatus().state).toBe("failed");
    hooks.beforePush = undefined;
    await r.syncNow();
    expect(calls.push).toBe(2);
    expect(r.getStatus().state).toBe("idle");
  });

  it("clock_skew: the offset comes from the server's time, the push is retried once and lands", async () => {
    const relay = new FakeRelay();
    const { api, calls, hooks } = relayApi(relay);
    const year2030 = Date.parse("2030-01-01T00:00:00.000Z");
    const a = await device(TEST_DEVICE_ID, undefined, { ms: year2030 });
    await a.store.run(account("Compte courant"));
    hooks.beforePush = (rows) => {
      if (rows.some((x) => Number(x.hlc.slice(0, 13)) > SERVER_MS + 300_000)) {
        throw new ApiError(409, "clock_skew", "…", {
          serverTime: new Date(SERVER_MS).toISOString(),
        });
      }
    };
    const r = started(runner(a, api));
    await r.syncNow();

    expect(calls.push).toBe(2);
    expect(a.store.meta.clockOffsetMs).toBeLessThan(0);
    // Server time minus device time, to the few ms the test's clock ticked.
    expect(
      Math.abs(a.store.meta.clockOffsetMs - (SERVER_MS - year2030)),
    ).toBeLessThan(1_000);
    for (const { row } of relay.slots.values()) {
      expect(Number(row.hlc.slice(0, 13))).toBeLessThan(SERVER_MS + 300_000);
    }
    expect(r.getStatus()).toMatchObject({ state: "idle", outbox: 0 });
  });

  it("clock_skew without a time in the body reads the Date header", async () => {
    const relay = new FakeRelay();
    const { api, hooks } = relayApi(relay);
    const year2030 = Date.parse("2030-01-01T00:00:00.000Z");
    const a = await device(TEST_DEVICE_ID, undefined, { ms: year2030 });
    await a.store.run(account("Compte courant"));
    let skewed = true;
    hooks.beforePush = () => {
      if (skewed) {
        skewed = false;
        throw new ApiError(409, "clock_skew", "…");
      }
    };
    const r = started(
      runner(a, api, {
        lastServerDate: () => ({
          date: new Date(SERVER_MS).toUTCString(),
          receivedAtMs: a.clock.ms,
        }),
      }),
    );
    await r.syncNow();
    expect(
      Math.abs(a.store.meta.clockOffsetMs - (SERVER_MS - year2030)),
    ).toBeLessThan(1_000);
    expect(r.getStatus().state).toBe("idle");
  });

  it("clock_skew twice in a row: retried only once, then failed", async () => {
    const relay = new FakeRelay();
    const { api, calls, hooks } = relayApi(relay);
    hooks.beforePush = () => {
      throw new ApiError(409, "clock_skew", "…", {
        serverTime: new Date(SERVER_MS).toISOString(),
      });
    };
    const a = await device();
    await a.store.run(account("Compte courant"));
    const r = started(runner(a, api));
    await r.syncNow();
    expect(calls.push).toBe(2);
    expect(r.getStatus().state).toBe("failed");
  });

  it("sync_off: pushing stops, the unsent changes are counted and kept", async () => {
    const relay = new FakeRelay();
    const { api, calls, hooks } = relayApi(relay);
    hooks.beforePush = () => {
      throw new ApiError(409, "sync_off", "Synchronisation désactivée");
    };
    const a = await device();
    await a.store.run(account("Compte courant"));
    const onSyncOff = vi.fn();
    const r = started(runner(a, api, { onSyncOff }));
    r.start();
    await r.settled();
    const unsent = await a.adapter.outboxCount();
    expect(unsent).toBeGreaterThan(0);
    expect(r.getStatus()).toMatchObject({ state: "syncOff", outbox: unsent });
    expect(onSyncOff).toHaveBeenCalledWith(unsent);

    // Later saves and triggers send nothing; the outbox stays.
    await a.store.run(account("Livret A"));
    await r.onForeground();
    r.setOnline(true);
    await r.syncNow();
    await vi.advanceTimersByTimeAsync(300_000);
    await r.settled();
    expect(calls.push).toBe(1);
    expect(await a.adapter.outboxCount()).toBeGreaterThan(unsent);

    // Sync back on: the outbox goes.
    hooks.beforePush = undefined;
    r.setSyncMode("cloud");
    await r.settled();
    expect(await a.adapter.outboxCount()).toBe(0);
  });

  it("sync_off on a pull stops too", async () => {
    const relay = new FakeRelay();
    const { api, hooks } = relayApi(relay);
    hooks.beforePull = () => {
      throw new ApiError(409, "sync_off", "Synchronisation désactivée");
    };
    const a = await device();
    const r = started(runner(a, api));
    await r.syncNow();
    expect(r.getStatus().state).toBe("syncOff");
  });

  it("in local (the data home): no relay call; tombstone data wiped as local-only", async () => {
    const relay = new FakeRelay();
    const { api, calls } = relayApi(relay);
    const a = await device();
    await a.store.run(account("Compte courant"));
    const wipe = vi.spyOn(a.store, "wipeTombstoneData");
    let mode: SyncMode = "local";
    const r = started(runner(a, api, { syncMode: () => mode }));
    await r.syncNow();
    expect(calls.push).toBe(0);
    expect(calls.pull).toEqual([]);
    expect(wipe).toHaveBeenCalledWith(DAY, { localOnly: true });
    expect(r.getStatus().state).toBe("local");
    mode = "cloud";
    r.setSyncMode("cloud");
    await r.settled();
    expect(calls.push).toBe(1);
  });

  it("with sync on, tombstone data is wiped right after a complete pull, not as local-only", async () => {
    const relay = new FakeRelay();
    const a = await device();
    const wipe = vi.spyOn(a.store, "wipeTombstoneData");
    const r = started(runner(a, relayApi(relay).api));
    await r.syncNow();
    expect(wipe).toHaveBeenCalledWith(DAY, { localOnly: false });
    // Once a day.
    await r.syncNow();
    expect(wipe).toHaveBeenCalledTimes(1);
  });

  describe("the clock set to 2030 (the relay at 2026-12-13)", () => {
    const year2030 = Date.parse("2030-01-01T00:00:00.000Z");
    /** The relay's Date, received just now on the device's clock. */
    const fresh = (d: Device) => () => ({
      date: new Date(SERVER_MS).toUTCString(),
      receivedAtMs: d.clock.ms,
    });
    const wipedOn = (wipe: { mock: { calls: unknown[][] } }) =>
      wipe.mock.calls.map((c) => c[0]);

    it.each([true, false])(
      "retains a Date received just before disconnect (dropped body: %s)",
      async (drop) => {
        const { api, hooks } = relayApi(new FakeRelay());
        const a = await device(TEST_DEVICE_ID, undefined, { ms: year2030 });
        let date: ReturnType<ReturnType<typeof fresh>> | null = null;
        const r = runner(a, api, { lastServerDate: () => date });
        hooks.beforePull = () => {
          date = fresh(a)();
          r.setOnline(false);
          if (drop) throw offline();
        };
        started(r);
        await r.syncNow();
        expect(r.getStatus().state).toBe("offline");
        expect(
          Math.abs(a.store.meta.clockOffsetMs - (SERVER_MS - year2030)),
        ).toBeLessThan(1000);
      },
    );

    it("uses the relay Date before leaving a failed pull", async () => {
      const { api, hooks } = relayApi(new FakeRelay());
      const a = await device(TEST_DEVICE_ID, undefined, { ms: year2030 });
      hooks.beforePull = () => {
        throw offline();
      };
      const r = started(runner(a, api, { lastServerDate: fresh(a) }));
      await r.syncNow();
      expect(r.getStatus().state).toBe("offline");
      expect(
        Math.abs(a.store.meta.clockOffsetMs - (SERVER_MS - year2030)),
      ).toBeLessThan(1000);
    });

    it("with an outbox: after the skew's correction, tombstones are wiped on the server's today", async () => {
      const relay = new FakeRelay();
      const { api, hooks } = relayApi(relay);
      const a = await device(TEST_DEVICE_ID, undefined, { ms: year2030 });
      await a.store.run(account("Compte courant"));
      hooks.beforePush = (rows) => {
        if (
          rows.some((x) => Number(x.hlc.slice(0, 13)) > SERVER_MS + 300_000)
        ) {
          throw new ApiError(409, "clock_skew", "…", {
            serverTime: new Date(SERVER_MS).toISOString(),
          });
        }
      };
      const wipe = vi.spyOn(a.store, "wipeTombstoneData");
      const r = started(runner(a, api, { lastServerDate: fresh(a) }));
      await r.syncNow();
      expect(r.getStatus()).toMatchObject({ state: "idle", outbox: 0 });
      expect(wipedOn(wipe)).toEqual([DAY]);
      expect(a.store.meta.tombstonesWipedOn).toBe(DAY);
    });

    it("with nothing to push: the pull's Date corrects the clock, and 2030 never wipes", async () => {
      const relay = new FakeRelay();
      const a = await device(TEST_DEVICE_ID, undefined, { ms: year2030 });
      const wipe = vi.spyOn(a.store, "wipeTombstoneData");
      const r = started(
        runner(a, relayApi(relay).api, { lastServerDate: fresh(a) }),
      );
      await r.syncNow();
      expect(
        Math.abs(a.store.meta.clockOffsetMs - (SERVER_MS - year2030)),
      ).toBeLessThan(1_000);
      expect(wipedOn(wipe)).not.toContain("2030-01-01");
      expect(a.store.meta.tombstonesWipedOn).not.toBe("2030-01-01");
      // The next complete pull is caught up on the corrected clock.
      await r.syncNow();
      expect(a.store.meta.tombstonesWipedOn).toBe(DAY);
    });

    it("with nothing to push: the pull's Date corrects the clock before its complete page lands (the store's today, R4)", async () => {
      const relay = new FakeRelay();
      const b = await device(OTHER_DEVICE_ID);
      await b.store.run(account("Livret A"));
      await started(runner(b, relayApi(relay).api)).syncNow();
      const a = await device(TEST_DEVICE_ID, undefined, { ms: year2030 });
      const atComplete: number[] = [];
      a.store.subscribe(() => {
        if (a.store.meta.lastPulledAt !== null) {
          atComplete.push(a.store.meta.clockOffsetMs);
        }
      });
      const r = started(
        runner(a, relayApi(relay).api, { lastServerDate: fresh(a) }),
      );
      await r.syncNow();
      expect(atComplete.length).toBeGreaterThan(0);
      for (const offset of atComplete) {
        expect(Math.abs(offset - (SERVER_MS - year2030))).toBeLessThan(1_000);
      }
      // The first complete pull counts: caught up on the corrected clock.
      expect(a.store.meta.lastPulledAt).not.toBeNull();
      expect(a.store.meta.tombstonesWipedOn).toBe(DAY);
    });

    it("in local: the last known server Date corrects the clock before the wipe", async () => {
      const a = await device(TEST_DEVICE_ID, undefined, { ms: year2030 });
      const wipe = vi.spyOn(a.store, "wipeTombstoneData");
      const r = started(
        runner(a, relayApi(new FakeRelay()).api, {
          syncMode: () => "local",
          lastServerDate: fresh(a),
        }),
      );
      await r.syncNow();
      expect(wipe).toHaveBeenCalledWith(DAY, { localOnly: true });
      expect(wipedOn(wipe)).not.toContain("2030-01-01");
    });

    it("in local with no server Date: today comes from the corrected clock", async () => {
      const a = await device(TEST_DEVICE_ID, undefined, { ms: year2030 });
      await a.store.setClockOffset(SERVER_MS - year2030);
      const wipe = vi.spyOn(a.store, "wipeTombstoneData");
      const r = started(
        runner(a, relayApi(new FakeRelay()).api, { syncMode: () => "local" }),
      );
      await r.syncNow();
      expect(wipedOn(wipe)).toEqual([DAY]);
    });
  });

  it("a Date header received a while ago doesn't move a right clock", async () => {
    const relay = new FakeRelay();
    const later = SERVER_MS + 10 * 60_000;
    const a = await device(TEST_DEVICE_ID, undefined, { ms: later });
    const r = started(
      runner(a, relayApi(relay).api, {
        lastServerDate: () => ({
          date: new Date(SERVER_MS).toUTCString(),
          receivedAtMs: SERVER_MS,
        }),
      }),
    );
    await r.syncNow();
    expect(a.store.meta.clockOffsetMs).toBe(0);
  });

  it("measures the Date header's age on the monotonic clock: a phone clock moved since can't hide the skew", async () => {
    const relay = new FakeRelay();
    // Set to 2030 after the relay's answer came; 5 s passed since.
    const year2030 = Date.parse("2030-01-01T00:00:00.000Z");
    const a = await device(TEST_DEVICE_ID, undefined, { ms: year2030 });
    const mono = { ms: 1_000 };
    const r = started(
      runner(a, relayApi(relay).api, {
        lastServerDate: () => ({
          date: new Date(SERVER_MS).toUTCString(),
          receivedAtMs: 1_000,
        }),
        monoNow: () => {
          mono.ms += 5_000;
          return mono.ms;
        },
      }),
    );
    await r.syncNow();
    const offset = a.store.meta.clockOffsetMs;
    // Server time then, plus the ~5 s since, minus the wrong wall clock.
    expect(Math.abs(offset - (SERVER_MS - year2030))).toBeLessThan(60_000);
  });

  it("an expired session waits, keeping the outbox, and tells the app", async () => {
    const relay = new FakeRelay();
    const { api, calls, hooks } = relayApi(relay);
    hooks.beforePush = () => {
      throw new ApiError(401, "unauthorized", "…");
    };
    const onUnauthorized = vi.fn();
    const a = await device();
    await a.store.run(account("Compte courant"));
    const r = started(runner(a, api, { onUnauthorized }));
    await r.syncNow();
    expect(r.getStatus().state).toBe("expired");
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(calls.push).toBe(1);
    expect(await a.adapter.outboxCount()).toBeGreaterThan(0);
  });

  it("a revoked device: the runner stops sending like an expired session and names the code", async () => {
    const relay = new FakeRelay();
    const { api, hooks } = relayApi(relay);
    hooks.beforePush = () => {
      throw new ApiError(401, "device_revoked", "…");
    };
    const onUnauthorized = vi.fn();
    const a = await device();
    await a.store.run(account("Compte courant"));
    const r = started(runner(a, api, { onUnauthorized }));
    await r.syncNow();
    expect(r.getStatus().state).toBe("expired");
    expect(onUnauthorized).toHaveBeenCalledWith("device_revoked");
  });

  it("a kill between push and acknowledge resends the same rows, once on the relay", async () => {
    const relay = new FakeRelay();
    const raw = new DatabaseSync(":memory:");
    const a = await device(TEST_DEVICE_ID, raw);
    await a.store.run(account("Compte courant"));
    await a.store.run(account("Livret A"));
    const first = relayApi(relay);
    // The relay keeps the push, then the app dies before the answer.
    first.hooks.afterPush = () => {
      throw offline();
    };
    await started(runner(a, first.api)).syncNow();
    const sent = relay.pushes[0]?.map((x) => [x.hlc, [...x.blob]]);
    const kept = relay.seq;
    a.store.close();

    // Relaunch: the outbox is still there and goes again, unchanged.
    const again = await device(TEST_DEVICE_ID, raw, a.clock);
    expect(await again.adapter.outboxCount()).toBe(sent?.length);
    const second = relayApi(relay);
    await started(runner(again, second.api)).syncNow();
    expect(relay.pushes[1]?.map((x) => [x.hlc, [...x.blob]])).toEqual(sent);
    expect(relay.seq).toBe(kept);
    expect(await again.adapter.outboxCount()).toBe(0);
    expect(
      again.store.state
        .all("account")
        .map((x) => x.name)
        .sort(),
    ).toEqual(["Compte courant", "Livret A"]);
  });

  it("a pull cut mid-way resumes from the cursor saved before the cut", async () => {
    const relay = new FakeRelay();
    relay.pageSize = 2;
    const b = await device(OTHER_DEVICE_ID);
    for (const name of ["A", "B", "C", "D", "E"]) {
      await b.store.run(account(name));
    }
    await started(runner(b, relayApi(relay).api)).syncNow();
    const total = relay.seq;
    expect(total).toBeGreaterThan(4);

    const raw = new DatabaseSync(":memory:");
    const a = await device(TEST_DEVICE_ID, raw);
    const cut = relayApi(relay);
    cut.hooks.beforePull = (after) => {
      if (after > 0) throw offline();
    };
    await started(runner(a, cut.api)).syncNow();
    expect(cut.calls.pull).toEqual([0, 2]);
    expect(a.store.cursor).toBe(2);
    a.store.close();

    // Even after a relaunch, it goes on from 2.
    const again = await device(TEST_DEVICE_ID, raw, a.clock);
    const resumed = relayApi(relay);
    await started(runner(again, resumed.api)).syncNow();
    expect(resumed.calls.pull[0]).toBe(2);
    expect(again.store.cursor).toBe(total);
    expect(
      again.store.state
        .all("account")
        .map((x) => x.name)
        .sort(),
    ).toEqual(["A", "B", "C", "D", "E"]);
  });

  it("sends a big outbox in batches of 100 at most", async () => {
    const relay = new FakeRelay();
    const { api } = relayApi(relay);
    const a = await device();
    for (let i = 0; i < 130; i++) await a.store.run(account(`Compte ${i}`));
    const r = started(runner(a, api));
    await r.syncNow();
    expect(relay.pushes.map((p) => p.length)).toEqual([100, 31]);
    expect(await a.adapter.outboxCount()).toBe(0);
  });

  it("a page that goes back never moves the saved cursor back", async () => {
    const relay = new FakeRelay();
    const b = await device(OTHER_DEVICE_ID);
    for (const name of ["A", "B", "C"]) await b.store.run(account(name));
    await started(runner(b, relayApi(relay).api)).syncNow();
    const total = relay.seq;

    const raw = new DatabaseSync(":memory:");
    const a = await device(TEST_DEVICE_ID, raw);
    await started(runner(a, relayApi(relay).api)).syncNow();
    expect(a.store.cursor).toBe(total);

    // A relay that answers a page below the cursor, saying there is more.
    const pulls: number[] = [];
    const lying: RelayApi = {
      push: async (rows) => relay.push(rows),
      pull: async (after) => {
        pulls.push(after);
        return { records: [], seq: 1, more: true };
      },
    };
    await started(runner(a, lying)).syncNow();
    expect(pulls).toEqual([total]);
    expect(a.store.cursor).toBe(total);
    a.store.close();
    const again = await device(TEST_DEVICE_ID, raw, a.clock);
    expect(again.store.cursor).toBe(total);
  });

  it("keeps each push under the relay's 1 MB body: big rows go a few at a time", async () => {
    const rowOf = (n: number, bytes: number): SealedRow => ({
      slot: new Uint8Array(16).fill(n),
      epoch: 1,
      hlc: `0001765000000000-0000-${TEST_DEVICE_ID}`,
      blob: new Uint8Array(bytes).fill(n),
    });
    let queue = Array.from({ length: 25 }, (_, i) => rowOf(i, 60_000));
    const store = {
      pending: (max: number) => queue.slice(0, max),
      acknowledge: async (slots: Uint8Array[]) => {
        queue = queue.filter((r) => !slots.includes(r.slot));
      },
      applyPulled: async () => {},
      setClockOffset: async () => {},
      wipeTombstoneData: async () => 0,
      cursor: 0,
      quarantineCount: 0,
      meta: {
        clockOffsetMs: 0,
        lastPulledAt: null,
        tombstonesWipedOn: DAY,
      },
      subscribe: () => () => {},
      doubtedDate: null,
    } as unknown as SyncStore;
    const bodies: number[] = [];
    const sizes: number[] = [];
    const relay = relayApiOf({
      syncPush: async ({ body }: { body: { records: unknown[] } }) => {
        bodies.push(JSON.stringify(body).length);
        sizes.push(body.records.length);
        return { seq: 1, superseded: [] };
      },
      syncPull: async () => ({ records: [], seq: 0, more: false }),
    } as unknown as Parameters<typeof relayApiOf>[0]);
    const r = started(
      createSyncRunner({
        store,
        relay,
        outboxCount: async () => queue.length,
        syncMode: () => "cloud",
        now: () => SERVER_MS,
      }),
    );
    await r.syncNow();
    // 60,000 bytes stay within the ordinary per-row cap.
    expect(sizes).toEqual([11, 11, 3]);
    for (const length of bodies) expect(length).toBeLessThan(PUSH_MAX_BYTES);
    expect(queue).toEqual([]);
  });

  it("refresh rejects with the error when the relay can't be reached", async () => {
    const relay = new FakeRelay();
    const { api, hooks } = relayApi(relay);
    hooks.beforePull = () => {
      throw offline();
    };
    const a = await device();
    const r = started(runner(a, api));
    await expect(r.refresh()).rejects.toBeInstanceOf(ApiError);
  });

  it("counts the quarantine", async () => {
    const relay = new FakeRelay();
    const a = await device();
    // A row sealed under a key this device doesn't have.
    relay.push([
      {
        slot: new Uint8Array(16).fill(7),
        epoch: 1,
        hlc: `${SERVER_MS}-0000-${OTHER_DEVICE_ID}`,
        blob: new Uint8Array(60).fill(3),
      },
    ]);
    const r = started(runner(a, relayApi(relay).api));
    await r.syncNow();
    expect(r.getStatus().quarantine).toBe(1);
  });

  it("tells its listeners when the status changes", async () => {
    const relay = new FakeRelay();
    const a = await device();
    const r = started(runner(a, relayApi(relay).api));
    const seen: string[] = [];
    r.subscribe(() => seen.push(r.getStatus().state));
    await a.store.run(account("Compte courant"));
    await r.syncNow();
    expect(seen).toContain("sending");
    expect(seen.at(-1)).toBe("idle");
  });

  it("holds the push while the first envelope isn't on the relay; the pull still runs", async () => {
    const relay = new FakeRelay();
    const { api, calls } = relayApi(relay);
    const a = await device();
    let held = true;
    await a.store.run(account("Compte courant"));
    const r = started(runner(a, api, { holdPush: () => held }));
    await r.syncNow();

    expect(calls.push).toBe(0);
    expect(calls.pull).toEqual([0]);
    expect(relay.slots.size).toBe(0);
    expect(r.getStatus().outbox).toBeGreaterThan(0);
    expect(r.getStatus().state).toBe("idle");

    held = false;
    await r.syncNow();
    expect(calls.push).toBe(1);
    expect(relay.slots.size).toBeGreaterThan(0);
    expect(r.getStatus().outbox).toBe(0);
  });

  it("says when the first pull is done (the store's firstPullDone, kept across a clock correction)", async () => {
    const relay = new FakeRelay();
    const a = await device();
    const r = started(runner(a, relayApi(relay).api));
    expect(r.getStatus().pulled).toBe(false);
    await r.syncNow();
    expect(r.getStatus().pulled).toBe(true);
    // A clock correction forgets the pull's time, not that it happened.
    await a.store.setClockOffset(60_000);
    expect(a.store.meta.lastPulledAt).toBeNull();
    await a.store.run(account("Compte courant"));
    expect(r.getStatus().pulled).toBe(true);
  });

  it("shows how far a long pull is from the pages' head", async () => {
    const relay = new FakeRelay();
    const b = await device(OTHER_DEVICE_ID);
    for (let i = 0; i < 6; i++) await b.store.run(account(`Compte ${i}`));
    const rb = started(runner(b, relayApi(relay).api));
    await rb.syncNow();
    relay.pageSize = 2;

    const a = await device();
    const { api, hooks } = relayApi(relay);
    const r = started(runner(a, api));
    const seen: (number | null)[] = [];
    hooks.beforePull = () => seen.push(r.getStatus().progress ?? null);
    await r.syncNow();

    // Before each page: nothing yet, then a growing fraction below 1.
    expect(seen[0]).toBeNull();
    const fractions = seen.slice(1) as number[];
    expect(fractions.length).toBeGreaterThan(1);
    expect(fractions[0]).toBeGreaterThan(0);
    for (let i = 1; i < fractions.length; i++) {
      expect(fractions[i]).toBeGreaterThan(fractions[i - 1] as number);
    }
    expect(Math.max(...fractions)).toBeLessThan(1);
    // Done: no figure.
    expect(r.getStatus().progress).toBeNull();
    expect(r.getStatus().pulled).toBe(true);
  });
});

describe("interrupted sync cycles", () => {
  it("reports a stale key after a network outage", async () => {
    const { api, hooks } = relayApi(new FakeRelay());
    const r = started(runner(await device(), api));
    hooks.beforePull = () => {
      throw offline();
    };
    await r.syncNow();
    hooks.beforePull = () => {
      throw new ApiError(409, "epoch_stale", "epoch");
    };
    await r.syncNow();
    expect(r.getStatus()).toMatchObject({
      state: "failed",
      error: "epoch_stale",
    });
  });

  it("does not expire a replacement session on a stopped runner's response", async () => {
    const { api, hooks } = relayApi(new FakeRelay());
    const onUnauthorized = vi.fn();
    const r = started(runner(await device(), api, { onUnauthorized }));
    hooks.beforePull = () => {
      r.stop();
      throw new ApiError(401, "unauthorized", "expired");
    };
    await r.syncNow();
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it("stops uploading at the in-flight batch when switched to local", async () => {
    const { api, calls, hooks } = relayApi(new FakeRelay());
    const d = await device();
    await d.store.run(account("A"));
    await d.store.run(account("B"));
    const r = started(runner(d, api, { batchMax: 1 }));
    hooks.afterPush = () => r.setSyncMode("local");
    await r.syncNow();
    expect(calls).toEqual({ push: 1, pull: [] });
    expect(d.store.outboxCount).toBeGreaterThan(0);
  });

  it("does not mark a stopped pull as landed", async () => {
    const { api, hooks } = relayApi(new FakeRelay());
    const d = await device();
    const r = started(runner(d, api));
    hooks.beforePull = () => r.stop();
    await r.syncNow();
    expect(d.store.firstPullDone).toBe(false);
  });

  it("reports a non-advancing page and retries it", async () => {
    const { api } = relayApi(new FakeRelay());
    const pull = vi.fn(async () => ({ records: [], more: true, seq: 0 }));
    const r = started(runner(await device(), { ...api, pull }));
    await expect(r.refresh()).rejects.toBeInstanceOf(ApiError);
    expect(r.getStatus().pulled).toBe(false);
    expect(pull).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
  });
});

it("resumes a cut replay after SQLite reopen and restores the missing versions exactly once", async () => {
  const local = await device();
  const other = await device(OTHER_DEVICE_ID);
  const relay = new FakeRelay();
  for (const name of ["A", "B", "C", "D"]) await local.store.run(account(name));
  const old = relayApi(relay).api;
  const issued = "0193a5b2-7c00-7000-8000-0000000000e1";
  await started(
    runner(local, {
      ...old,
      pull: async (after) => ({ ...relay.pull(after), receipt: issued }),
    }),
  ).syncNow();
  const cursor = local.store.cursor;
  const lost = relay.pull(0).records;
  const restored = new FakeRelay();
  for (const name of ["E", "F"]) await other.store.run(account(name));
  await started(runner(other, relayApi(restored).api)).syncNow();
  const expected = new Map<string, string>();
  for (const row of [...lost, ...restored.pull(0).records]) {
    const key = String(row.slot);
    if ((expected.get(key) ?? "") < row.hlc) expected.set(key, row.hlc);
  }
  restored.pageSize = 1;
  let cut = true;
  const api: RelayApi = {
    ...relayApi(restored).api,
    pull: async (after, receipt) => {
      if (receipt === issued)
        return { ...restored.pull(0), replay: true, receipt: "new" };
      if (cut) throw offline();
      return { ...restored.pull(after), receipt: "new" };
    },
  };
  const first = started(runner(local, api));
  await first.syncNow();
  expect(first.getStatus().state).toBe("offline");
  first.stop();
  local.store.close();
  const again = await device(TEST_DEVICE_ID, local.raw, local.clock);
  expect(again.store.cursor).toBe(cursor);
  expect(again.store.meta.pullReceipt).toBe(issued);
  cut = false;
  const retry = started(runner(again, api));
  await retry.syncNow();
  expect(retry.getStatus().state).toBe("idle");
  expect(
    again.store.state
      .all("account")
      .map((a) => a.name)
      .sort(),
  ).toEqual(["A", "B", "C", "D", "E", "F"]);
  expect(again.store.outboxCount).toBe(0);
  expect(again.store.quarantineCount).toBe(0);
  expect(
    new Map(
      [...restored.slots.values()].map(({ row }) => [
        String(row.slot),
        row.hlc,
      ]),
    ),
  ).toEqual(expected);
  const fresh = await device(OTHER_DEVICE_ID);
  await started(runner(fresh, relayApi(restored).api)).syncNow();
  expect(fresh.store.state.records("account")).toEqual(
    again.store.state.records("account"),
  );
});
