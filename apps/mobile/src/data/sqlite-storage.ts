// The phone's storage in SQLite (`pocket.db`, opened by device.ts):
// - `cache`: JSON by key. `bootstrap` holds the last `GET bootstrap` answer,
//   `parked` the create set aside by a delete that undo can bring back.
// - `ops`: the queue, one row per operation in queue order (`pending` first,
//   then `sent`: acknowledged but not yet in a fresh bootstrap).
// - `ops_unreadable`: rows of `ops` (or the parked value) that no longer read
//   as an operation, set aside on load so the next save of the queue can't
//   wipe them and they can't stop the others from loading. Never deleted.
// Writes go one after the other, each in a transaction, so a half-written
// queue is never read back. They use the one connection: expo-sqlite's
// exclusive transaction opens a second connection per write, and on Android
// that write never settled (wave 2b, emulator). The chain below already
// keeps two writes from overlapping.
import { bootstrapResponseSchema } from "@pocket/shared";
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

/** The version inside the cached value (kept from wave 2b: a value without it is dropped). */
const CACHE_VERSION = 1;

/**
 * The local schema's version, in `PRAGMA user_version`. Bump it with a step
 * in `STEPS` whenever the tables or the cached bootstrap's shape change.
 */
export const LOCAL_SCHEMA_VERSION = 1;

/**
 * What a database at version n − 1 needs to reach n. `sql` may add to the
 * tables, never drop the queue's; `rebuildCache` drops the cached bootstrap
 * (the next one refills it). The queue is never rebuilt.
 */
export type SchemaStep = { sql?: string; rebuildCache: boolean };
export type LocalSchema = {
  version: number;
  steps: Record<number, SchemaStep>;
};

const LOCAL_SCHEMA: LocalSchema = {
  version: LOCAL_SCHEMA_VERSION,
  steps: {
    // Wave 2c: `ops_unreadable` (created by SCHEMA); the cache keeps its shape.
    1: { rebuildCache: false },
  },
};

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
CREATE TABLE IF NOT EXISTS ops_unreadable (
  id INTEGER PRIMARY KEY,
  list TEXT NOT NULL,
  op_id TEXT,
  value TEXT NOT NULL
);
`;

type List = "pending" | "sent";

const parse = (value: string): unknown => {
  try {
    return JSON.parse(value);
  } catch {
    return undefined;
  }
};

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Reads as a queued op: the fields the queue relies on are there. */
function isQueuedOp(v: unknown): v is QueuedOp {
  return (
    isObject(v) &&
    isObject(v.op) &&
    typeof v.op.opId === "string" &&
    typeof v.op.kind === "string" &&
    typeof v.queuedAt === "string" &&
    typeof v.attempted === "boolean" &&
    (v.failure === null || typeof v.failure === "string")
  );
}

function isParked(v: unknown): v is NonNullable<QueueState["parked"]> {
  return (
    isObject(v) &&
    typeof v.id === "string" &&
    typeof v.at === "string" &&
    Array.isArray(v.ops) &&
    v.ops.every(isQueuedOp)
  );
}

/**
 * Brings the tables to `schema.version`. A database from a newer app (a
 * version above ours) can't be read safely as a cache: it is dropped, the
 * queue is kept (its rows are checked one by one on load), no step runs and
 * the version stays as it is (never lowered: the newer app migrates from it).
 */
async function migrate(db: SqlDb, schema: LocalSchema): Promise<void> {
  await db.execAsync(SCHEMA);
  const rows = await db.getAllAsync<{ user_version: number }>(
    "PRAGMA user_version",
  );
  const from = rows[0]?.user_version ?? 0;
  if (from === schema.version) return;
  if (from > schema.version) {
    await db.runAsync("DELETE FROM cache WHERE key = 'bootstrap'");
    return;
  }
  const steps: SchemaStep[] = [];
  for (let v = from + 1; v <= schema.version; v++)
    steps.push(schema.steps[v] ?? { rebuildCache: true });
  await db.withTransactionAsync(async () => {
    for (const step of steps) if (step.sql) await db.execAsync(step.sql);
    if (steps.some((step) => step.rebuildCache))
      await db.runAsync("DELETE FROM cache WHERE key = 'bootstrap'");
    await db.execAsync(`PRAGMA user_version = ${Math.trunc(schema.version)}`);
  });
}

export function createSqliteStorage(
  db: SqlDb,
  schema: LocalSchema = LOCAL_SCHEMA,
): Storage {
  let ready: Promise<void> | null = null;
  let warned = false;
  // A setup that fails is tried again by the next call (a rejected promise
  // kept here would fail every later read and write).
  const init = () => {
    ready ??= migrate(db, schema).catch((error: unknown) => {
      ready = null;
      throw error;
    });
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

  return {
    /**
     * The last bootstrap, checked against `bootstrapResponseSchema`: one that
     * doesn't read (another app version, a bad write) is dropped and the
     * next bootstrap refills it. The queue is never touched here.
     */
    async loadCache() {
      await writes;
      await init();
      const rows = await db.getAllAsync<{ value: string }>(
        "SELECT value FROM cache WHERE key = 'bootstrap'",
      );
      const raw = rows[0]?.value;
      if (raw === undefined) return null;
      const stored = parse(raw);
      const parsed =
        isObject(stored) && stored.version === CACHE_VERSION
          ? bootstrapResponseSchema.safeParse(stored.bootstrap)
          : null;
      if (parsed?.success) return parsed.data;
      // Only the value read here: a bootstrap saved meanwhile stays.
      await write(async (txn) => {
        await txn.runAsync(
          "DELETE FROM cache WHERE key = 'bootstrap' AND value = ?",
          raw,
        );
      }).catch(() => {});
      return null;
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
      const rows = await db.getAllAsync<{
        position: number;
        list: List;
        op_id: string;
        value: string;
      }>("SELECT position, list, op_id, value FROM ops ORDER BY position");
      const queue = emptyQueue();
      const unreadable: typeof rows = [];
      for (const row of rows) {
        const op = parse(row.value);
        if (!isQueuedOp(op)) unreadable.push(row);
        else (row.list === "sent" ? queue.sent : queue.pending).push(op);
      }
      const parkedRows = await db.getAllAsync<{ value: string }>(
        "SELECT value FROM cache WHERE key = 'parked'",
      );
      const parkedRaw = parkedRows[0]?.value;
      const parked = parkedRaw === undefined ? null : parse(parkedRaw);
      const parkedOk = parked === null || isParked(parked);
      queue.parked = parkedOk ? parked : null;

      if (unreadable.length > 0 || !parkedOk) {
        if (!warned) {
          warned = true;
          console.warn(
            `pocket: ${unreadable.length + (parkedOk ? 0 : 1)} unreadable queue row(s) set aside in ops_unreadable`,
          );
        }
        // Set aside before anything else can save the queue over them.
        await write(async (txn) => {
          for (const row of unreadable) {
            await txn.runAsync(
              "INSERT INTO ops_unreadable (list, op_id, value) VALUES (?, ?, ?)",
              row.list,
              row.op_id,
              row.value,
            );
            await txn.runAsync(
              "DELETE FROM ops WHERE position = ?",
              row.position,
            );
          }
          if (!parkedOk && parkedRaw !== undefined) {
            await txn.runAsync(
              "INSERT INTO ops_unreadable (list, op_id, value) VALUES ('parked', NULL, ?)",
              parkedRaw,
            );
            await txn.runAsync(
              "INSERT OR REPLACE INTO cache (key, value) VALUES ('parked', 'null')",
            );
          }
        });
      }
      return queue;
    },

    async unreadableCount() {
      await writes;
      await init();
      const rows = await db.getAllAsync<{ n: number }>(
        "SELECT COUNT(*) AS n FROM ops_unreadable",
      );
      return rows[0]?.n ?? 0;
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
