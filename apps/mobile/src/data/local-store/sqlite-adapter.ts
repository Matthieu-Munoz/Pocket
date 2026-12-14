// The phone's `PersistenceAdapter` (local-first Task MS1; plan, Decisions:
// spike 2): sealed rows in expo-sqlite, in their own database
// (`pocket-store.db`, opened by device.ts), never plaintext.
//
// - `journal`: one sealed row per record (its slot), with the seq of the
//   write that last put it, so the rows after the snapshot's seq are the
//   records changed since.
// - the outbox table: record versions the relay hasn't acknowledged, one
//   per slot; a newer version replaces the unsent one in its place
//   (coalescing).
// - `quarantine`: rows that couldn't be read, with why; kept and counted.
// - `snapshot`: the sealed snapshot, one row.
// - `state`: one row, the journal's last seq, the relay cursor and the meta.
// - `prefs`: small plain values the sync needs before the network answers
//   (the last known sync mode); nothing about the budget.
// - `asides`: stores moved aside (`moveAside`), whose tables stay as
//   `aside_<n>_<table>`: nothing is ever deleted except by `wipe`, which only
//   runs after a typed confirmation.
//
// Every write runs in one transaction, one after the other on the one
// connection (as sqlite-storage.ts: expo-sqlite's exclusive transaction
// opens a second connection, which never settled on Android); reads wait for
// the writes before them.
import type {
  PersistenceAdapter,
  QuarantinedRow,
  QuarantineReason,
  SealedRow,
  SealedSnapshot,
  StoreCommit,
  StoredState,
  StoreMeta,
} from "@pocket/shared";

export type StoreParam = string | number | null | Uint8Array;

/** The part of expo-sqlite's `SQLiteDatabase` the adapter uses (tests pass node:sqlite). */
export type StoreDb = {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, ...params: StoreParam[]): Promise<unknown>;
  getAllAsync<T>(sql: string, ...params: StoreParam[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
};

/** `PRAGMA user_version` of the store's database. */
export const STORE_SCHEMA_VERSION = 1;

/** Why a store was moved aside. */
export type AsideReason = "key_missing" | "other_pocket";

export type SqliteAdapter = PersistenceAdapter & {
  /** Whether anything was ever written (rows, outbox, quarantine or meta). */
  hasData(): Promise<boolean>;
  /** A plain pref (the last known sync mode), or null. Kept by `wipe` and `moveAside`. */
  readPref(key: string): Promise<string | null>;
  writePref(key: string, value: string): Promise<void>;
  /** How many rows wait in the outbox (the sync status's count). */
  outboxCount(): Promise<number>;
  /** The stored meta alone (which Pocket the store belongs to), without the rows. */
  readMeta(): Promise<StoreMeta | null>;
  /**
   * Renames every table to `aside_<n>_<table>` and starts an empty store, in
   * one transaction; the name (`aside_<n>`). The rows are kept, never read.
   */
  moveAside(reason: AsideReason): Promise<string>;
};

// One string, so the icon scanner doesn't read a table name as a symbol.
const TABLES = "journal outbox quarantine snapshot state".split(" ");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS journal (
  slot BLOB PRIMARY KEY NOT NULL,
  seq INTEGER NOT NULL,
  epoch INTEGER NOT NULL,
  hlc TEXT NOT NULL,
  blob BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS journal_by_seq ON journal (seq);
CREATE TABLE IF NOT EXISTS outbox (
  slot BLOB PRIMARY KEY NOT NULL,
  position INTEGER NOT NULL,
  epoch INTEGER NOT NULL,
  hlc TEXT NOT NULL,
  blob BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS quarantine (
  slot BLOB PRIMARY KEY NOT NULL,
  epoch INTEGER NOT NULL,
  hlc TEXT NOT NULL,
  blob BLOB NOT NULL,
  reason TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS snapshot (
  id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
  journal_seq INTEGER NOT NULL,
  epoch INTEGER NOT NULL,
  record_versions TEXT NOT NULL,
  blob BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS state (
  id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
  journal_seq INTEGER NOT NULL,
  cursor INTEGER NOT NULL,
  meta TEXT
);
CREATE TABLE IF NOT EXISTS prefs (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS asides (
  n INTEGER PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  reason TEXT NOT NULL,
  moved_at TEXT NOT NULL
);
`;

/** Rows per multi-row INSERT (5 values each, far below SQLite's limit). */
const CHUNK = 100;

type RowCols = {
  slot: Uint8Array;
  epoch: number;
  hlc: string;
  blob: Uint8Array;
};
type StateCols = { journal_seq: number; cursor: number; meta: string | null };

const bytes = (b: Uint8Array): Uint8Array =>
  b instanceof Uint8Array && b.constructor === Uint8Array
    ? b
    : new Uint8Array(b);
const sealed = (r: RowCols): SealedRow => ({
  slot: bytes(r.slot),
  epoch: r.epoch,
  hlc: r.hlc,
  blob: bytes(r.blob),
});

function chunks<T>(items: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK)
    out.push(items.slice(i, i + CHUNK));
  return out;
}

const marks = (n: number, cols: number) =>
  Array.from({ length: n }, () => `(${Array(cols).fill("?").join(", ")})`).join(
    ", ",
  );

/** Only the last version of a slot in one array counts (as the store's maps). */
function lastPerSlot<T extends { slot: Uint8Array }>(rows: readonly T[]): T[] {
  const bySlot = new Map<string, T>();
  for (const r of rows) {
    const key = Array.from(r.slot).join(",");
    bySlot.delete(key);
    bySlot.set(key, r);
  }
  return [...bySlot.values()];
}

export function createSqliteAdapter(
  db: StoreDb,
  now: () => Date = () => new Date(),
): SqliteAdapter {
  let ready: Promise<void> | null = null;
  const init = () => {
    // A launch only reads the version: the schema (and its write) runs on
    // a new database, or one an older app made.
    ready ??= (async () => {
      const [row] = await db.getAllAsync<{ user_version: number }>(
        "PRAGMA user_version",
      );
      if (row?.user_version === STORE_SCHEMA_VERSION) return;
      await db.execAsync(SCHEMA);
      await db.execAsync(`PRAGMA user_version = ${STORE_SCHEMA_VERSION}`);
    })().catch((error: unknown) => {
      ready = null;
      throw error;
    });
    return ready;
  };

  // One operation at a time; a failed one doesn't stop the next.
  let chain: Promise<unknown> = Promise.resolve();
  const serial = <T>(task: () => Promise<T>): Promise<T> => {
    const run = chain.then(async () => {
      await init();
      return task();
    });
    chain = run.catch(() => undefined);
    return run;
  };
  const inTransaction = (task: () => Promise<void>) =>
    serial(() => db.withTransactionAsync(task));

  async function readState(): Promise<StateCols> {
    const rows = await db.getAllAsync<StateCols>(
      "SELECT journal_seq, cursor, meta FROM state WHERE id = 1",
    );
    return rows[0] ?? { journal_seq: 0, cursor: 0, meta: null };
  }

  async function writeState(s: StateCols): Promise<void> {
    await db.runAsync(
      "INSERT OR REPLACE INTO state (id, journal_seq, cursor, meta) VALUES (1, ?, ?, ?)",
      s.journal_seq,
      s.cursor,
      s.meta,
    );
  }

  const journalAfter = (seq: number) =>
    db
      .getAllAsync<RowCols>(
        "SELECT slot, epoch, hlc, blob FROM journal WHERE seq > ? ORDER BY seq",
        seq,
      )
      .then((rows) => rows.map(sealed));

  return {
    open() {
      return serial(async () => {
        const state = await readState();
        const snaps = await db.getAllAsync<{
          journal_seq: number;
          epoch: number;
          record_versions: string;
          blob: Uint8Array;
        }>(
          "SELECT journal_seq, epoch, record_versions, blob FROM snapshot WHERE id = 1",
        );
        const snap = snaps[0];
        const snapshot: SealedSnapshot | null = snap
          ? {
              journalSeq: snap.journal_seq,
              epoch: snap.epoch,
              recordVersions: snap.record_versions,
              blob: bytes(snap.blob),
            }
          : null;
        const rows = await journalAfter(snapshot?.journalSeq ?? 0);
        const outbox = (
          await db.getAllAsync<RowCols>(
            "SELECT slot, epoch, hlc, blob FROM outbox ORDER BY position",
          )
        ).map(sealed);
        const quarantine = (
          await db.getAllAsync<RowCols & { reason: QuarantineReason }>(
            "SELECT slot, epoch, hlc, blob, reason FROM quarantine",
          )
        ).map((q): QuarantinedRow => ({ ...sealed(q), reason: q.reason }));
        return {
          snapshot,
          rows,
          journalSeq: state.journal_seq,
          outbox,
          quarantine,
          cursor: state.cursor,
          meta:
            state.meta === null ? null : (JSON.parse(state.meta) as StoreMeta),
        } satisfies StoredState;
      });
    },

    readJournal(afterSeq) {
      return serial(() => journalAfter(afterSeq));
    },

    writeSnapshot(s) {
      return inTransaction(async () => {
        await db.runAsync(
          "INSERT OR REPLACE INTO snapshot (id, journal_seq, epoch, record_versions, blob) VALUES (1, ?, ?, ?, ?)",
          s.journalSeq,
          s.epoch,
          s.recordVersions,
          s.blob,
        );
      });
    },

    commit(tx: StoreCommit) {
      return inTransaction(async () => {
        const state = await readState();
        let seq = state.journal_seq;

        const put = lastPerSlot(tx.put ?? []);
        // Each put takes the next seq, in array order (a slot written twice
        // in one commit keeps its last version and seq).
        const seqs = new Map<SealedRow, number>();
        for (const r of tx.put ?? []) seqs.set(r, ++seq);
        for (const part of chunks(put)) {
          await db.runAsync(
            `INSERT OR REPLACE INTO journal (slot, seq, epoch, hlc, blob) VALUES ${marks(part.length, 5)}`,
            ...part.flatMap((r) => [
              r.slot,
              seqs.get(r) ?? seq,
              r.epoch,
              r.hlc,
              r.blob,
            ]),
          );
        }

        for (const part of chunks(lastPerSlot(tx.outboxPut ?? []))) {
          // A new slot goes last; a slot already waiting keeps its place.
          const [top] = await db.getAllAsync<{ p: number }>(
            "SELECT COALESCE(MAX(position), 0) AS p FROM outbox",
          );
          let position = top?.p ?? 0;
          await db.runAsync(
            `INSERT INTO outbox (slot, position, epoch, hlc, blob) VALUES ${marks(part.length, 5)}
             ON CONFLICT (slot) DO UPDATE SET epoch = excluded.epoch, hlc = excluded.hlc, blob = excluded.blob`,
            ...part.flatMap((r) => [
              r.slot,
              ++position,
              r.epoch,
              r.hlc,
              r.blob,
            ]),
          );
        }

        for (const part of chunks(lastPerSlot(tx.quarantinePut ?? []))) {
          await db.runAsync(
            `INSERT OR REPLACE INTO quarantine (slot, epoch, hlc, blob, reason) VALUES ${marks(part.length, 5)}`,
            ...part.flatMap((r) => [r.slot, r.epoch, r.hlc, r.blob, r.reason]),
          );
        }

        // Puts first, then deletes (as the store reads a commit).
        for (const slot of tx.outboxDelete ?? []) {
          await db.runAsync("DELETE FROM outbox WHERE slot = ?", slot);
        }
        for (const slot of tx.quarantineDelete ?? []) {
          await db.runAsync("DELETE FROM quarantine WHERE slot = ?", slot);
        }

        const meta =
          tx.meta === undefined
            ? state.meta
            : JSON.stringify({
                ...(state.meta === null ? {} : JSON.parse(state.meta)),
                ...tx.meta,
              });
        await writeState({
          journal_seq: seq,
          cursor: tx.cursor ?? state.cursor,
          meta,
        });
      });
    },

    wipe() {
      return inTransaction(async () => {
        for (const table of TABLES) await db.runAsync(`DELETE FROM ${table}`);
      });
    },

    readPref(key) {
      return serial(async () => {
        const [row] = await db.getAllAsync<{ value: string }>(
          "SELECT value FROM prefs WHERE key = ?",
          key,
        );
        return row?.value ?? null;
      });
    },

    writePref(key, value) {
      return inTransaction(async () => {
        await db.runAsync(
          "INSERT OR REPLACE INTO prefs (key, value) VALUES (?, ?)",
          key,
          value,
        );
      });
    },

    outboxCount() {
      return serial(async () => {
        const [row] = await db.getAllAsync<{ n: number }>(
          "SELECT COUNT(*) AS n FROM outbox",
        );
        return row?.n ?? 0;
      });
    },

    readMeta() {
      return serial(async () => {
        const { meta } = await readState();
        return meta === null ? null : (JSON.parse(meta) as StoreMeta);
      });
    },

    hasData() {
      return serial(async () => {
        const [row] = await db.getAllAsync<{ n: number }>(
          `SELECT (SELECT COUNT(*) FROM journal) + (SELECT COUNT(*) FROM outbox)
             + (SELECT COUNT(*) FROM quarantine)
             + (SELECT COUNT(*) FROM state WHERE meta IS NOT NULL) AS n`,
        );
        return (row?.n ?? 0) > 0;
      });
    },

    moveAside(reason) {
      let name = "";
      return inTransaction(async () => {
        const [top] = await db.getAllAsync<{ n: number }>(
          "SELECT COALESCE(MAX(n), 0) AS n FROM asides",
        );
        const n = (top?.n ?? 0) + 1;
        name = `aside_${n}`;
        // The index keeps its name through a rename: dropped (not the rows),
        // so the new journal gets its own.
        await db.execAsync("DROP INDEX IF EXISTS journal_by_seq");
        for (const table of TABLES) {
          await db.execAsync(`ALTER TABLE ${table} RENAME TO ${name}_${table}`);
        }
        await db.execAsync(SCHEMA);
        await db.runAsync(
          "INSERT INTO asides (n, name, reason, moved_at) VALUES (?, ?, ?, ?)",
          n,
          name,
          reason,
          now().toISOString(),
        );
      }).then(() => name);
    },
  };
}
