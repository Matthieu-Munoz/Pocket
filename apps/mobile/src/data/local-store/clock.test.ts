// The trusted today offline, on the phone's own wiring (Phase 7, Task K1,
// ledger G-5): the controller, the runner and the SQLite store over a relay
// whose `Date` came before the network went, the wall clock then set by hand.
// The store's own rules are packages/shared/src/local/clock.test.ts.
import { DatabaseSync } from "node:sqlite";
import { ApiError, type Id, POCKET_TIME_ZONE, todayIn } from "@pocket/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createLocalController, type LocalController } from "./controller";
import { createKeyStore, type SecureStoreLike } from "./key-store";
import type { ServerDate } from "./relay-fetch";
import { createSqliteAdapter } from "./sqlite-adapter";
import {
  FakeRelay,
  provider,
  TEST_DATA_KEY,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
  testDb,
} from "./test-support";

const REAL = Date.parse("2026-12-10T18:00:00.000Z");
const IN_2030 = Date.parse("2030-06-15T10:00:00.000Z");
const HOUR = 3_600_000;

/** One phone over several launches: its clocks, its disk, its network. */
const phone = {
  real: REAL,
  wall: REAL,
  elapsed: HOUR,
  boot: 3,
  online: true,
  raw: new DatabaseSync(":memory:"),
  items: new Map<string, string>(),
  relay: new FakeRelay(),
};
const pass = (ms: number) => {
  phone.real += ms;
  phone.wall += ms;
  phone.elapsed += ms;
};
const live: LocalController[] = [];
let ids = 0;

const secure: SecureStoreLike = {
  getItemAsync: async (k) => phone.items.get(k) ?? null,
  setItemAsync: async (k, v) => void phone.items.set(k, v),
  deleteItemAsync: async (k) => void phone.items.delete(k),
};

/** The app's process: a new one knows no `Date` until the relay answers. */
function launch(): LocalController {
  for (const c of live.splice(0)) c.sync()?.stop();
  let lastDate: ServerDate | null = null;
  const answer = <T>(work: () => T): T => {
    if (!phone.online) throw new ApiError(0, "network", "…");
    lastDate = {
      date: new Date(phone.real).toUTCString(),
      receivedAtMs: phone.elapsed,
    };
    return work();
  };
  const c = createLocalController({
    adapter: async () => createSqliteAdapter(testDb(phone.raw)),
    keys: createKeyStore(secure),
    provider,
    relay: {
      pull: async (after) => answer(() => phone.relay.pull(after)),
      push: async (rows) => answer(() => phone.relay.push(rows)),
    },
    wallMs: () => phone.wall,
    bootClock: () => ({ elapsedMs: phone.elapsed, boot: phone.boot }),
    monoNow: () => phone.elapsed,
    lastServerDate: () => lastDate,
    today: (ms) => todayIn(POCKET_TIME_ZONE, new Date(ms)),
    todayAt: (ms) => todayIn(POCKET_TIME_ZONE, new Date(ms)),
    newId: () =>
      `01939a00-0000-7000-8000-${(++ids).toString(16).padStart(12, "0")}` as Id,
  });
  live.push(c);
  return c;
}

const entry = {
  pocketId: TEST_POCKET_ID,
  deviceId: TEST_DEVICE_ID,
  dataKey: TEST_DATA_KEY,
  epoch: 1,
};

/** What `deviceToday()` reads (device.ts): the device's clock plus the meta's offset. */
function nowOf(c: LocalController): number {
  const phase = c.getPhase();
  if (phase.phase !== "ready") throw new Error(phase.phase);
  return phase.store.meta.clockOffsetMs + phone.wall;
}

async function firstSync(): Promise<LocalController> {
  const c = launch();
  await c.open();
  await c.startWithKey(entry);
  await c.sync()?.settled();
  return c;
}

beforeEach(() => {
  Object.assign(phone, {
    real: REAL,
    wall: REAL,
    elapsed: HOUR,
    boot: 3,
    online: true,
    raw: new DatabaseSync(":memory:"),
    items: new Map(),
    relay: new FakeRelay(),
  });
});
afterEach(() => {
  for (const c of live.splice(0)) c.sync()?.stop();
});

describe("the trusted today offline (G-5)", () => {
  it("synced, then offline and the clock set to 2030: the real time, across a kill, then online with nothing stamped ahead", async () => {
    const c = await firstSync();
    phone.online = false;
    pass(HOUR);
    phone.wall = IN_2030;
    expect(nowOf(c)).toBe(phone.real);

    const again = launch();
    await again.open();
    expect(nowOf(again)).toBe(phone.real);
    const phase = again.getPhase();
    if (phase.phase !== "ready") throw new Error(phase.phase);
    await phase.store.run({
      type: "account.create",
      body: {
        name: "Compte courant",
        kind: "current",
        startingBalance: 10_000,
        startingDate: "2026-12-01",
        sortOrder: 0,
      },
    });
    await again.sync()?.settled();

    phone.online = true;
    await again.sync()?.syncNow();
    expect(again.getSyncStatus()).toMatchObject({ state: "idle", outbox: 0 });
    for (const { row } of phone.relay.slots.values()) {
      const ms = Number(row.hlc.slice(0, 13));
      expect(Math.abs(ms - phone.real)).toBeLessThan(5_000);
    }
  });

  it("hours of deep sleep between the Date and its use: counted, the corrected clock right", async () => {
    const c = await firstSync();
    phone.online = false;
    // The last `Date` is 9 hours old when the next check reads it; the wall
    // clock moved meanwhile.
    pass(9 * HOUR);
    phone.wall = IN_2030;
    await c.setSyncMode("local");
    await c.sync()?.syncNow();
    expect(nowOf(c)).toBe(phone.real);
  });

  it("a relay that answers clock_skew anchors the clock and takes the push", async () => {
    phone.wall = IN_2030;
    const c = launch();
    phone.online = false;
    await c.open();
    const store = await c.startWithKey(entry);
    await c.sync()?.settled();
    expect(nowOf(c)).toBe(IN_2030); // no relay date yet: the device clock
    const push = phone.relay.push.bind(phone.relay);
    phone.relay.push = (rows) => {
      if (rows.some((r) => Number(r.hlc.slice(0, 13)) > phone.real + 300_000)) {
        throw new ApiError(400, "clock_skew", "…", {
          serverTime: new Date(phone.real).toISOString(),
        } as never);
      }
      return push(rows);
    };
    await store.run({
      type: "account.create",
      body: {
        name: "Livret A",
        kind: "savings",
        startingBalance: 0,
        startingDate: "2026-12-01",
        sortOrder: 1,
      },
    });
    phone.online = true;
    await c.sync()?.syncNow();
    expect(c.getSyncStatus()).toMatchObject({ state: "idle", outbox: 0 });
    phone.wall = REAL;
    expect(nowOf(c)).toBe(phone.real);
  });

  it("the clock set to 2030 offline, the app sent to the background, then the phone restarted: the real time (C-2)", async () => {
    const c = await firstSync();
    phone.online = false;
    pass(HOUR);
    phone.wall = IN_2030;
    await c.onBackground();
    pass(60_000);
    Object.assign(phone, { elapsed: 9_000, boot: 4 });
    const again = launch();
    await again.open();
    expect(nowOf(again)).toBe(phone.real);
  });

  it("the phone restarted offline: the wall clock plus the kept offset, never before the anchor", async () => {
    phone.wall = REAL + 600_000; // ten minutes fast
    await firstSync();
    phone.online = false;
    pass(2 * HOUR);
    Object.assign(phone, { elapsed: 9_000, boot: 4 });
    let c = launch();
    await c.open();
    expect(nowOf(c)).toBe(phone.real);
    phone.wall = Date.parse("2023-06-16T10:00:00.000Z");
    Object.assign(phone, { elapsed: 9_000, boot: 5 });
    c = launch();
    await c.open();
    expect(nowOf(c)).toBe(REAL);
  });
});
