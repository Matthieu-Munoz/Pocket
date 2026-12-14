import { DatabaseSync } from "node:sqlite";
import { ApiError, type Id, type IsoDate } from "@pocket/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createLocalController, type LocalController } from "./controller";
import { createKeyStore, type SecureStoreLike } from "./key-store";
import { relayApiOf } from "./relay";
import { createSqliteAdapter } from "./sqlite-adapter";
import {
  FakeRelay,
  provider,
  TEST_DATA_KEY,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
  testDb,
} from "./test-support";

const entry = {
  pocketId: TEST_POCKET_ID,
  deviceId: TEST_DEVICE_ID,
  epoch: 1,
  dataKey: TEST_DATA_KEY,
};

function secure(): SecureStoreLike & { items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItemAsync: async (k) => items.get(k) ?? null,
    setItemAsync: async (k, v) => {
      items.set(k, v);
    },
    deleteItemAsync: async (k) => {
      items.delete(k);
    },
  };
}

const live: LocalController[] = [];
function controller(
  raw: DatabaseSync,
  s: SecureStoreLike,
  relay = new FakeRelay(),
  log: string[] = [],
) {
  let n = 0;
  const c = createLocalController({
    adapter: async () => createSqliteAdapter(testDb(raw)),
    keys: createKeyStore(s),
    provider,
    relay: {
      pull: async (after) => relay.pull(after),
      push: async (rows) => relay.push(rows),
    },
    wallMs: () => Date.parse("2026-12-13T10:00:00.000Z") + n,
    today: () => "2026-12-13" as IsoDate,
    newId: () =>
      `01939a00-0000-7000-8000-${(++n).toString(16).padStart(12, "0")}` as Id,
    log: (line) => log.push(line),
  });
  live.push(c);
  return c;
}

afterEach(() => {
  for (const c of live.splice(0)) c.sync()?.stop();
});

const account = {
  type: "account.create",
  body: {
    name: "Compte courant",
    kind: "current",
    startingBalance: 10_000,
    startingDate: "2026-12-01",
    sortOrder: 0,
  },
} as const;

describe("the local controller", () => {
  it("first run: no key; a key saved by the first run opens the store and syncs", async () => {
    const raw = new DatabaseSync(":memory:");
    const relay = new FakeRelay();
    const s = secure();
    const c = controller(raw, s, relay);
    expect(await c.open()).toEqual({ phase: "noKey" });
    const store = await c.startWithKey(entry);
    expect(c.getPhase()).toEqual({ phase: "ready", store });
    await store.run(account);
    await c.sync()?.settled();
    expect(relay.slots.size).toBeGreaterThan(0);
    expect(c.getSyncStatus().state).toBe("idle");
    expect(s.items.size).toBe(1);
  });

  it("logs the cold start and tells its listeners", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    await createKeyStore(s).save(entry);
    const log: string[] = [];
    const c = controller(raw, s, new FakeRelay(), log);
    const seen = vi.fn();
    c.subscribe(seen);
    const before = c.getVersion();
    const phase = await c.open();
    expect(phase.phase).toBe("ready");
    expect(log.some((l) => /^POCKET_COLD \d+$/.test(l))).toBe(true);
    expect(seen).toHaveBeenCalled();
    expect(c.getVersion()).toBeGreaterThan(before);
  });

  it("store present, key missing: keyMissing (the restore screen)", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    const c = controller(raw, s);
    const store = await c.startWithKey(entry);
    await store.run(account);
    c.sync()?.stop();
    s.items.clear();
    const log: string[] = [];
    expect(await controller(raw, s, new FakeRelay(), log).open()).toEqual({
      phase: "keyMissing",
    });
    expect(log).toContain("POCKET_STORE key missing aside_1");
  });

  it("key missing stays the restore screen: on every later open and every launch", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    const c = controller(raw, s);
    const store = await c.startWithKey(entry);
    await store.run(account);
    c.sync()?.stop();
    store.close();
    s.items.clear();

    const after = controller(raw, s);
    expect(await after.open()).toEqual({ phase: "keyMissing" });
    // Another screen mounts (useLocalPhase opens again).
    expect(await after.open()).toEqual({ phase: "keyMissing" });
    // The app is closed before the restore, then launched again.
    expect(await controller(raw, s).open()).toEqual({ phase: "keyMissing" });
  });

  it("restored with the 12 words (the same key): the unsent changes are sent, once", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    const down = new FakeRelay();
    down.push = () => {
      throw new ApiError(0, "network", "network");
    };
    down.pull = () => {
      throw new ApiError(0, "network", "network");
    };
    const c = controller(raw, s, down);
    const store = await c.startWithKey(entry);
    await store.run(account);
    await c.sync()?.settled();
    const unsent = c.getSyncStatus().outbox;
    expect(unsent).toBeGreaterThan(0);
    c.sync()?.stop();
    store.close();
    s.items.clear(); // the Keystore key lost (a device transfer)

    const relay = new FakeRelay();
    const after = controller(raw, s, relay);
    expect(await after.open()).toEqual({ phase: "keyMissing" });
    const restored = await after.startWithKey(entry);
    expect(restored.state.all("account").map((a) => a.name)).toEqual([
      "Compte courant",
    ]);
    await after.sync()?.settled();
    expect(relay.pushes.flat()).toHaveLength(unsent);
    expect(after.getSyncStatus().outbox).toBe(0);
    after.sync()?.stop();
    restored.close();

    const relaunch = controller(raw, s, relay);
    expect((await relaunch.open()).phase).toBe("ready");
    await relaunch.sync()?.settled();
    expect(relay.pushes.flat()).toHaveLength(unsent);
  });

  it("the sync mode is kept for the next launch", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    const relay = new FakeRelay();
    const c = controller(raw, s, relay);
    await c.startWithKey(entry);
    await c.setSyncMode("local");
    await c.sync()?.settled();
    c.sync()?.stop();

    const again = controller(raw, s, relay);
    await again.open();
    await again.sync()?.settled();
    expect(again.getSyncStatus().state).toBe("local");
  });

  it("the background rewrites the snapshot", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    const c = controller(raw, s);
    const store = await c.startWithKey(entry);
    await store.run(account);
    await c.onBackground();
    const snap = raw
      .prepare("SELECT journal_seq FROM snapshot WHERE id = 1")
      .get() as { journal_seq: number };
    expect(snap.journal_seq).toBeGreaterThan(0);
  });

  it("an adapter that can't open: failed, and open tries again", async () => {
    let fail = true;
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    const c = createLocalController({
      adapter: async () => {
        if (fail) throw new Error("sqlite");
        return createSqliteAdapter(testDb(raw));
      },
      keys: createKeyStore(s),
      provider,
      relay: relayApiOf({
        syncPull: async () => ({ records: [], seq: 0, more: false }),
        syncPush: async () => ({ seq: 0, superseded: [] }),
      }),
      wallMs: () => Date.now(),
      today: () => "2026-12-13" as IsoDate,
      newId: () => "01939a00-0000-7000-8000-000000000001" as Id,
    });
    expect(await c.open()).toEqual({ phase: "failed" });
    fail = false;
    expect(await c.open()).toEqual({ phase: "noKey" });
  });

  it("reads the key while the database opens, once, and still opens", async () => {
    const raw = new DatabaseSync(":memory:");
    await createSqliteAdapter(testDb(raw)).hasData();
    const s = secure();
    await createKeyStore(s).save(entry);
    const events: string[] = [];
    const read = s.getItemAsync;
    s.getItemAsync = async (k, o) => {
      events.push("key");
      return read(k, o);
    };
    let release: () => void = () => {};
    const opening = new Promise<void>((r) => {
      release = r;
    });
    const c = createLocalController({
      adapter: async () => {
        events.push("database");
        await opening;
        events.push("database opened");
        return createSqliteAdapter(testDb(raw));
      },
      keys: createKeyStore(s),
      provider,
      relay: relayApiOf({
        syncPull: async () => ({ records: [], seq: 0, more: false }),
        syncPush: async () => ({ seq: 0, superseded: [] }),
      }),
      wallMs: () => Date.parse("2026-12-13T10:00:00.000Z"),
      today: () => "2026-12-13" as IsoDate,
      newId: () => "01939a00-0000-7000-8000-000000000001" as Id,
    });
    live.push(c);
    const opened = c.open();
    await vi.waitFor(() => expect(events).toContain("key"));
    expect(events).not.toContain("database opened");
    release();
    expect((await opened).phase).toBe("ready");
    expect(events.filter((e) => e === "key")).toEqual(["key"]);
  });

  it("a key that can't be read while the database opens: failed, and open tries again", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    await createKeyStore(s).save(entry);
    const read = s.getItemAsync;
    let busy = true;
    s.getItemAsync = async (k, o) => {
      if (busy) throw new Error("keystore busy");
      return read(k, o);
    };
    const c = controller(raw, s);
    expect(await c.open()).toEqual({ phase: "failed" });
    busy = false;
    expect((await c.open()).phase).toBe("ready");
  });
});
