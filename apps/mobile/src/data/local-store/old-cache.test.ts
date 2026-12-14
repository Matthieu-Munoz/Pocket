// The old cache (`pocket.db`: the last bootstrap and the queue) once the
// screens read the local store (local-first, Task RMT1): a sign-out counts
// its unsent operations with the store's, and the wipe empties it too.
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type { SqlDb } from "../sqlite-storage";
import { createSqliteStorage } from "../sqlite-storage";
import { bootstrapFixture, tid, upsertBody } from "../test-fixtures";
import { clearOldCache, oldCacheUnsent } from "./old-cache";

function nodeSqlDb(db: DatabaseSync): SqlDb {
  return {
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
}

const queued = (n: number) => ({
  op: {
    opId: tid(n),
    kind: "tx.upsert" as const,
    id: tid(100 + n),
    body: upsertBody(),
  },
  queuedAt: "2026-12-10T08:00:00.000Z",
  attempted: false,
  earlierAttempt: false,
  failure: null,
});

describe("the old cache", () => {
  it("counts the operations its queue never sent (the sent ones are on the server)", async () => {
    const raw = new DatabaseSync(":memory:");
    const storage = createSqliteStorage(nodeSqlDb(raw));
    await storage.saveCache(bootstrapFixture());
    await storage.saveQueue({
      pending: [queued(1), queued(2)],
      sent: [{ ...queued(3), attempted: true }],
      parked: null,
    });
    expect(await oldCacheUnsent(nodeSqlDb(raw))).toBe(2);
  });

  it("is empty with no old database, or none of its tables", async () => {
    expect(await oldCacheUnsent(nodeSqlDb(new DatabaseSync(":memory:")))).toBe(
      0,
    );
  });

  it("the wipe empties the bootstrap and the queue", async () => {
    const raw = new DatabaseSync(":memory:");
    const storage = createSqliteStorage(nodeSqlDb(raw));
    await storage.saveCache(bootstrapFixture());
    await storage.saveQueue({ pending: [queued(1)], sent: [], parked: null });
    await clearOldCache(nodeSqlDb(raw));
    expect(await oldCacheUnsent(nodeSqlDb(raw))).toBe(0);
    const again = createSqliteStorage(nodeSqlDb(raw));
    expect(await again.loadCache()).toBeNull();
    expect((await again.loadQueue()).pending).toEqual([]);
  });

  it("a wipe with no old tables does nothing and doesn't fail", async () => {
    await expect(
      clearOldCache(nodeSqlDb(new DatabaseSync(":memory:"))),
    ).resolves.toBeUndefined();
  });
});
