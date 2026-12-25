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
//   runs after a typed confirmation. An aside is listed with its Pocket and
//   unsent count (`asides`), its outbox can be read (`readAsideOutbox`, the
//   plain export of what never reached the relay) and, once its key is back,
//   it becomes the store again (`restoreAside`). `settled_at`: no restore
//   screen waits for it any more; `restored_at`: it is the store again.
//
// Every write runs in one transaction, one after the other on the one
// connection (as sqlite-storage.ts: expo-sqlite's exclusive transaction
// opens a second connection, which never settled on Android); reads wait for
// the writes before them.
import type {
  Id,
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
  /**
   * expo-sqlite's synchronous read. The launch's reads use it when the
   * database has it: an async read is four native round trips (prepare,
   * run, rows, finalize), each waiting for the JS thread at a busy launch.
   */
  getAllSync?<T>(sql: string, ...params: StoreParam[]): T[];
};

/** `PRAGMA user_version` of the store's database. */
export const STORE_SCHEMA_VERSION = 2;

/**
 * Why a store was moved aside. `stopped`: a copy stopped when sync went off
 * with another home, set aside when the phone paired anew (never resumed).
 */
export type AsideReason = "key_missing" | "other_pocket" | "stopped";

/** A store moved aside, as listed. */
export type AsideInfo = {
  name: string;
  reason: AsideReason;
  movedAt: string;
  /** When no restore screen waited for it any more (a key opened a store), or null. */
  settledAt: string | null;
  /** When it became the store again, or null. */
  restoredAt: string | null;
  /** The Pocket its rows belong to (null once restored). */
  pocketId: Id | null;
  /** Its unsent rows (0 once restored). */
  outbox: number;
};

/** Committed with removal so a restart cannot open the emptied copy under
 * the previous settings. Only a Pocket id and epoch, never key material. */
export const SWITCH_PREF = "pendingStoreSwitch";

/** Set by `removeEverything` until its key has gone too: a launch in between removes it. */
export const REMOVED_PREF = "budgetRemoved";

/** A store replaced by the same records under another key. */
export type StoreSwitch = {
  /** `SWITCH_PREF`'s value: the key that opens what is written here. */
  target: string;
  /** Asides' unsent rows sealed again under the new key. */
  outboxes: ReadonlyMap<string, readonly SealedRow[]>;
  /** The new store (`seedCommit`), its unsent rows included. */
  seed?: StoreCommit;
  /** The same key at another epoch: the Pocket's prefs stay. */
  keepPrefs?: boolean;
};

/** A copy moved aside to make place for the store of the key coming next. */
export type AsideSwitch = Pick<StoreSwitch, "target" | "outboxes"> & {
  /** The copy's own unsent rows, sealed again under that key; null: kept as they are. */
  own: readonly SealedRow[] | null;
  /** The prefs that go with the copy. */
  forget: readonly string[];
};

export type SqliteAdapter = PersistenceAdapter & {
  /** Whether anything was ever written (rows, outbox, quarantine or meta). */
  hasData(): Promise<boolean>;
  /** A plain pref (the last known sync mode), or null. Kept by `wipe` and `moveAside`. */
  readPref(key: string): Promise<string | null>;
  writePref(key: string, value: string): Promise<void>;
  removePref(key: string): Promise<void>;
  /** How many rows wait in the outbox (the sync status's count). */
  outboxCount(): Promise<number>;
  /** The clocks of the outbox's rows (which record versions wait): the unsent changes' export. */
  outboxClocks(): Promise<string[]>;
  /** The stored meta alone (which Pocket the store belongs to), without the rows. */
  readMeta(): Promise<StoreMeta | null>;
  /**
   * Renames every table to `aside_<n>_<table>` and starts an empty store, in
   * one transaction; the name (`aside_<n>`). The rows are kept. `next`, in
   * the same transaction: the key the empty store is for (`SWITCH_PREF`),
   * so a kill leaves the copy as it was or the new store, never between.
   */
  moveAside(reason: AsideReason, next?: AsideSwitch): Promise<string>;
  /** Every store moved aside, newest first. */
  asides(): Promise<AsideInfo[]>;
  /** An aside's unsent rows, in their order (sealed: listed, or exported once opened). */
  readAsideOutbox(name: string): Promise<SealedRow[]>;
  /** Some of an aside's rows, of `epoch` first: whether a key opens it is tried on them. */
  sampleAside(name: string, epoch: number): Promise<SealedRow[]>;
  /**
   * Puts these rows in place of an aside's unsent ones, in this order, in
   * one transaction: a stopped copy's changes sealed again under the key
   * the phone moves to, so the plain export can still open them.
   */
  replaceAsideOutbox(name: string, rows: readonly SealedRow[]): Promise<void>;
  /**
   * Makes an aside the store again (its rows, outbox, cursor and meta), in
   * one transaction. Refused when the store has data or the aside is gone.
   */
  restoreAside(name: string): Promise<void>;
  /** Marks every aside as no longer waiting for a restore. */
  settleAsides(): Promise<void>;
  /**
   * This phone's whole budget, in one transaction: the store (rows, outbox,
   * quarantine, snapshot, cursor, meta), every aside and its tables, and the
   * prefs, `REMOVED_PREF` left in their place. Only after a sign-out or a
   * typed confirmation (the controller's `wipe`). `keepAsides`: all but the
   * copies set aside.
   */
  removeEverything(options?: { keepAsides?: boolean }): Promise<void>;
  /**
   * The store alone (rows, outbox, quarantine, snapshot, cursor, meta) and
   * the prefs, in one transaction; every aside and its tables stay. A key
   * move (`switchKey`) puts the new store's rows there in the same
   * transaction (`seed`): a kill leaves one store or the other, whole.
   */
  removeStore(change?: StoreSwitch): Promise<void>;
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
  moved_at TEXT NOT NULL,
  settled_at TEXT,
  restored_at TEXT
);
`;

/**
 * Version 1 → 2: an aside is settled or restored. Each column is added only
 * when missing, so an upgrade an older build left half-done still opens.
 */
const V2_ASIDE_COLUMNS = ["settled_at", "restored_at"] as const;

const ASIDE_NAME = /^aside_[0-9]+$/;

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
  /** A read at launch (the schema version, the state, the snapshot, the rows): synchronous when the database can. */
  const launchRead = <T>(
    sql: string,
    ...params: StoreParam[]
  ): Promise<T[]> => {
    if (!db.getAllSync) return db.getAllAsync<T>(sql, ...params);
    try {
      return Promise.resolve(db.getAllSync<T>(sql, ...params));
    } catch (error) {
      return Promise.reject(error);
    }
  };

  let ready: Promise<void> | null = null;
  const init = () => {
    // A launch only reads the version: the schema (and its write) runs on
    // a new database, or one an older app made.
    ready ??= (async () => {
      const [row] = await launchRead<{ user_version: number }>(
        "PRAGMA user_version",
      );
      if (row?.user_version === STORE_SCHEMA_VERSION) return;
      // A downgrade cannot interpret a future schema. In particular,
      // never stamp it as current or open it as a new, empty store.
      if (row && row.user_version > STORE_SCHEMA_VERSION)
        throw new Error("sqlite: unsupported store version");
      // One transaction: a kill leaves the old version, whole.
      await db.withTransactionAsync(async () => {
        await db.execAsync(SCHEMA);
        const columns = await db.getAllAsync<{ name: string }>(
          "PRAGMA table_info(asides)",
        );
        const have = new Set(columns.map((c) => c.name));
        for (const column of V2_ASIDE_COLUMNS) {
          if (!have.has(column)) {
            await db.execAsync(`ALTER TABLE asides ADD COLUMN ${column} TEXT`);
          }
        }
        await db.execAsync(`PRAGMA user_version = ${STORE_SCHEMA_VERSION}`);
      });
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

  /** The state row; `atLaunch` (outside a transaction), with the launch's read. */
  async function readState(atLaunch = false): Promise<StateCols> {
    const sql = "SELECT journal_seq, cursor, meta FROM state WHERE id = 1";
    const rows = atLaunch
      ? await launchRead<StateCols>(sql)
      : await db.getAllAsync<StateCols>(sql);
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

  /** The aside's row, or a throw (its name goes into table names). */
  async function asideRow(
    name: string,
  ): Promise<{ restored_at: string | null }> {
    if (!ASIDE_NAME.test(name)) throw new Error("store: not an aside");
    const [found] = await db.getAllAsync<{ restored_at: string | null }>(
      "SELECT restored_at FROM asides WHERE name = ?",
      name,
    );
    if (!found) throw new Error("store: no such aside");
    return found;
  }

  async function replaceOutbox(name: string, rows: readonly SealedRow[]) {
    await asideRow(name);
    await db.runAsync(`DELETE FROM ${name}_outbox`);
    let position = 0;
    for (const r of rows) {
      await db.runAsync(
        `INSERT INTO ${name}_outbox (slot, position, epoch, hlc, blob) VALUES ${marks(1, 5)}`,
        r.slot,
        ++position,
        r.epoch,
        r.hlc,
        r.blob,
      );
    }
  }

  async function liveHasData(): Promise<boolean> {
    const [row] = await db.getAllAsync<{ n: number }>(
      `SELECT (SELECT COUNT(*) FROM journal) + (SELECT COUNT(*) FROM outbox)
         + (SELECT COUNT(*) FROM quarantine)
         + (SELECT COUNT(*) FROM state WHERE meta IS NOT NULL) AS n`,
    );
    return (row?.n ?? 0) > 0;
  }

  /** One commit's rows and state, inside the caller's transaction. */
  async function applyCommit(tx: StoreCommit): Promise<void> {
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
        ...part.flatMap((r) => [r.slot, ++position, r.epoch, r.hlc, r.blob]),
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
  }

  const journalAfter = (seq: number) =>
    launchRead<RowCols>(
      "SELECT slot, epoch, hlc, blob FROM journal WHERE seq > ? ORDER BY seq",
      seq,
    ).then((rows) => rows.map(sealed));

  return {
    open() {
      return serial(async () => {
        const state = await readState(true);
        const snaps = await launchRead<{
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
          await launchRead<RowCols>(
            "SELECT slot, epoch, hlc, blob FROM outbox ORDER BY position",
          )
        ).map(sealed);
        const quarantine = (
          await launchRead<RowCols & { reason: QuarantineReason }>(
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
      return inTransaction(() => applyCommit(tx));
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

    removePref: (key) =>
      inTransaction(async () => {
        await db.runAsync("DELETE FROM prefs WHERE key = ?", key);
      }),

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

    outboxClocks() {
      return serial(async () => {
        const rows = await db.getAllAsync<{ hlc: string }>(
          "SELECT hlc FROM outbox ORDER BY position",
        );
        return rows.map((r) => r.hlc);
      });
    },

    readMeta() {
      return serial(async () => {
        const { meta } = await readState(true);
        return meta === null ? null : (JSON.parse(meta) as StoreMeta);
      });
    },

    hasData() {
      return serial(liveHasData);
    },

    moveAside(reason, next) {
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
        if (!next) return;
        if (next.own) await replaceOutbox(name, next.own);
        for (const [other, rows] of next.outboxes)
          await replaceOutbox(other, rows);
        for (const key of next.forget)
          await db.runAsync("DELETE FROM prefs WHERE key = ?", key);
        await db.runAsync(
          "INSERT OR REPLACE INTO prefs (key, value) VALUES (?, ?)",
          SWITCH_PREF,
          next.target,
        );
      }).then(() => name);
    },

    asides() {
      return serial(async () => {
        const rows = await db.getAllAsync<{
          name: string;
          reason: AsideReason;
          moved_at: string;
          settled_at: string | null;
          restored_at: string | null;
        }>(
          "SELECT name, reason, moved_at, settled_at, restored_at FROM asides ORDER BY n DESC",
        );
        const out: AsideInfo[] = [];
        for (const r of rows) {
          let pocketId: Id | null = null;
          let outbox = 0;
          if (r.restored_at === null && ASIDE_NAME.test(r.name)) {
            try {
              const [state] = await db.getAllAsync<{ meta: string | null }>(
                `SELECT meta FROM ${r.name}_state WHERE id = 1`,
              );
              if (state?.meta) {
                pocketId = (JSON.parse(state.meta) as StoreMeta).pocketId;
              }
            } catch {
              // Unreadable identity prevents restore, not counting unsent rows.
            }
            try {
              const [count] = await db.getAllAsync<{ n: number }>(
                `SELECT COUNT(*) AS n FROM ${r.name}_outbox`,
              );
              outbox = count?.n ?? 1;
            } catch {
              // As for the legacy queue, unknown requires typed confirmation.
              outbox = 1;
            }
          }
          out.push({
            name: r.name,
            reason: r.reason,
            movedAt: r.moved_at,
            settledAt: r.settled_at,
            restoredAt: r.restored_at,
            pocketId,
            outbox,
          });
        }
        return out;
      });
    },

    readAsideOutbox(name) {
      return serial(async () => {
        const found = await asideRow(name);
        if (found.restored_at !== null) return [];
        const rows = await db.getAllAsync<RowCols>(
          `SELECT slot, epoch, hlc, blob FROM ${name}_outbox ORDER BY position`,
        );
        return rows.map(sealed);
      });
    },

    sampleAside(name, epoch) {
      return serial(async () => {
        if ((await asideRow(name)).restored_at !== null) return [];
        const rows = await db.getAllAsync<RowCols>(
          `SELECT * FROM (SELECT slot, epoch, hlc, blob FROM ${name}_journal
           UNION ALL SELECT slot, epoch, hlc, blob FROM ${name}_outbox)
           ORDER BY epoch = ? DESC LIMIT 8`,
          epoch,
        );
        return rows.map(sealed);
      });
    },

    replaceAsideOutbox(name, rows) {
      return inTransaction(() => replaceOutbox(name, rows));
    },

    restoreAside(name) {
      return inTransaction(async () => {
        const found = await asideRow(name);
        if (found.restored_at !== null) {
          throw new Error("store: this aside was restored already");
        }
        if (await liveHasData()) {
          throw new Error("store: the store has data; move it aside first");
        }
        // The live tables are empty (checked above): dropped, and the
        // aside's tables take their names; the journal gets its index back.
        await db.execAsync("DROP INDEX IF EXISTS journal_by_seq");
        for (const table of TABLES) {
          await db.execAsync(`DROP TABLE ${table}`);
          await db.execAsync(`ALTER TABLE ${name}_${table} RENAME TO ${table}`);
        }
        await db.execAsync(SCHEMA);
        const at = now().toISOString();
        await db.runAsync(
          "UPDATE asides SET restored_at = ?, settled_at = COALESCE(settled_at, ?) WHERE name = ?",
          at,
          at,
          name,
        );
      });
    },

    removeEverything(options) {
      return inTransaction(async () => {
        const asides = options?.keepAsides
          ? []
          : await db.getAllAsync<{ name: string }>("SELECT name FROM asides");
        for (const { name } of asides) {
          if (!ASIDE_NAME.test(name)) continue;
          for (const table of TABLES) {
            await db.execAsync(`DROP TABLE IF EXISTS ${name}_${table}`);
          }
        }
        if (!options?.keepAsides) await db.runAsync("DELETE FROM asides");
        await db.runAsync("DELETE FROM prefs");
        await db.runAsync(
          "INSERT INTO prefs (key, value) VALUES (?, ?)",
          REMOVED_PREF,
          "1",
        );
        for (const table of TABLES) await db.runAsync(`DELETE FROM ${table}`);
      });
    },

    removeStore(change) {
      return inTransaction(async () => {
        if (!change?.keepPrefs) await db.runAsync("DELETE FROM prefs");
        if (change) {
          await db.runAsync(
            "INSERT OR REPLACE INTO prefs (key, value) VALUES (?, ?)",
            SWITCH_PREF,
            change.target,
          );
          for (const [name, rows] of change.outboxes)
            await replaceOutbox(name, rows);
        }
        for (const table of TABLES) await db.runAsync(`DELETE FROM ${table}`);
        if (change?.seed) await applyCommit(change.seed);
      });
    },

    settleAsides() {
      return inTransaction(async () => {
        await db.runAsync(
          "UPDATE asides SET settled_at = ? WHERE settled_at IS NULL",
          now().toISOString(),
        );
      });
    },
  };
}
