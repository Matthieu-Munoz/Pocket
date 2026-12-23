// The old cache (`pocket.db`: the last bootstrap and the queue) once the
// screens read the local store (local-first, Task RMT1): a sign-out counts
// its unsent operations with the store's, and the wipe empties it too.
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { describe, expect, it } from "vitest";
import type { SqlDb } from "../sqlite-storage";
import { createSqliteStorage } from "../sqlite-storage";
import { bootstrapFixture, tid, upsertBody } from "../test-fixtures";
import {
  clearOldCache,
  oldCacheHolds,
  oldCacheUnsent,
  retireOldCache,
} from "./old-cache";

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

  it.each(["database is locked", "database or disk is full", "ignored"])(
    "surfaces a failed delete (%s), preserves all rows, and can retry",
    async (reason) => {
      const raw = new DatabaseSync(":memory:");
      const db = nodeSqlDb(raw);
      const storage = createSqliteStorage(db);
      await storage.saveCache(bootstrapFixture());
      await storage.saveQueue({ pending: [queued(1)], sent: [], parked: null });
      raw.exec(
        "INSERT INTO ops_unreadable (list,value) VALUES ('pending','broken')",
      );
      const failure = reason === "ignored" ? "IGNORE" : `ABORT, '${reason}'`;
      raw.exec(
        `CREATE TRIGGER refuse BEFORE DELETE ON ops BEGIN SELECT RAISE(${failure}); END`,
      );
      await expect(clearOldCache(db)).rejects.toThrow();
      expect(await oldCacheUnsent(db)).toBe(2);
      expect(await storage.loadCache()).not.toBeNull();
      raw.exec("DROP TRIGGER refuse");
      await clearOldCache(db);
      expect(await oldCacheHolds(db)).toBe(false);
      raw.close();
    },
  );

  it("a wipe with no old tables does nothing and doesn't fail", async () => {
    await expect(
      clearOldCache(nodeSqlDb(new DatabaseSync(":memory:"))),
    ).resolves.toBeUndefined();
  });

  it("an old cache that fails to read for another reason than a missing table isn't 0 unsent: it throws", async () => {
    const locked = {
      ...nodeSqlDb(new DatabaseSync(":memory:")),
      getAllAsync: () => Promise.reject(new Error("database is locked")),
    };
    await expect(oldCacheUnsent(locked)).rejects.toThrow("locked");
    await expect(oldCacheHolds(locked)).rejects.toThrow("locked");
  });

  it("holds something: its bootstrap, any queued operation, an unreadable row", async () => {
    expect(await oldCacheHolds(nodeSqlDb(new DatabaseSync(":memory:")))).toBe(
      false,
    );
    const empty = new DatabaseSync(":memory:");
    const emptyStorage = createSqliteStorage(nodeSqlDb(empty));
    await emptyStorage.loadQueue();
    expect(await oldCacheHolds(nodeSqlDb(empty))).toBe(false);

    const cached = new DatabaseSync(":memory:");
    await createSqliteStorage(nodeSqlDb(cached)).saveCache(bootstrapFixture());
    expect(await oldCacheHolds(nodeSqlDb(cached))).toBe(true);

    const sent = new DatabaseSync(":memory:");
    await createSqliteStorage(nodeSqlDb(sent)).saveQueue({
      pending: [],
      sent: [{ ...queued(3), attempted: true }],
      parked: null,
    });
    expect(await oldCacheHolds(nodeSqlDb(sent))).toBe(true);
  });
});

describe("retiring the old cache at launch", () => {
  function deps(over: Partial<Parameters<typeof retireOldCache>[0]> = {}) {
    const calls: string[] = [];
    return {
      calls,
      deps: {
        exists: async () => true,
        migration: async () => null,
        unsent: async () => 0,
        holds: async () => {
          calls.push("holds");
          return true;
        },
        remove: async () => {
          calls.push("remove");
        },
        ...over,
      } as Parameters<typeof retireOldCache>[0],
    };
  }

  it("no old file: nothing to do", async () => {
    const t = deps({ exists: async () => false });
    expect(await retireOldCache(t.deps)).toBe("absent");
    expect(t.calls).toEqual([]);
  });

  it("the migration done and no unsent rows: cached and sent data can go", async () => {
    const t = deps({ migration: async () => "done" });
    expect(await retireOldCache(t.deps)).toBe("removed");
    expect(t.calls).toEqual(["remove"]);
  });

  it.each(["pending", "failed", "quarantined", "locked"])(
    "keeps a done or skipped migration's %s queue",
    async (why) => {
      const raw = new DatabaseSync(":memory:");
      const db = nodeSqlDb(raw);
      await createSqliteStorage(db).saveQueue({
        pending: [
          { ...queued(1), failure: why === "failed" ? "failed" : null },
        ],
        sent: [],
        parked: null,
      });
      if (why === "quarantined") {
        raw.exec(
          "DELETE FROM ops; INSERT INTO ops_unreadable (list,value) VALUES ('pending','broken')",
        );
      }
      const t = deps({
        migration: async () => "done",
        unsent: async () => {
          if (why === "locked") throw new Error("database is locked");
          return oldCacheUnsent(db);
        },
      });
      expect(await retireOldCache(t.deps)).toBe("kept");
      expect(t.calls).not.toContain("remove");
      expect(await oldCacheUnsent(db)).toBe(1);
      raw.close();
    },
  );

  it("the migration begun: kept, it still reads the queue", async () => {
    const t = deps({ migration: async () => "begun" });
    expect(await retireOldCache(t.deps)).toBe("kept");
    expect(t.calls).toEqual([]);
  });

  it("no migration yet: removed only when it holds no Phase 6 data and no queue", async () => {
    const holding = deps();
    expect(await retireOldCache(holding.deps)).toBe("kept");
    expect(holding.calls).toEqual(["holds"]);

    const empty = deps({ holds: async () => false });
    expect(await retireOldCache(empty.deps)).toBe("removed");
    expect(empty.calls).toEqual(["remove"]);
  });

  it("anything unreadable keeps it (never before the migration is past it)", async () => {
    for (const over of [
      { migration: () => Promise.reject(new Error("secure store")) },
      { holds: () => Promise.reject(new Error("locked")) },
      { exists: () => Promise.reject(new Error("io")) },
    ]) {
      const t = deps(over);
      expect(await retireOldCache(t.deps)).toBe("kept");
      expect(t.calls).not.toContain("remove");
    }
    // Still open elsewhere (the migration's own connection): kept, no throw.
    const open = deps({
      migration: async () => "done",
      remove: () => Promise.reject(new Error("currently open")),
    });
    expect(await retireOldCache(open.deps)).toBe("kept");
  });
});
