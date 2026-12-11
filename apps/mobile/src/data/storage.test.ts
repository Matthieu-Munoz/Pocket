import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { describe, expect, it, vi } from "vitest";
import type { QueuedOp, QueueState } from "./queue";
import {
  createSqliteStorage,
  LOCAL_SCHEMA_VERSION,
  type SqlDb,
} from "./sqlite-storage";
import {
  createMemoryStorage,
  deferredStorage,
  emptyQueue,
  type Storage,
} from "./storage";
import { bootstrapFixture, date, tid, upsertBody } from "./test-fixtures";

/** node:sqlite behind the subset of expo-sqlite's API the storage uses. */
function nodeSqlDb(db = new DatabaseSync(":memory:")): SqlDb {
  const wrap: SqlDb = {
    async execAsync(sql) {
      db.exec(sql);
    },
    async runAsync(sql, ...params) {
      db.prepare(sql).run(...(params as SQLInputValue[]));
    },
    async getAllAsync<T>(sql: string, ...params: (string | number | null)[]) {
      return db.prepare(sql).all(...(params as SQLInputValue[])) as T[];
    },
    async withTransactionAsync(task) {
      db.exec("BEGIN");
      try {
        await task();
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return wrap;
}

function op(id: number, opId: number, attempted = false): QueuedOp {
  return {
    op: {
      opId: tid(`a${opId}`),
      kind: "tx.upsert",
      id: tid(id),
      body: upsertBody(),
    },
    queuedAt: "2026-12-10T09:00:00.000Z",
    attempted,
    earlierAttempt: false,
    failure: null,
  };
}

const queue: QueueState = {
  pending: [
    op(1, 1, true),
    {
      op: { opId: tid("a2"), kind: "tx.delete", id: tid(2) },
      queuedAt: "2026-12-10T09:01:00.000Z",
      attempted: true,
      earlierAttempt: true,
      failure: "Cet élément n’existe plus",
    },
    op(3, 3),
  ],
  sent: [op(4, 4, true)],
  parked: {
    id: tid(5),
    at: "2026-12-10T09:02:00.000Z",
    ops: [op(5, 5)],
  },
};

const implementations: [string, () => Promise<Storage>][] = [
  ["memory", async () => createMemoryStorage()],
  ["sqlite", async () => createSqliteStorage(nodeSqlDb())],
];

describe.each(implementations)("%s storage", (_name, make) => {
  it("starts with no cache and an empty queue", async () => {
    const storage = await make();
    expect(await storage.loadCache()).toBeNull();
    expect(await storage.loadQueue()).toEqual(emptyQueue());
  });

  it("keeps the last bootstrap", async () => {
    const storage = await make();
    const first = bootstrapFixture();
    await storage.saveCache(first);
    const second = { ...bootstrapFixture(), today: date("2026-12-11") };
    await storage.saveCache(second);
    expect(await storage.loadCache()).toEqual(second);
  });

  it("keeps the queue in order, with attempts, failures, sent and parked ops", async () => {
    const storage = await make();
    await storage.saveQueue(queue);
    expect(await storage.loadQueue()).toEqual(queue);
    const shorter: QueueState = {
      pending: [queue.pending[2] as QueuedOp],
      sent: [],
      parked: null,
    };
    await storage.saveQueue(shorter);
    expect(await storage.loadQueue()).toEqual(shorter);
  });

  it("hands back copies, not the objects it was given", async () => {
    const storage = await make();
    const cache = bootstrapFixture();
    await storage.saveCache(cache);
    cache.today = date("2000-01-01");
    expect((await storage.loadCache())?.today).toBe("2026-12-10");
  });
});

describe("sqlite storage", () => {
  it("keeps everything across reopening the same file", async () => {
    const file = new DatabaseSync(":memory:");
    const a = createSqliteStorage(nodeSqlDb(file));
    await a.saveCache(bootstrapFixture());
    await a.saveQueue(queue);
    const b = createSqliteStorage(nodeSqlDb(file));
    expect(await b.loadCache()).toEqual(bootstrapFixture());
    expect(await b.loadQueue()).toEqual(queue);
  });

  it("stores one row per queued op, in queue order", async () => {
    const file = new DatabaseSync(":memory:");
    const storage = createSqliteStorage(nodeSqlDb(file));
    await storage.saveQueue(queue);
    const rows = file
      .prepare("SELECT list, op_id FROM ops ORDER BY position")
      .all();
    expect(rows).toEqual([
      { list: "pending", op_id: tid("a1") },
      { list: "pending", op_id: tid("a2") },
      { list: "pending", op_id: tid("a3") },
      { list: "sent", op_id: tid("a4") },
    ]);
  });

  it("drops a cache written by another version of the app", async () => {
    const file = new DatabaseSync(":memory:");
    const storage = createSqliteStorage(nodeSqlDb(file));
    await storage.saveCache(bootstrapFixture());
    file
      .prepare("UPDATE cache SET value = ? WHERE key = 'bootstrap'")
      .run(JSON.stringify({ version: 0, bootstrap: {} }));
    expect(await storage.loadCache()).toBeNull();
  });

  it("keeps only the cache and the queue", async () => {
    const file = new DatabaseSync(":memory:");
    const storage = createSqliteStorage(nodeSqlDb(file));
    await storage.saveCache(bootstrapFixture());
    await storage.saveQueue(queue);
    const tables = file
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .map((row) => row.name);
    expect(tables.sort()).toEqual(["cache", "ops", "ops_unreadable"]);
    const keys = file
      .prepare("SELECT key FROM cache")
      .all()
      .map((row) => row.key);
    expect(keys.sort()).toEqual(["bootstrap", "parked"]);
  });
});

describe("sqlite storage: a bad row never costs the queue", () => {
  const opIds = (q: QueueState) => ({
    pending: q.pending.map((o) => o.op.opId),
    sent: q.sent.map((o) => o.op.opId),
  });

  it("an unreadable op row is set aside: the others load, and stay on disk after the next save", async () => {
    const file = new DatabaseSync(":memory:");
    const storage = createSqliteStorage(nodeSqlDb(file));
    await storage.saveQueue(queue);
    file.prepare("UPDATE ops SET value = '{' WHERE op_id = ?").run(tid("a2"));

    const loaded = await storage.loadQueue();
    expect(opIds(loaded)).toEqual({
      pending: [tid("a1"), tid("a3")],
      sent: [tid("a4")],
    });
    expect(loaded.parked).toEqual(queue.parked);

    // The next save (a new op appended) keeps every good op and the bad row aside.
    const next: QueueState = {
      ...loaded,
      pending: [...loaded.pending, op(6, 6)],
    };
    await storage.saveQueue(next);
    expect(opIds(await storage.loadQueue())).toEqual({
      pending: [tid("a1"), tid("a3"), tid("a6")],
      sent: [tid("a4")],
    });
    expect(
      file.prepare("SELECT list, op_id, value FROM ops_unreadable").all(),
    ).toEqual([{ list: "pending", op_id: tid("a2"), value: "{" }]);
  });

  it("counts what is set aside, and warns once when rows are moved", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const file = new DatabaseSync(":memory:");
    const storage = createSqliteStorage(nodeSqlDb(file));
    expect(await storage.unreadableCount?.()).toBe(0);
    await storage.saveQueue(queue);
    file.prepare("UPDATE ops SET value = '{' WHERE op_id = ?").run(tid("a2"));
    await storage.loadQueue();
    await storage.loadQueue();
    expect(await storage.unreadableCount?.()).toBe(1);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("a row that parses but isn't an op is set aside too", async () => {
    const file = new DatabaseSync(":memory:");
    const storage = createSqliteStorage(nodeSqlDb(file));
    await storage.saveQueue(queue);
    file
      .prepare("UPDATE ops SET value = 'null' WHERE op_id = ?")
      .run(tid("a1"));
    file.prepare("UPDATE ops SET value = '{}' WHERE op_id = ?").run(tid("a3"));
    expect(opIds(await storage.loadQueue())).toEqual({
      pending: [tid("a2")],
      sent: [tid("a4")],
    });
    expect(
      file
        .prepare("SELECT op_id FROM ops_unreadable ORDER BY op_id")
        .all()
        .map((row) => row.op_id),
    ).toEqual([tid("a1"), tid("a3")]);
  });

  it("an unreadable parked delete is set aside; the queue still loads", async () => {
    const file = new DatabaseSync(":memory:");
    const storage = createSqliteStorage(nodeSqlDb(file));
    await storage.saveQueue(queue);
    file.prepare("UPDATE cache SET value = '{' WHERE key = 'parked'").run();
    const loaded = await storage.loadQueue();
    expect(loaded.parked).toBeNull();
    expect(loaded.pending).toEqual(queue.pending);
    expect(
      file.prepare("SELECT list, value FROM ops_unreadable").all(),
    ).toEqual([{ list: "parked", value: "{" }]);
  });

  it("a schema setup that fails once is tried again by the next call", async () => {
    const file = new DatabaseSync(":memory:");
    const db = nodeSqlDb(file);
    let failures = 1;
    const flaky: SqlDb = {
      ...db,
      async execAsync(sql) {
        if (failures > 0) {
          failures--;
          throw new Error("database is locked");
        }
        return db.execAsync(sql);
      },
    };
    const storage = createSqliteStorage(flaky);
    await expect(storage.saveQueue(queue)).rejects.toThrow("locked");
    await storage.saveQueue(queue);
    expect(await storage.loadQueue()).toEqual(queue);
  });
});

describe("sqlite storage: the local schema version", () => {
  const OLD_SCHEMA = `
    CREATE TABLE cache (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
    CREATE TABLE ops (
      position INTEGER PRIMARY KEY NOT NULL,
      list TEXT NOT NULL,
      op_id TEXT NOT NULL,
      value TEXT NOT NULL
    );`;

  /** A database as the wave 2b app left it: no user_version, no ops_unreadable. */
  function olderFile() {
    const file = new DatabaseSync(":memory:");
    file.exec(OLD_SCHEMA);
    file
      .prepare("INSERT INTO cache (key, value) VALUES ('bootstrap', ?)")
      .run(JSON.stringify({ version: 1, bootstrap: bootstrapFixture() }));
    file
      .prepare("INSERT INTO cache (key, value) VALUES ('parked', ?)")
      .run(JSON.stringify(queue.parked));
    [...queue.pending, ...queue.sent].forEach((o, position) => {
      file
        .prepare(
          "INSERT INTO ops (position, list, op_id, value) VALUES (?, ?, ?, ?)",
        )
        .run(
          position,
          position < queue.pending.length ? "pending" : "sent",
          o.op.opId,
          JSON.stringify(o),
        );
    });
    return file;
  }
  const version = (file: DatabaseSync) =>
    (file.prepare("PRAGMA user_version").get() as { user_version: number })
      .user_version;

  it("an older database is migrated: queue and cache kept, version set", async () => {
    const file = olderFile();
    const storage = createSqliteStorage(nodeSqlDb(file));
    expect(await storage.loadQueue()).toEqual(queue);
    expect(await storage.loadCache()).toEqual(bootstrapFixture());
    expect(version(file)).toBe(LOCAL_SCHEMA_VERSION);
  });

  it("a step that changes the cache's shape rebuilds the cache, never the queue", async () => {
    const file = olderFile();
    file.exec("PRAGMA user_version = 1");
    const storage = createSqliteStorage(nodeSqlDb(file), {
      version: 2,
      steps: { 1: { rebuildCache: false }, 2: { rebuildCache: true } },
    });
    expect(await storage.loadCache()).toBeNull();
    expect(await storage.loadQueue()).toEqual(queue);
    expect(version(file)).toBe(2);
    const keys = file.prepare("SELECT key FROM cache").all();
    expect(keys.map((row) => row.key)).toEqual(["parked"]);
  });

  it("a database from a newer app drops the cache and keeps the queue", async () => {
    const file = olderFile();
    file.exec("PRAGMA user_version = 99");
    const storage = createSqliteStorage(nodeSqlDb(file));
    expect(await storage.loadCache()).toBeNull();
    expect(await storage.loadQueue()).toEqual(queue);
    // Never lowered: the newer app finds its own version again.
    expect(version(file)).toBe(99);
  });

  it("a cached bootstrap that doesn't parse is dropped; the queue stays", async () => {
    const file = new DatabaseSync(":memory:");
    const storage = createSqliteStorage(nodeSqlDb(file));
    await storage.saveQueue(queue);
    const broken = bootstrapFixture() as unknown as Record<string, unknown>;
    broken.transactions = [{ id: "x" }];
    file
      .prepare(
        "INSERT OR REPLACE INTO cache (key, value) VALUES ('bootstrap', ?)",
      )
      .run(JSON.stringify({ version: 1, bootstrap: broken }));
    expect(await storage.loadCache()).toBeNull();
    expect(
      file.prepare("SELECT key FROM cache WHERE key = 'bootstrap'").all(),
    ).toEqual([]);
    expect(await storage.loadQueue()).toEqual(queue);

    file
      .prepare("INSERT INTO cache (key, value) VALUES ('bootstrap', '{')")
      .run();
    expect(await storage.loadCache()).toBeNull();
  });
});

describe("deferredStorage", () => {
  it("forwards unreadableCount once the storage is ready, so the sync status sees rows set aside", async () => {
    const inner: Storage = {
      ...createMemoryStorage(),
      unreadableCount: async () => 3,
    };
    const storage = deferredStorage(Promise.resolve(inner));
    expect(await storage.unreadableCount?.()).toBe(3);
  });

  it("answers 0 when the storage behind it keeps no such rows (memory)", async () => {
    const storage = deferredStorage(Promise.resolve(createMemoryStorage()));
    expect(await storage.unreadableCount?.()).toBe(0);
  });

  it("forwards the cache and the queue", async () => {
    const storage = deferredStorage(Promise.resolve(createMemoryStorage()));
    await storage.saveQueue(emptyQueue());
    expect(await storage.loadQueue()).toEqual(emptyQueue());
    expect(await storage.loadCache()).toBeNull();
  });
});
