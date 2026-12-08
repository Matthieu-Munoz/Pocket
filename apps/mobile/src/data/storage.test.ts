import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type { QueuedOp, QueueState } from "./queue";
import { createSqliteStorage, type SqlDb } from "./sqlite-storage";
import { createMemoryStorage, emptyQueue, type Storage } from "./storage";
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
    async withExclusiveTransactionAsync(task) {
      db.exec("BEGIN EXCLUSIVE");
      try {
        await task(wrap);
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

  it("clear forgets the cache and the queue", async () => {
    const storage = await make();
    await storage.saveCache(bootstrapFixture());
    await storage.saveQueue(queue);
    await storage.clear();
    expect(await storage.loadCache()).toBeNull();
    expect(await storage.loadQueue()).toEqual(emptyQueue());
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

  it("never holds the session token", async () => {
    const file = new DatabaseSync(":memory:");
    const storage = createSqliteStorage(nodeSqlDb(file));
    await storage.saveCache(bootstrapFixture());
    await storage.saveQueue(queue);
    const tables = file
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
      .all()
      .map((row) => row.name);
    expect(tables.sort()).toEqual(["cache", "ops"]);
    const keys = file
      .prepare("SELECT key FROM cache")
      .all()
      .map((row) => row.key);
    expect(keys.sort()).toEqual(["bootstrap", "parked"]);
  });
});
