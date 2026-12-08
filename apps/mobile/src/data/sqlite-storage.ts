// The phone's storage in SQLite (`pocket.db`, opened by device.ts):
// - `cache`: JSON by key. `bootstrap` holds the last `GET bootstrap` answer,
//   `parked` the create set aside by a delete that undo can bring back.
// - `ops`: the queue, one row per operation in queue order (`pending` first,
//   then `sent`: acknowledged but not yet in a fresh bootstrap).
// Writes go one after the other, each in a transaction, so a half-written
// queue is never read back. They use the one connection: expo-sqlite's
// exclusive transaction opens a second connection per write, and on Android
// that write never settled (wave 2b, emulator). The chain below already
// keeps two writes from overlapping.
import type { BootstrapResponse } from "@pocket/shared";
import type { QueuedOp, QueueState } from "./queue";
import { emptyQueue, type Storage } from "./storage";

type Param = string | number | null;

/** The part of expo-sqlite's `SQLiteDatabase` used here (tests pass node:sqlite). */
export type SqlDb = {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: Param[]): Promise<unknown>;
  getAllAsync<T>(sql: string, ...params: Param[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
};

/** Bump when the cached bootstrap's shape changes: an older cache is dropped and fetched again. */
const CACHE_VERSION = 1;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS cache (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ops (
  position INTEGER PRIMARY KEY NOT NULL,
  list TEXT NOT NULL,
  op_id TEXT NOT NULL,
  value TEXT NOT NULL
);
`;

type List = "pending" | "sent";

export function createSqliteStorage(db: SqlDb): Storage {
  let ready: Promise<void> | null = null;
  const init = () => {
    ready ??= db.execAsync(SCHEMA);
    return ready;
  };

  // One write at a time; a failed write doesn't stop the next ones.
  let writes: Promise<void> = Promise.resolve();
  const write = (task: (txn: SqlDb) => Promise<void>): Promise<void> => {
    const run = writes.then(async () => {
      await init();
      await db.withTransactionAsync(() => task(db));
    });
    writes = run.catch(() => {});
    return run;
  };

  const readKey = async (key: string): Promise<unknown> => {
    await init();
    const rows = await db.getAllAsync<{ value: string }>(
      "SELECT value FROM cache WHERE key = ?",
      key,
    );
    const value = rows[0]?.value;
    return value === undefined ? undefined : JSON.parse(value);
  };

  return {
    async loadCache() {
      await writes;
      const stored = (await readKey("bootstrap")) as
        | { version: number; bootstrap: BootstrapResponse }
        | undefined;
      return stored?.version === CACHE_VERSION ? stored.bootstrap : null;
    },

    saveCache(bootstrap) {
      const value = JSON.stringify({ version: CACHE_VERSION, bootstrap });
      return write(async (txn) => {
        await txn.runAsync(
          "INSERT OR REPLACE INTO cache (key, value) VALUES ('bootstrap', ?)",
          value,
        );
      });
    },

    async loadQueue() {
      await writes;
      await init();
      const rows = await db.getAllAsync<{ list: List; value: string }>(
        "SELECT list, value FROM ops ORDER BY position",
      );
      const queue = emptyQueue();
      for (const row of rows) {
        const op = JSON.parse(row.value) as QueuedOp;
        (row.list === "sent" ? queue.sent : queue.pending).push(op);
      }
      queue.parked =
        ((await readKey("parked")) as QueueState["parked"] | undefined) ?? null;
      return queue;
    },

    saveQueue(queue) {
      const rows: [List, QueuedOp][] = [
        ...queue.pending.map((op): [List, QueuedOp] => ["pending", op]),
        ...queue.sent.map((op): [List, QueuedOp] => ["sent", op]),
      ];
      const parked = JSON.stringify(queue.parked);
      return write(async (txn) => {
        await txn.runAsync("DELETE FROM ops");
        let position = 0;
        for (const [list, op] of rows) {
          await txn.runAsync(
            "INSERT INTO ops (position, list, op_id, value) VALUES (?, ?, ?, ?)",
            position++,
            list,
            op.op.opId,
            JSON.stringify(op),
          );
        }
        await txn.runAsync(
          "INSERT OR REPLACE INTO cache (key, value) VALUES ('parked', ?)",
          parked,
        );
      });
    },
  };
}
