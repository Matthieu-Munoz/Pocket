import { DatabaseSync } from "node:sqlite";
import { ApiError, type Id, type IsoDate } from "@pocket/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createLocalController,
  HOME_LABEL_PREF,
  KeyJobStoppedError,
  type LocalController,
  SYNC_STOPPED_PREF,
} from "./controller";
import { createKeyStore, type SecureStoreLike } from "./key-store";
import { relayApiOf } from "./relay";
import { createSqliteAdapter, type SqliteAdapter } from "./sqlite-adapter";
import {
  FakeRelay,
  provider,
  seedOf,
  TEST_DATA_KEY,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
  testDb,
} from "./test-support";

const OTHER_POCKET_ID = "01939a00-0000-7000-8000-0000000000ff" as Id;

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
  wrap: (a: SqliteAdapter) => SqliteAdapter = (a) => a,
) {
  let n = 0;
  const c = createLocalController({
    adapter: async () => wrap(createSqliteAdapter(testDb(raw))),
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

function failing() {
  const fail = { readMeta: false, removeStore: false, removeEverything: false };
  const wrap = (a: SqliteAdapter): SqliteAdapter => ({
    ...a,
    readMeta: async () => {
      if (fail.readMeta) throw new Error("disk");
      return a.readMeta();
    },
    removeStore: async (change) => {
      if (fail.removeStore) throw new Error("disk");
      return a.removeStore(change);
    },
    removeEverything: async () => {
      if (fail.removeEverything) throw new Error("disk");
      return a.removeEverything();
    },
  });
  return { fail, wrap };
}
const openStore = (c: LocalController) => {
  const phase = c.getPhase();
  if (phase.phase !== "ready") throw new Error(phase.phase);
  return phase.store;
};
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

describe("a long pull (Y7)", () => {
  /** A relay holding five accounts, one row a page, and a phone that has pulled none. */
  async function longPull() {
    const relay = new FakeRelay();
    const other = controller(new DatabaseSync(":memory:"), secure(), relay);
    const filled = await other.startWithKey(entry);
    for (let n = 0; n < 5; n++) {
      await filled.run({
        ...account,
        body: { ...account.body, name: `Compte ${n}`, sortOrder: n },
      });
    }
    await filled.settled();
    await other.sync()?.syncNow();
    const pages = relay.slots.size;
    expect(pages).toBeGreaterThanOrEqual(5);
    relay.pageSize = 1;

    const s = secure();
    let onPage = async (_page: number) => {};
    let page = 0;
    const pull = relay.pull.bind(relay);
    const c = controller(new DatabaseSync(":memory:"), s, {
      ...relay,
      push: relay.push.bind(relay),
      pull: (async (after: number) => {
        await onPage(page++);
        return pull(after);
      }) as never,
    } as unknown as FakeRelay);
    return {
      c,
      pages,
      accounts: () => {
        const phase = c.getPhase();
        return phase.phase === "ready" ? phase.store.state.all("account") : [];
      },
      eachPage: (f: (page: number) => Promise<void>) => {
        onPage = f;
      },
    };
  }

  it("the screens' state changes once, at its end, not at each page", async () => {
    const { c, pages, accounts, eachPage } = await longPull();
    const versions = new Set<number>();
    const landed: number[] = [];
    eachPage(async () => {
      versions.add(c.getStateVersion());
      landed.push(accounts().length);
    });
    const told: number[] = [];
    c.subscribe(() => told.push(c.getStateVersion()));
    await c.startWithKey(entry);
    const opened = c.getStateVersion();
    await c.sync()?.settled();
    expect(landed.length).toBeGreaterThanOrEqual(pages);
    // The rows landed page by page, the state's version held.
    expect(landed.at(-1)).toBeGreaterThan(1);
    expect([...versions].filter((v) => v > opened)).toEqual([]);
    expect(c.getStateVersion()).toBe(opened + 1);
    expect(told.at(-1)).toBe(opened + 1);
    expect(accounts()).toHaveLength(5);
  });

  it("a save made during it shows at once", async () => {
    const { c, eachPage } = await longPull();
    let before = 0;
    let after = 0;
    eachPage(async (page) => {
      if (page !== 3) return;
      const phase = c.getPhase();
      if (phase.phase !== "ready") throw new Error(phase.phase);
      before = c.getStateVersion();
      await phase.store.run({
        ...account,
        body: { ...account.body, name: "Livret A", sortOrder: 9 },
      });
      after = c.getStateVersion();
    });
    await c.startWithKey(entry);
    await c.sync()?.settled();
    expect(after).toBe(before + 1);
  });

  it("cut half-way: what landed shows once the sync stops", async () => {
    const { c, accounts, eachPage } = await longPull();
    let during = 0;
    eachPage(async (page) => {
      if (page < 3) return;
      during = c.getStateVersion();
      throw new ApiError(0, "network", "…");
    });
    await c.startWithKey(entry);
    await c.sync()?.settled();
    expect(c.getSyncStatus().state).toBe("offline");
    expect(accounts().length).toBeGreaterThan(0);
    expect(c.getStateVersion()).toBe(during + 1);
  });
});

describe("the local controller", () => {
  it("discardUnsent: the changes that can't be sent go only with SUPPRIMER; the records stay", async () => {
    const raw = new DatabaseSync(":memory:");
    const relay = new FakeRelay();
    const c = controller(raw, secure(), relay);
    await c.open();
    const store = await c.startWithKey(entry);
    // Sync off here (nothing goes up): the change stays in the outbox.
    await c.setSyncMode("local");
    await store.run(account);
    await c.sync()?.settled();
    expect(await c.unsentCount()).toBeGreaterThan(0);

    await expect(c.discardUnsent("oui" as "SUPPRIMER")).rejects.toThrow();
    expect(await c.unsentCount()).toBeGreaterThan(0);

    await c.discardUnsent("SUPPRIMER");
    expect(await c.unsentCount()).toBe(0);
    expect(c.getSyncStatus().outbox).toBe(0);
    expect(store.state.all("account")).toHaveLength(1);
    expect(relay.slots.size).toBe(0);
  });

  it("keepOwnUnsent: this phone's sent changes come back as unsent; a Pocket's prefs go with the wipe", async () => {
    const raw = new DatabaseSync(":memory:");
    const relay = new FakeRelay();
    const c = controller(raw, secure(), relay);
    await c.open();
    const store = await c.startWithKey(entry);
    await store.run(account);
    await c.sync()?.settled();
    expect(await c.unsentCount()).toBe(0);
    // Sync off (the relay refuses), then the changes the home may lack.
    await c.setSyncMode("local");
    const kept = await c.keepOwnUnsent({ pulledSeq: 0 });
    expect(kept).toBeGreaterThan(0);
    expect(await c.unsentCount()).toBe(kept);
    expect(c.getSyncStatus().outbox).toBe(kept);

    expect(await c.pocketPref("syncStopped")).toBeNull();
    await c.setPocketPref("syncStopped", "1");
    expect(await c.pocketPref("syncStopped")).toBe("1");
    await c.setPocketPref("syncStopped", null);
    expect(await c.pocketPref("syncStopped")).toBeNull();
    await c.setPocketPref("syncStopped", "1");
    await c.wipe();
    await c.startWithKey(entry);
    expect(await c.pocketPref("syncStopped")).toBeNull();
  });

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

  it("a new Pocket's store holds its push until its first envelope lands", async () => {
    const raw = new DatabaseSync(":memory:");
    const relay = new FakeRelay();
    const c = controller(raw, secure(), relay);
    expect(await c.open()).toEqual({ phase: "noKey" });
    expect(c.firstEnvelope()).toBeNull();
    // Set before the store opens: nothing it seals goes up before.
    await c.setFirstEnvelope(TEST_POCKET_ID, "pending");
    const store = await c.startWithKey(entry);
    await store.run(account);
    await c.sync()?.settled();
    expect(c.firstEnvelope()).toBe("pending");
    expect(relay.slots.size).toBe(0);
    expect(c.getSyncStatus().outbox).toBeGreaterThan(0);

    await c.setFirstEnvelope(TEST_POCKET_ID, null);
    await c.sync()?.settled();
    expect(c.firstEnvelope()).toBeNull();
    expect(relay.slots.size).toBeGreaterThan(0);
    expect(c.getSyncStatus().outbox).toBe(0);
  });

  it("a refused first envelope keeps holding the push, across launches, until the wipe", async () => {
    const raw = new DatabaseSync(":memory:");
    const relay = new FakeRelay();
    const s = secure();
    const first = controller(raw, s, relay);
    await first.open();
    await first.setFirstEnvelope(TEST_POCKET_ID, "pending");
    const store = await first.startWithKey(entry);
    await store.run(account);
    await first.setFirstEnvelope(TEST_POCKET_ID, "refused");
    await first.sync()?.settled();
    first.sync()?.stop();
    store.close();

    const again = controller(raw, s, relay);
    expect((await again.open()).phase).toBe("ready");
    expect(again.firstEnvelope()).toBe("refused");
    await again.sync()?.syncNow();
    expect(relay.slots.size).toBe(0);
    // Another Pocket's store isn't held by this one's refusal.
    await again.setFirstEnvelope(OTHER_POCKET_ID, "refused");
    expect(again.firstEnvelope()).toBe("refused");

    await again.wipe();
    expect(again.firstEnvelope()).toBeNull();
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

  it("the state's change count moves with the state and the phase, not with the sync status", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    await createKeyStore(s).save(entry);
    const c = controller(raw, s);
    const opening = c.getStateVersion();
    const store = await c.open().then((p) => {
      if (p.phase !== "ready") throw new Error(p.phase);
      return p.store;
    });
    expect(c.getStateVersion()).toBeGreaterThan(opening);
    await c.sync()?.settled();

    // Offline, then online: the status moves, the state doesn't.
    const settled = c.getStateVersion();
    const before = c.getVersion();
    c.setOnline(false);
    c.setOnline(true);
    await c.sync()?.settled();
    expect(c.getVersion()).toBeGreaterThan(before);
    expect(c.getStateVersion()).toBe(settled);

    // A write moves it.
    await store.run(account);
    expect(c.getStateVersion()).toBeGreaterThan(settled);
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

  it("key missing: says whether the copy moved aside is the only one (sign-out, design §8.5)", async () => {
    for (const [mode, stopped, expected] of [
      ["cloud", false, { syncMode: "cloud", dataHome: false }],
      ["local", false, { syncMode: "local", dataHome: true }],
      [
        "local",
        true,
        { syncMode: "local", dataHome: false, keptOn: "Pixel 8" },
      ],
    ] as const) {
      const raw = new DatabaseSync(":memory:");
      const s = secure();
      const c = controller(raw, s);
      const store = await c.startWithKey(entry);
      await store.run(account);
      await c.setSyncMode(mode);
      if (stopped) {
        await c.setPocketPref(SYNC_STOPPED_PREF, "1");
        await c.setPocketPref(HOME_LABEL_PREF, "Pixel 8");
      }
      expect(await c.lockedMode()).toBeNull();
      c.sync()?.stop();
      store.close();
      s.items.clear();
      expect(await controller(raw, s).lockedMode()).toEqual(expected);
      // The next launch finds it aside already.
      expect(await controller(raw, s).lockedMode()).toEqual(expected);
    }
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

  it("a stopped copy moved aside isn't resumed: the phone pairs anew, and isn't stopped", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    const c = controller(raw, s);
    const store = await c.startWithKey(entry);
    await store.run(account);
    await c.sync()?.settled();
    // Sync went off elsewhere: this copy is stopped, the home named.
    await c.setPocketPref("syncStopped", "1");
    await c.setPocketPref("homeLabel", "Pixel 8");
    c.sync()?.stop();
    store.close();
    s.items.clear(); // the key lost: the store moves aside at the next open

    const after = controller(raw, s);
    expect(await after.open()).toEqual({ phase: "keyMissing" });
    // Sync back on, the phone pairs: a new copy from the relay, not the old one.
    const paired = await after.startWithKey(entry);
    expect(paired.state.all("account")).toEqual([]);
    expect(await after.pocketPref("syncStopped")).toBeNull();
    expect(await after.pocketPref("homeLabel")).toBeNull();
  });

  it("setAside: a stopped copy never moves under the new key; it waits aside, counted, and the new store pulls in cloud", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    const relay = new FakeRelay();
    const c = controller(raw, s, relay);
    const store = await c.startWithKey(entry);
    await c.sync()?.settled();
    // Sync went off elsewhere while this phone was away: its change stayed.
    await c.setPocketPref("syncStopped", "1");
    await c.setSyncMode("local");
    await store.run(account);
    await c.sync()?.settled();
    const unsent = await c.unsentCount();
    expect(unsent).toBeGreaterThan(0);

    // Another device rotated the key; the phone paired and got it.
    const next = await c.setAside({ ...entry, epoch: 2 });
    await c.sync()?.settled();
    expect(next.state.all("account")).toEqual([]);
    expect(relay.pushes.flat()).toEqual([]);
    expect(await c.syncMode()).toBe("cloud");
    expect(c.getSyncStatus().state).not.toBe("local");
    expect(await c.pocketPref("syncStopped")).toBeNull();
    // Its unsent changes wait aside: the sign-out still counts them, and so
    // does Réglages. They hold no other key's copy back.
    expect(await c.unsentCount()).toBe(unsent);
    expect(await c.leftAside()).toBe(unsent);
    expect(await c.keptUnread()).toBe(0);
    c.sync()?.stop();
    next.close();

    // The next launch opens the new copy under the new key, never the old one.
    const again = controller(raw, s, relay);
    const opened = await again.open();
    if (opened.phase !== "ready") throw new Error(opened.phase);
    expect(opened.store.meta.pocketId).toBe(TEST_POCKET_ID);
    expect(opened.store.state.all("account")).toEqual([]);
    await again.sync()?.settled();
    expect(relay.pushes.flat()).toEqual([]);
  });

  it("a store opened again under a key saved again keeps its marks", async () => {
    const raw = new DatabaseSync(":memory:");
    const c = controller(raw, secure());
    const store = await c.startWithKey(entry);
    await store.run(account);
    await c.setPocketPref("syncStopped", "1");
    await c.startWithKey(entry);
    expect(await c.pocketPref("syncStopped")).toBe("1");
  });

  it("a new store for the Pocket starts without an old store's marks", async () => {
    const raw = new DatabaseSync(":memory:");
    const c = controller(raw, secure());
    const store = await c.startWithKey(entry);
    await store.run(account);
    await c.sync()?.settled();
    // An old mark of the other Pocket, from a copy long gone; its key comes
    // and moves this store aside: its new store starts clean.
    const a = createSqliteAdapter(testDb(raw));
    await a.writePref(`syncStopped:${OTHER_POCKET_ID}`, "1");
    await c.startWithKey({ ...entry, pocketId: OTHER_POCKET_ID });
    expect(await c.pocketPref("syncStopped")).toBeNull();
  });

  it("unsentRecords: only the records whose newest version waits in the outbox", async () => {
    const raw = new DatabaseSync(":memory:");
    const c = controller(raw, secure());
    const store = await c.startWithKey(entry);
    await store.run(account);
    await c.sync()?.settled();
    expect(await c.unsentRecords()).toEqual([]);
    // Sync off here: the next change stays unsent.
    await c.setSyncMode("local");
    await store.run({
      ...account,
      body: {
        ...account.body,
        name: "Livret A",
        kind: "savings",
        sortOrder: 1,
      },
    });
    await c.sync()?.settled();
    const unsent = await c.unsentRecords();
    expect(
      unsent
        .filter((r) => r.kind === "account")
        .map((r) => (r.data as { name: string }).name),
    ).toEqual(["Livret A"]);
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

  it("the sync mode belongs to its Pocket: another Pocket's store starts in cloud", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    const c = controller(raw, s);
    await c.startWithKey(entry);
    await c.setSyncMode("local");
    expect(await c.syncMode()).toBe("local");
    await c.sync()?.settled();

    // Another Pocket's key: this store goes aside, and its mode with it.
    await c.startWithKey({ ...entry, pocketId: OTHER_POCKET_ID });
    await c.sync()?.settled();
    expect(await c.syncMode()).toBe("cloud");
    expect(c.getSyncStatus().state).not.toBe("local");
  });

  it("counts the unsent changes, the asides' included", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    const c = controller(raw, s);
    const store = await c.startWithKey(entry);
    c.setOnline(false);
    await store.run(account);
    const unsent = await c.unsentCount();
    expect(unsent).toBeGreaterThan(0);
    await c.startWithKey({ ...entry, pocketId: OTHER_POCKET_ID });
    // The first Pocket's unsent changes wait in its aside.
    expect(await c.unsentCount()).toBe(unsent);
    // This key opens nothing of them; their own would.
    expect(await c.keptUnread()).toBe(unsent);
    expect(await c.keptUnread(entry)).toBe(0);
    expect(await c.leftAside()).toBe(unsent);
  });

  it("wipe: the sync stops, the store, its asides, the key and the mode go; noKey", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    const relay = new FakeRelay();
    const c = controller(raw, s, relay);
    const store = await c.startWithKey(entry);
    c.setOnline(false);
    await store.run(account);
    await c.setSyncMode("local");
    await c.onBackground();
    await c.startWithKey({ ...entry, pocketId: OTHER_POCKET_ID });
    await c.wipe();

    expect(c.getPhase()).toEqual({ phase: "noKey" });
    expect(c.sync()).toBeNull();
    expect(s.items.size).toBe(0);
    const tables = (
      raw
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all() as { name: string }[]
    ).map((t) => t.name);
    expect(tables.filter((t) => t.startsWith("aside_"))).toEqual([]);
    for (const table of [
      "journal",
      "outbox",
      "quarantine",
      "snapshot",
      "state",
      "asides",
      "prefs",
    ]) {
      const { n } = raw.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as {
        n: number;
      };
      expect([table, n]).toEqual([table, 0]);
    }
    // Nothing reaches the relay afterwards, and the next launch is a first run.
    c.setOnline(true);
    expect(relay.slots.size).toBe(0);
    const again = controller(raw, s, relay);
    expect(await again.open()).toEqual({ phase: "noKey" });
  });

  it("wipe, the copies set aside kept: the store and its key go, their unsent changes stay counted", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    const c = controller(raw, s, new FakeRelay());
    const store = await c.startWithKey(entry);
    c.setOnline(false);
    await store.run(account);
    await c.startWithKey({ ...entry, pocketId: OTHER_POCKET_ID });
    const unsent = await c.unsentCount();
    expect(unsent).toBeGreaterThan(0);
    await c.wipe({ keepAsides: true });
    expect(c.getPhase()).toEqual({ phase: "noKey" });
    expect(s.items.size).toBe(0);
    expect(await c.unsentCount()).toBe(unsent);
  });

  it("wipe before the store opened still removes the key and the data", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    const first = controller(raw, s);
    const store = await first.startWithKey(entry);
    first.setOnline(false);
    await store.run(account);
    await first.sync()?.settled();
    first.sync()?.stop();
    await store.settled();
    store.close();

    const c = controller(raw, s);
    await c.wipe();
    expect(c.getPhase()).toEqual({ phase: "noKey" });
    expect(s.items.size).toBe(0);
    const { n } = raw.prepare("SELECT COUNT(*) AS n FROM journal").get() as {
      n: number;
    };
    expect(n).toBe(0);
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

  // A data key is never lost between launches: an open asked while a key
  // is saved or the budget removed waits for that work, so it never moves
  // the new store aside as `key_missing`, nor opens a store under a key
  // that is about to go (its rows would stay with no key: the next launch
  // would find the store and not its key).
  it("an open asked while a key is being saved waits: the new store is never moved aside", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    let release = () => {};
    let held = false;
    const c = controller(raw, s, new FakeRelay(), [], (a) => ({
      ...a,
      hasData: async () => {
        if (held) await new Promise<void>((r) => (release = r));
        return a.hasData();
      },
    }));
    expect(await c.open()).toEqual({ phase: "noKey" });
    held = true;
    const opened = c.open();
    const started = c.startWithKey(entry);
    await new Promise((r) => setTimeout(r, 20));
    held = false;
    release();
    const [, store] = await Promise.all([opened, started]);
    await store.run(account);
    expect(c.getPhase()).toEqual({ phase: "ready", store });
    expect(
      raw.prepare("SELECT COUNT(*) AS n FROM asides").get() as { n: number },
    ).toEqual({ n: 0 });
    // The next launch opens the same store with its key.
    c.sync()?.stop();
    await store.settled();
    store.close();
    expect((await controller(raw, s).open()).phase).toBe("ready");
  });

  it("an open asked during a wipe waits for it: no store left open under the removed key", async () => {
    const raw = new DatabaseSync(":memory:");
    const s = secure();
    let entered = () => {};
    const wiping = new Promise<void>((r) => (entered = r));
    let release = () => {};
    const c = controller(raw, s, new FakeRelay(), [], (a) => ({
      ...a,
      removeEverything: async () => {
        entered();
        await new Promise<void>((r) => (release = r));
        return a.removeEverything();
      },
    }));
    const store = await c.startWithKey(entry);
    c.setOnline(false);
    await store.run(account);
    const wiped = c.wipe();
    await wiping;
    const opened = c.open();
    release();
    await Promise.all([wiped, opened]);
    expect(c.getPhase()).toEqual({ phase: "noKey" });
    expect(s.items.size).toBe(0);
    const { n } = raw.prepare("SELECT COUNT(*) AS n FROM journal").get() as {
      n: number;
    };
    expect(n).toBe(0);
  });
  describe("a key's store that fails to open after the old one closed (R6)", () => {
    /** An adapter whose `readMeta` (the new key's open) or `removeStore` throws while `fail` says so. */
    const phases = (c: LocalController) => {
      const seen: string[] = [];
      c.subscribe(() => seen.push(c.getPhase().phase));
      return seen;
    };

    it("startWithKey: failed, the listeners told; open() brings the store back", async () => {
      const raw = new DatabaseSync(":memory:");
      const { fail, wrap } = failing();
      const c = controller(raw, secure(), new FakeRelay(), [], wrap);
      await c.startWithKey(entry);
      const seen = phases(c);
      fail.readMeta = true;
      await expect(c.startWithKey(entry)).rejects.toThrow("disk");
      expect(c.getPhase()).toEqual({ phase: "failed" });
      expect(seen.at(-1)).toBe("failed");
      fail.readMeta = false;
      expect((await c.open()).phase).toBe("ready");
    });

    it("setAside: failed (not a silent opening), the listeners told; open() opens the new key's store", async () => {
      const raw = new DatabaseSync(":memory:");
      const { fail, wrap } = failing();
      const c = controller(raw, secure(), new FakeRelay(), [], wrap);
      const store = await c.startWithKey(entry);
      c.setOnline(false);
      await store.run(account);
      const seen = phases(c);
      fail.readMeta = true;
      await expect(
        c.setAside({ ...entry, pocketId: OTHER_POCKET_ID }),
      ).rejects.toThrow("disk");
      expect(c.getPhase()).toEqual({ phase: "failed" });
      expect(seen.at(-1)).toBe("failed");
      fail.readMeta = false;
      const opened = await c.open();
      expect(opened.phase).toBe("ready");
      expect(opened.phase === "ready" ? opened.store.meta.pocketId : null).toBe(
        OTHER_POCKET_ID,
      );
    });

    it("switchKey: the store can't be removed, so it opens again as it was (as wipe does), and the error is told", async () => {
      const raw = new DatabaseSync(":memory:");
      const s = secure();
      const { fail, wrap } = failing();
      const c = controller(raw, s, new FakeRelay(), [], wrap);
      const store = await c.startWithKey(entry);
      c.setOnline(false);
      await store.run(account);
      fail.removeStore = true;
      const seen = phases(c);
      const to = { ...entry, epoch: 2 };
      await expect(c.switchKey(to, await seedOf(store, to))).rejects.toThrow(
        "disk",
      );
      fail.removeStore = false;
      // Opened again by the controller itself, no screen asking.
      await vi.waitFor(() => expect(c.getPhase().phase).toBe("ready"));
      const back = c.getPhase();
      expect(
        back.phase === "ready" ? back.store.state.all("account") : [],
      ).toHaveLength(1);
      expect(seen).toContain("opening");
      expect(s.items.size).toBeGreaterThan(0);
    });
  });
  describe("a key move's asides (resealAsides, reviewer nits)", () => {
    const hex = (rows: readonly { blob: Uint8Array; epoch: number }[]) =>
      rows.map((r) => `${r.epoch}:${Buffer.from(r.blob).toString("hex")}`);

    it("a stopped copy's row the old key can't open is kept as it was: counted, logged, never dropped", async () => {
      const raw = new DatabaseSync(":memory:");
      const log: string[] = [];
      let adapter: SqliteAdapter | null = null;
      const c = controller(raw, secure(), new FakeRelay(), log, (a) => {
        adapter = a;
        return a;
      });
      const store = await c.startWithKey(entry);
      await c.setSyncMode("local");
      await store.run(account);
      await c.sync()?.settled();
      await c.setAside({ ...entry, dataKey: new Uint8Array(32).fill(9) });
      const a = adapter as unknown as SqliteAdapter;
      const [aside] = await a.asides();
      if (!aside) throw new Error("no aside");
      // A row of an older key, which the saved one opens no more.
      const [row] = await a.readAsideOutbox(aside.name);
      if (!row) throw new Error("no row");
      const foreign = { ...row, epoch: 7 };
      await a.replaceAsideOutbox(aside.name, [foreign]);

      const to = { ...entry, epoch: 2, dataKey: new Uint8Array(32).fill(7) };
      await c.switchKey(to, await seedOf(openStore(c), to));
      expect(hex(await a.readAsideOutbox(aside.name))).toEqual(hex([foreign]));
      expect(await c.unsentCount()).toBe(1);
      expect(log).toContain(
        `POCKET_STORE aside ${aside.name} 1 not sealed again`,
      );
    });

    it("a key_missing copy isn't sealed again: its rows stay under its own key, for its restore", async () => {
      const raw = new DatabaseSync(":memory:");
      const s = secure();
      const first = controller(raw, s);
      const store = await first.startWithKey(entry);
      first.setOnline(false);
      // Not restored by the next key of its Pocket (a stopped copy's rule).
      await first.setPocketPref("syncStopped", "1");
      await store.run(account);
      await store.settled();
      first.sync()?.stop();
      store.close();
      s.items.clear();

      let adapter: SqliteAdapter | null = null;
      const resealed: string[] = [];
      const c = controller(raw, s, new FakeRelay(), [], (a) => {
        adapter = a;
        return {
          ...a,
          replaceAsideOutbox: async (name, rows) => {
            resealed.push(name);
            return a.replaceAsideOutbox(name, rows);
          },
        };
      });
      expect((await c.open()).phase).toBe("keyMissing");
      await c.startWithKey(entry);
      const a = adapter as unknown as SqliteAdapter;
      const missing = (await a.asides()).find(
        (x) => x.reason === "key_missing" && x.restoredAt === null,
      );
      if (!missing) throw new Error("no key_missing aside");
      expect(await a.readAsideOutbox(missing.name)).not.toEqual([]);

      const to = { ...entry, epoch: 2, dataKey: new Uint8Array(32).fill(7) };
      await c.switchKey(to, await seedOf(openStore(c), to));
      // Its outbox only, under another key, would leave its journal under
      // the old one: a restore would open half of it.
      expect(resealed).not.toContain(missing.name);
    });
  });
});

describe("controller recovery", () => {
  it("does not reuse a resolved open across a wipe", async () => {
    const c = controller(new DatabaseSync(":memory:"), secure());
    const start = c.startWithKey(entry);
    const queued = c.open();
    await start;
    expect((await queued).phase).toBe("ready");
    await c.wipe();
    expect((await c.open()).phase).toBe("noKey");
  });

  it("reports key removal failure after deleting local rows", async () => {
    const s = secure();
    const c = controller(new DatabaseSync(":memory:"), s);
    await c.startWithKey(entry);
    s.deleteItemAsync = async () => {
      throw new Error("vault");
    };
    await expect(c.wipe()).rejects.toThrow();
    expect(c.getPhase().phase).toBe("failed");
  });

  it("does not start cloud sync if local preferences cannot be read", async () => {
    const s = secure();
    await createKeyStore(s).save(entry);
    const relay = new FakeRelay();
    const pull = vi.spyOn(relay, "pull");
    const c = controller(new DatabaseSync(":memory:"), s, relay, [], (a) => ({
      ...a,
      readPref: async () => {
        throw new Error("disk");
      },
    }));
    expect((await c.open()).phase).toBe("failed");
    expect(pull).not.toHaveBeenCalled();
  });
});

it("retains a command already queued when the key switch snapshot was taken", async () => {
  const c = controller(new DatabaseSync(":memory:"), secure());
  const store = await c.startWithKey(entry);
  await c.setSyncMode("local");
  const to = { ...entry, epoch: 2 };
  const seed = await seedOf(store, to);
  const pending = store.run(account);
  await expect(c.switchKey(to, seed)).rejects.toThrow("changed");
  await pending;
  expect(store.state.all("account")).toHaveLength(1);
  expect(c.getPhase().phase).toBe("ready");
});

describe("key changes around a sign-out", () => {
  const next = { ...entry, epoch: 2, dataKey: new Uint8Array(32).fill(7) };

  it("one asked before the sign-out changes nothing after it", async () => {
    const s = secure();
    const c = controller(new DatabaseSync(":memory:"), s);
    const store = await c.startWithKey(entry);
    const at = c.generation();
    const seed = await seedOf(store, next);
    await c.wipe();
    await expect(c.startWithKey(entry, undefined, at)).rejects.toBeInstanceOf(
      KeyJobStoppedError,
    );
    await expect(c.switchKey(next, seed, at)).rejects.toBeInstanceOf(
      KeyJobStoppedError,
    );
    await expect(c.setAside(next, at)).rejects.toBeInstanceOf(
      KeyJobStoppedError,
    );
    await expect(
      c.setFirstEnvelope(entry.pocketId, "pending", at),
    ).rejects.toBeInstanceOf(KeyJobStoppedError);
    expect(c.getPhase()).toEqual({ phase: "noKey" });
    expect(s.items.size).toBe(0);
  });

  it("none starts while the sign-out runs, and the queue already asked for doesn't land", async () => {
    const c = controller(new DatabaseSync(":memory:"), secure());
    const queued = c.startWithKey(entry);
    const reopen = c.closeKeys();
    await expect(queued).rejects.toBeInstanceOf(KeyJobStoppedError);
    await expect(c.startWithKey(entry)).rejects.toBeInstanceOf(
      KeyJobStoppedError,
    );
    reopen();
    reopen();
    await c.startWithKey(entry);
    expect(c.getPhase().phase).toBe("ready");
  });

  it("what waits for key work to be possible again goes on once the removal ends", async () => {
    const c = controller(new DatabaseSync(":memory:"), secure());
    const reopen = c.closeKeys();
    const again = c.closeKeys();
    let open = false;
    const waited = c.whenKeysOpen().then(() => {
      open = true;
    });
    reopen();
    await Promise.resolve();
    expect(open).toBe(false);
    again();
    await waited;
    expect(c.keysOpen()).toBe(true);
    await c.whenKeysOpen();
  });

  it("a sign-out that fails leaves the budget open and key changes possible again", async () => {
    const { fail, wrap } = failing();
    const c = controller(
      new DatabaseSync(":memory:"),
      secure(),
      new FakeRelay(),
      [],
      wrap,
    );
    await c.startWithKey(entry);
    const reopen = c.closeKeys();
    fail.removeEverything = true;
    await expect(c.wipe()).rejects.toThrow("disk");
    fail.removeEverything = false;
    reopen();
    expect((await c.open()).phase).toBe("ready");
    await c.switchKey(next, await seedOf(openStore(c), next));
    expect(openStore(c).meta.epoch).toBe(2);
  });
});

it("a key that opens nothing of the store on this phone never replaces the one that does", async () => {
  const s = secure();
  const c = controller(new DatabaseSync(":memory:"), s);
  const store = await c.startWithKey(entry);
  await store.run(account);
  const kept = new Map(s.items);
  await expect(
    c.startWithKey({ ...entry, dataKey: new Uint8Array(32).fill(8) }),
  ).rejects.toThrow("another key");
  expect(s.items).toEqual(kept);
  expect(openStore(c).state.all("account")).toHaveLength(1);
});

it("the data home takes the Pocket's higher epoch with its own key, its records, unsent changes and mode", async () => {
  const raw = new DatabaseSync(":memory:");
  const s = secure();
  const relay = new FakeRelay();
  const c = controller(raw, s, relay);
  const store = await c.startWithKey(entry, "local");
  await store.run(account);
  await c.setPocketPref("homeLabel", "Pixel 8");
  const unsent = await c.unsentCount();
  expect(unsent).toBeGreaterThan(0);
  await c.adoptEpoch(4);
  expect(openStore(c).meta.epoch).toBe(4);
  expect(openStore(c).state.all("account")).toHaveLength(1);
  expect(await c.unsentCount()).toBe(unsent);
  expect(await c.syncMode()).toBe("local");
  expect(await c.pocketPref("homeLabel")).toBe("Pixel 8");
  await c.sync()?.settled();
  expect(relay.pushes).toEqual([]);
  await expect(c.adoptEpoch(3)).rejects.toThrow("lower");
  c.sync()?.stop();
  openStore(c).close();
  const again = controller(raw, s, relay);
  await again.open();
  expect(openStore(again).meta.epoch).toBe(4);
  expect(openStore(again).state.all("account")).toHaveLength(1);
});
