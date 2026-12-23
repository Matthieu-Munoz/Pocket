import { DatabaseSync } from "node:sqlite";
import { LocalStore, type SealedRow, type StoreMeta } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { createSqliteAdapter, STORE_SCHEMA_VERSION } from "./sqlite-adapter";
import {
  provider,
  row,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
  testDb,
  testKeys,
} from "./test-support";

const meta: StoreMeta = {
  pocketId: TEST_POCKET_ID,
  deviceId: TEST_DEVICE_ID,
  epoch: 1,
  lastHlc: `0000000000000-0000-${TEST_DEVICE_ID}`,
  clockOffsetMs: 0,
  lastPulledAt: null,
  tombstonesWipedOn: null,
};

const MOVED_AT = "2026-12-14T09:00:00.000Z";

const same = (a: SealedRow[], b: SealedRow[]) =>
  expect(a.map(plain)).toEqual(b.map(plain));
const plain = (r: SealedRow) => ({
  slot: [...r.slot],
  epoch: r.epoch,
  hlc: r.hlc,
  blob: [...r.blob],
});

describe("the expo-sqlite adapter", () => {
  it("opens an empty store", async () => {
    const adapter = createSqliteAdapter(testDb());
    const stored = await adapter.open();
    expect(stored).toEqual({
      snapshot: null,
      rows: [],
      journalSeq: 0,
      outbox: [],
      quarantine: [],
      cursor: 0,
      meta: null,
    });
    expect(await adapter.hasData()).toBe(false);
  });

  it("refuses a newer database without rewriting its version, schema or unsent rows", async () => {
    const raw = new DatabaseSync(":memory:");
    const future = STORE_SCHEMA_VERSION + 1;
    raw.exec(`CREATE TABLE future_rows (payload TEXT);
      INSERT INTO future_rows VALUES ('unsent');
      PRAGMA user_version = ${future};`);
    const adapter = createSqliteAdapter(testDb(raw));
    const tables = () =>
      raw.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    const before = tables();
    await expect(adapter.open()).rejects.toThrow();
    await expect(adapter.hasData()).rejects.toThrow();
    expect(raw.prepare("PRAGMA user_version").get()).toMatchObject({
      user_version: future,
    });
    expect(tables()).toEqual(before);
    expect(raw.prepare("SELECT payload FROM future_rows").get()).toMatchObject({
      payload: "unsent",
    });
  });

  it("sets the schema version", async () => {
    const db = testDb();
    await createSqliteAdapter(db).open();
    const [v] = await db.getAllAsync<{ user_version: number }>(
      "PRAGMA user_version",
    );
    expect(v?.user_version).toBe(STORE_SCHEMA_VERSION);
  });

  it("round trips sealed rows, the cursor and the meta", async () => {
    const db = testDb();
    const adapter = createSqliteAdapter(db);
    const [a, b, c] = [row(1), row(2), row(3)];
    await adapter.commit({
      put: [a, b, c],
      outboxPut: [a, b],
      quarantinePut: [{ ...c, reason: "version" }],
      cursor: 42,
      meta,
    });
    // A second adapter over the same file reads what the first wrote.
    const stored = await createSqliteAdapter(db).open();
    same(stored.rows, [a, b, c]);
    same(stored.outbox, [a, b]);
    same(stored.quarantine, [c]);
    expect(stored.quarantine[0]?.reason).toBe("version");
    expect(stored.cursor).toBe(42);
    expect(stored.journalSeq).toBe(3);
    expect(stored.meta).toEqual(meta);
    expect(await adapter.hasData()).toBe(true);
  });

  it("keeps one journal row per slot and gives a put the next seq", async () => {
    const adapter = createSqliteAdapter(testDb());
    const [a, b] = [row(1), row(2)];
    await adapter.commit({ put: [a, b] });
    const a2 = { ...row(1, 1_765_000_009_000), blob: new Uint8Array([9, 9]) };
    await adapter.commit({ put: [a2] });
    const stored = await adapter.open();
    expect(stored.journalSeq).toBe(3);
    same(stored.rows, [b, a2]);
    same(await adapter.readJournal(2), [a2]);
    same(await adapter.readJournal(0), [b, a2]);
  });

  it("coalesces the outbox per slot, keeping the first one's place", async () => {
    const adapter = createSqliteAdapter(testDb());
    const [a, b, c] = [row(1), row(2), row(3)];
    await adapter.commit({ outboxPut: [a, b] });
    const a2 = row(1, 1_765_000_009_000);
    await adapter.commit({ outboxPut: [c, a2] });
    same((await adapter.open()).outbox, [a2, b, c]);
    expect(await adapter.outboxCount()).toBe(3);
    await adapter.commit({ outboxDelete: [b.slot], quarantineDelete: [] });
    same((await adapter.open()).outbox, [a2, c]);
  });

  it("merges a partial meta into the stored one", async () => {
    const adapter = createSqliteAdapter(testDb());
    await adapter.commit({ meta });
    await adapter.commit({ meta: { clockOffsetMs: 1234 } });
    expect((await adapter.open()).meta).toEqual({
      ...meta,
      clockOffsetMs: 1234,
    });
  });

  it("keeps the snapshot in its own table, one row, and serves the journal after it", async () => {
    const db = testDb();
    const adapter = createSqliteAdapter(db);
    const [a, b, c] = [row(1), row(2), row(3)];
    await adapter.commit({ put: [a, b] });
    await adapter.writeSnapshot({
      journalSeq: 2,
      epoch: 1,
      recordVersions: "v1",
      blob: new Uint8Array([1, 2, 3]),
    });
    await adapter.writeSnapshot({
      journalSeq: 2,
      epoch: 1,
      recordVersions: "v2",
      blob: new Uint8Array([4, 5]),
    });
    await adapter.commit({ put: [c] });
    const stored = await adapter.open();
    expect(stored.snapshot).toEqual({
      journalSeq: 2,
      epoch: 1,
      recordVersions: "v2",
      blob: new Uint8Array([4, 5]),
    });
    same(stored.rows, [c]);
    const [n] = await db.getAllAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM snapshot",
    );
    expect(n?.n).toBe(1);
  });

  it("reads at launch with the database's synchronous reads when it has them: the same answers", async () => {
    const raw = new DatabaseSync(":memory:");
    const writer = createSqliteAdapter(testDb(raw));
    const [a, b, c] = [row(1), row(2), row(3)];
    await writer.commit({ put: [a, b], outboxPut: [b], meta, cursor: 4 });
    await writer.writeSnapshot({
      journalSeq: 1,
      epoch: 1,
      recordVersions: "v1",
      blob: new Uint8Array([7, 8, 9]),
    });
    await writer.commit({
      put: [c],
      quarantinePut: [{ ...c, reason: "schema" }],
    });
    const viaAsync = await createSqliteAdapter(testDb(raw)).open();

    const calls: string[] = [];
    const db = testDb(raw);
    const getAllAsync = db.getAllAsync.bind(db);
    db.getAllAsync = (sql, ...params) => {
      calls.push(`async ${sql}`);
      return getAllAsync(sql, ...params);
    };
    db.getAllSync = <T>(sql: string, ...params: unknown[]) => {
      calls.push("sync");
      return raw.prepare(sql).all(...(params as never[])) as T[];
    };
    const adapter = createSqliteAdapter(db);
    expect(await adapter.readMeta()).toEqual(meta);
    const viaSync = await adapter.open();
    expect(calls.filter((c) => c.startsWith("async"))).toEqual([]);
    expect(calls.length).toBeGreaterThan(0);
    expect(viaSync).toEqual(viaAsync);
    same(viaSync.rows, [b, c]);

    // A failing read is the open's failure, as an async one.
    db.getAllSync = () => {
      throw new Error("sqlite: busy");
    };
    await expect(adapter.open()).rejects.toThrow("sqlite: busy");
  });

  it("commits atomically: a throw mid-commit leaves the previous state", async () => {
    const db = testDb();
    const adapter = createSqliteAdapter(db);
    const [a, b, c] = [row(1), row(2), row(3)];
    await adapter.commit({ put: [a], outboxPut: [a], cursor: 5, meta });
    const before = await adapter.open();

    // The journal's insert lands, then the outbox's throws.
    db.failRun(1);
    await expect(
      adapter.commit({
        put: [b, c],
        outboxPut: [b, c],
        outboxDelete: [a.slot],
        quarantinePut: [{ ...c, reason: "decrypt" }],
        cursor: 9,
        meta: { clockOffsetMs: 77 },
      }),
    ).rejects.toThrow("disk");

    expect(await adapter.open()).toEqual(before);
    // The adapter still works after a failed commit.
    await adapter.commit({ put: [b] });
    expect((await adapter.open()).journalSeq).toBe(2);
  });

  it("runs writes one at a time, in order", async () => {
    const adapter = createSqliteAdapter(testDb());
    const writes = [1, 2, 3, 4].map((n) =>
      adapter.commit({ put: [row(n)], cursor: n }),
    );
    await Promise.all(writes);
    const stored = await adapter.open();
    expect(stored.cursor).toBe(4);
    expect(stored.rows.map((r) => r.slot[15])).toEqual([1, 2, 3, 4]);
  });

  it("keeps plain prefs apart from the store", async () => {
    const adapter = createSqliteAdapter(testDb());
    expect(await adapter.readPref("syncMode")).toBeNull();
    await adapter.writePref("syncMode", "local");
    await adapter.writePref("syncMode", "cloud");
    expect(await adapter.readPref("syncMode")).toBe("cloud");
    expect(await adapter.hasData()).toBe(false);
  });

  it("wipe deletes everything", async () => {
    const adapter = createSqliteAdapter(testDb());
    await adapter.commit({ put: [row(1)], outboxPut: [row(1)], meta });
    await adapter.writeSnapshot({
      journalSeq: 1,
      epoch: 1,
      recordVersions: "v",
      blob: new Uint8Array([1]),
    });
    await adapter.wipe();
    expect(await adapter.open()).toEqual({
      snapshot: null,
      rows: [],
      journalSeq: 0,
      outbox: [],
      quarantine: [],
      cursor: 0,
      meta: null,
    });
  });

  it("moves a store aside, never deleting it, and starts empty", async () => {
    const db = testDb();
    const adapter = createSqliteAdapter(db);
    await adapter.commit({ put: [row(1), row(2)], outboxPut: [row(2)], meta });
    const aside = await adapter.moveAside("key_missing");
    expect(aside).toBe("aside_1");
    expect(await adapter.hasData()).toBe(false);
    expect((await adapter.open()).rows).toEqual([]);

    const kept = await db.getAllAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM aside_1_journal",
    );
    expect(kept[0]?.n).toBe(2);
    const outbox = await db.getAllAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM aside_1_outbox",
    );
    expect(outbox[0]?.n).toBe(1);
    const asides = await db.getAllAsync<{ name: string; reason: string }>(
      "SELECT name, reason FROM asides",
    );
    expect(asides).toEqual([{ name: "aside_1", reason: "key_missing" }]);

    // The fresh store works, and a second move gets its own name.
    await adapter.commit({ put: [row(3)], meta });
    expect(await adapter.moveAside("other_pocket")).toBe("aside_2");
  });

  it("lists the asides with their Pocket and unsent count, and reads an aside's outbox", async () => {
    const adapter = createSqliteAdapter(testDb(), () => new Date(MOVED_AT));
    expect(await adapter.asides()).toEqual([]);
    await adapter.commit({
      put: [row(1), row(2), row(3)],
      outboxPut: [row(2), row(3)],
      meta,
    });
    await adapter.moveAside("key_missing");

    expect(await adapter.asides()).toEqual([
      {
        name: "aside_1",
        reason: "key_missing",
        movedAt: MOVED_AT,
        settledAt: null,
        restoredAt: null,
        pocketId: TEST_POCKET_ID,
        outbox: 2,
      },
    ]);
    same(await adapter.readAsideOutbox("aside_1"), [row(2), row(3)]);
    await expect(adapter.readAsideOutbox("journal; --")).rejects.toThrow();
    await expect(adapter.readAsideOutbox("aside_9")).rejects.toThrow();
  });

  it("replaces an aside's unsent rows (sealed again under the phone's new key), in their order; never the live outbox", async () => {
    const adapter = createSqliteAdapter(testDb(), () => new Date(MOVED_AT));
    await adapter.commit({ put: [row(1)], outboxPut: [row(2), row(3)], meta });
    const name = await adapter.moveAside("stopped");
    await adapter.commit({ outboxPut: [row(4)] });
    const again = [
      { ...row(3), epoch: 2 },
      { ...row(2), epoch: 2 },
    ];
    await adapter.replaceAsideOutbox(name, again);
    same(await adapter.readAsideOutbox(name), again);
    expect((await adapter.asides())[0]?.outbox).toBe(2);
    same((await adapter.open()).outbox, [row(4)]);
    await expect(
      adapter.replaceAsideOutbox("outbox; --", []),
    ).rejects.toThrow();
  });

  it("restores an aside into an empty store, keeping its rows, outbox, cursor and meta", async () => {
    const adapter = createSqliteAdapter(testDb(), () => new Date(MOVED_AT));
    await adapter.commit({
      put: [row(1), row(2)],
      outboxPut: [row(2)],
      cursor: 7,
      meta,
    });
    await adapter.moveAside("key_missing");
    await adapter.restoreAside("aside_1");

    const stored = await adapter.open();
    same(stored.rows, [row(1), row(2)]);
    same(stored.outbox, [row(2)]);
    expect(stored.cursor).toBe(7);
    expect(stored.meta).toEqual(meta);
    const [listed] = await adapter.asides();
    expect(listed).toMatchObject({
      name: "aside_1",
      settledAt: MOVED_AT,
      restoredAt: MOVED_AT,
      pocketId: null,
      outbox: 0,
    });
    // The journal works again, its index too.
    await adapter.commit({ put: [row(3)] });
    expect((await adapter.readJournal(2)).length).toBe(1);
  });

  it("refuses to restore an aside over a store with data, or twice", async () => {
    const adapter = createSqliteAdapter(testDb());
    await adapter.commit({ put: [row(1)], meta });
    await adapter.moveAside("key_missing");
    await adapter.commit({ put: [row(2)], meta });
    await expect(adapter.restoreAside("aside_1")).rejects.toThrow();
    same((await adapter.open()).rows, [row(2)]);

    await adapter.moveAside("other_pocket");
    await adapter.restoreAside("aside_1");
    await adapter.moveAside("other_pocket");
    await expect(adapter.restoreAside("aside_1")).rejects.toThrow();
  });

  it("settles the asides that wait for a key", async () => {
    const adapter = createSqliteAdapter(testDb(), () => new Date(MOVED_AT));
    await adapter.commit({ put: [row(1)], meta });
    await adapter.moveAside("key_missing");
    await adapter.settleAsides();
    const [listed] = await adapter.asides();
    expect(listed?.settledAt).toBe(MOVED_AT);
    expect(listed?.restoredAt).toBeNull();
  });

  it("upgrades a version 1 store, keeping its asides", async () => {
    const raw = new DatabaseSync(":memory:");
    raw.exec(`CREATE TABLE asides (n INTEGER PRIMARY KEY NOT NULL, name TEXT NOT NULL,
      reason TEXT NOT NULL, moved_at TEXT NOT NULL);
      CREATE TABLE state (id INTEGER PRIMARY KEY NOT NULL, journal_seq INTEGER NOT NULL,
      cursor INTEGER NOT NULL, meta TEXT);
      INSERT INTO asides VALUES (1, 'aside_1', 'key_missing', '${MOVED_AT}');
      PRAGMA user_version = 1;`);
    const adapter = createSqliteAdapter(testDb(raw));
    const [listed] = await adapter.asides();
    expect(listed).toMatchObject({ name: "aside_1", settledAt: null });
    expect(
      (raw.prepare("PRAGMA user_version").get() as { user_version: number })
        .user_version,
    ).toBe(STORE_SCHEMA_VERSION);
  });

  it("opens a store whose upgrade to version 2 stopped half-way", async () => {
    // A kill after the first ALTER of an upgrade that wasn't one transaction.
    const raw = new DatabaseSync(":memory:");
    raw.exec(`CREATE TABLE asides (n INTEGER PRIMARY KEY NOT NULL, name TEXT NOT NULL,
      reason TEXT NOT NULL, moved_at TEXT NOT NULL, settled_at TEXT);
      INSERT INTO asides VALUES (1, 'aside_1', 'key_missing', '${MOVED_AT}', NULL);
      PRAGMA user_version = 1;`);
    const adapter = createSqliteAdapter(testDb(raw));
    const [listed] = await adapter.asides();
    expect(listed).toMatchObject({ name: "aside_1", restoredAt: null });
    expect(
      (raw.prepare("PRAGMA user_version").get() as { user_version: number })
        .user_version,
    ).toBe(STORE_SCHEMA_VERSION);
  });

  it("upgrades in one transaction: a failure leaves version 1 as it was", async () => {
    const raw = new DatabaseSync(":memory:");
    raw.exec(`CREATE TABLE asides (n INTEGER PRIMARY KEY NOT NULL, name TEXT NOT NULL,
      reason TEXT NOT NULL, moved_at TEXT NOT NULL);
      PRAGMA user_version = 1;`);
    const db = testDb(raw);
    const exec = db.execAsync;
    let calls = 0;
    db.execAsync = async (sql) => {
      // The upgrade's second statement fails (a kill, a full disk).
      if (++calls === 2) throw new Error("disk full");
      return exec(sql);
    };
    await expect(createSqliteAdapter(db).asides()).rejects.toThrow();
    const columns = (
      raw.prepare("PRAGMA table_info(asides)").all() as { name: string }[]
    ).map((c) => c.name);
    expect(columns).not.toContain("settled_at");
    expect(columns).not.toContain("restored_at");
    expect(
      (raw.prepare("PRAGMA user_version").get() as { user_version: number })
        .user_version,
    ).toBe(1);
  });

  it("removes the store and the prefs, keeping every aside and its unsent rows (a key move)", async () => {
    const db = testDb();
    const adapter = createSqliteAdapter(db);
    await adapter.commit({ put: [row(1)], outboxPut: [row(1)], meta });
    const name = await adapter.moveAside("stopped");
    await adapter.commit({ put: [row(2)], outboxPut: [row(2)], meta });
    await adapter.writePref("syncMode", "local");
    await adapter.removeStore();
    expect(await adapter.hasData()).toBe(false);
    expect(await adapter.outboxCount()).toBe(0);
    expect(await adapter.readPref("syncMode")).toBeNull();
    const [aside] = await adapter.asides();
    expect(aside?.name).toBe(name);
    expect(aside?.outbox).toBe(1);
    expect(await adapter.readAsideOutbox(name)).toHaveLength(1);
  });

  it("removes everything: the store, its asides and their tables, and the prefs", async () => {
    const db = testDb();
    const adapter = createSqliteAdapter(db);
    await adapter.commit({ put: [row(1)], outboxPut: [row(1)], meta });
    await adapter.moveAside("key_missing");
    await adapter.commit({ put: [row(2)], outboxPut: [row(2)], meta });
    await adapter.writeSnapshot({
      journalSeq: 1,
      epoch: 1,
      recordVersions: "v",
      blob: new Uint8Array([1]),
    });
    await adapter.writePref("syncMode", "local");
    await adapter.removeEverything();
    expect(await adapter.hasData()).toBe(false);
    expect(await adapter.asides()).toEqual([]);
    expect(await adapter.readPref("syncMode")).toBeNull();
    const tables = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name GLOB 'aside_[0-9]*'",
    );
    expect(tables).toEqual([]);
    for (const table of [
      "journal",
      "outbox",
      "quarantine",
      "snapshot",
      "state",
    ]) {
      const [count] = await db.getAllAsync<{ n: number }>(
        `SELECT COUNT(*) AS n FROM ${table}`,
      );
      expect([table, count?.n]).toEqual([table, 0]);
    }
    // Still a working store afterwards.
    await adapter.commit({ put: [row(3)], meta });
    expect((await adapter.open()).rows).toHaveLength(1);
  });

  it("carries the shared store: write, close, reopen from the snapshot and the journal", async () => {
    const raw = new DatabaseSync(":memory:");
    const keys = await testKeys();
    let ms = 1_765_000_000_000;
    let n = 0;
    const ctx = {
      pocketId: TEST_POCKET_ID,
      deviceId: TEST_DEVICE_ID,
      wallMs: () => ms++,
      today: () => "2026-12-13" as never,
      newId: () =>
        `01939a00-0000-7000-8000-${(++n).toString(16).padStart(12, "0")}` as never,
    };
    const first = await LocalStore.open(
      createSqliteAdapter(testDb(raw)),
      provider,
      keys,
      ctx,
    );
    const made = await first.run({
      type: "account.create",
      body: {
        name: "Compte courant",
        kind: "current",
        startingBalance: 12_345,
        startingDate: "2026-12-01",
        sortOrder: 0,
      },
    });
    expect("error" in made).toBe(false);
    await first.background();
    await first.run({
      type: "account.create",
      body: {
        name: "Livret A",
        kind: "savings",
        startingBalance: 600_000,
        startingDate: "2026-12-01",
        sortOrder: 1,
      },
    });
    first.close();

    const adapter = createSqliteAdapter(testDb(raw));
    const reopened = await LocalStore.open(adapter, provider, keys, ctx);
    expect(reopened.state.all("account").map((a) => a.name)).toEqual(
      first.state.all("account").map((a) => a.name),
    );
    expect(reopened.pending(10).map((r) => r.hlc)).toEqual(
      first.pending(10).map((r) => r.hlc),
    );
    reopened.close();
  });
});

it("does not mistake unreadable aside metadata for an empty outbox", async () => {
  const raw = new DatabaseSync(":memory:");
  const adapter = createSqliteAdapter(testDb(raw));
  await adapter.commit({ put: [row(1)], outboxPut: [row(1), row(2)], meta });
  await adapter.moveAside("key_missing");
  raw.exec("UPDATE aside_1_state SET meta='broken'");
  expect((await adapter.asides())[0]).toMatchObject({
    pocketId: null,
    outbox: 2,
  });
  raw.exec("DROP TABLE aside_1_outbox");
  expect((await adapter.asides())[0]?.outbox).toBeGreaterThan(0);
});
