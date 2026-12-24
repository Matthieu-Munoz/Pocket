// The browser's `PersistenceAdapter` (local-first plan, Task WS1; design
// §5.1, spike 2): sealed rows in IndexedDB, one database per Pocket. It only
// stores what the store hands it, never plaintext; every commit is one
// IndexedDB transaction, so a failure leaves the previous state whole.
//
//   journal     slot hex → { seq, row }, indexed by seq: one row per slot
//   outbox      slot hex → { n, row }: one unsent version per slot, in write order
//   quarantine  slot hex → QuarantinedRow
//   state       "meta", "cursor", "journalSeq", "outboxN", "key"
//   snapshot    "snapshot" → SealedSnapshot (one row)
//
// Only the leader tab writes (tabs.ts), so the counters are kept in memory
// after `open` and saved in each commit.
import type {
  Id,
  PersistenceAdapter,
  QuarantinedRow,
  SealedRow,
  SealedSnapshot,
  StoreCommit,
  StoredState,
  StoreMeta,
  StoreSeed,
} from "@pocket/shared";
import { seedCommit } from "@pocket/shared";
import {
  defaultIndexedDb,
  deleteDatabase,
  hexOf,
  openDatabase,
  openExisting,
  requestResult,
  writeTransaction,
} from "./idb";

const JOURNAL = "journal";
const OUTBOX = "outbox";
const QUARANTINE = "quarantine";
const STATE = "state";
const SNAPSHOT = "snapshot";
const BY_SEQ = "seq";
/** The verifier of the key the store is under (`keyVerifier`: it opens and proves nothing). */
const KEY_MARK = "key";
const ROWS = [JOURNAL, OUTBOX, QUARANTINE, STATE];
const ALL = [...ROWS, SNAPSHOT];

import { storeDatabaseName } from "./store-info";

export { storeDatabaseName } from "./store-info";

type JournalEntry = { seq: number; row: SealedRow };
type OutboxEntry = { n: number; row: SealedRow };
type Counters = {
  journalSeq: number;
  outboxN: number;
  cursor: number;
  meta: StoreMeta | null;
};

export type IndexedDbAdapterOptions = {
  indexedDB?: IDBFactory;
  keyRange?: typeof IDBKeyRange;
};

// Rows come back from IndexedDB as they went in; only the fields a row has.
const sealed = (r: SealedRow): SealedRow => ({
  slot: r.slot,
  epoch: r.epoch,
  hlc: r.hlc,
  blob: r.blob,
});

export class IndexedDbAdapter implements PersistenceAdapter {
  private readonly pocketId: Id;
  private readonly idb: IDBFactory;
  private readonly keyRange: typeof IDBKeyRange;
  private db: Promise<IDBDatabase> | null = null;
  private counters: Counters | null = null;

  constructor(pocketId: Id, options: IndexedDbAdapterOptions = {}) {
    this.pocketId = pocketId;
    this.idb = options.indexedDB ?? defaultIndexedDb();
    this.keyRange =
      options.keyRange ??
      (globalThis as { IDBKeyRange?: typeof IDBKeyRange }).IDBKeyRange ??
      (this.idb as unknown as { IDBKeyRange?: typeof IDBKeyRange })
        .IDBKeyRange ??
      missingKeyRange();
  }

  async open(): Promise<StoredState> {
    const db = await this.database();
    const tx = db.transaction(ALL, "readonly");
    const state = tx.objectStore(STATE);
    const [snapshot, journalSeq, outboxN, cursor, meta, outbox, quarantine] =
      await Promise.all([
        requestResult(tx.objectStore(SNAPSHOT).get(SNAPSHOT)),
        requestResult(state.get("journalSeq")),
        requestResult(state.get("outboxN")),
        requestResult(state.get("cursor")),
        requestResult(state.get("meta")),
        requestResult(tx.objectStore(OUTBOX).getAll()),
        requestResult(tx.objectStore(QUARANTINE).getAll()),
      ]);
    const snap = (snapshot as SealedSnapshot | undefined) ?? null;
    // Its own transaction: the bound depends on the snapshot just read.
    const rows = await this.readJournal(snap?.journalSeq ?? 0);
    this.counters = {
      journalSeq: (journalSeq as number | undefined) ?? 0,
      outboxN: (outboxN as number | undefined) ?? 0,
      cursor: (cursor as number | undefined) ?? 0,
      meta: (meta as StoreMeta | undefined) ?? null,
    };
    return {
      snapshot: snap,
      rows,
      journalSeq: this.counters.journalSeq,
      outbox: (outbox as OutboxEntry[])
        .sort((a, b) => a.n - b.n)
        .map((e) => sealed(e.row)),
      quarantine: (quarantine as QuarantinedRow[]).map((q) => ({
        ...sealed(q),
        reason: q.reason,
      })),
      cursor: this.counters.cursor,
      meta: this.counters.meta && { ...this.counters.meta },
    };
  }

  async readJournal(afterSeq: number): Promise<SealedRow[]> {
    const db = await this.database();
    const index = db
      .transaction([JOURNAL], "readonly")
      .objectStore(JOURNAL)
      .index(BY_SEQ);
    const entries = (await requestResult(
      index.getAll(this.keyRange.lowerBound(afterSeq, true)),
    )) as JournalEntry[];
    return entries.map((e) => sealed(e.row));
  }

  async writeSnapshot(snapshot: SealedSnapshot): Promise<void> {
    const db = await this.database();
    await writeTransaction(db, [SNAPSHOT], (tx) => {
      tx.objectStore(SNAPSHOT).put(snapshot, SNAPSHOT);
    });
  }

  async commit(commit: StoreCommit): Promise<void> {
    const db = await this.database();
    const now = this.counters ?? (await this.loadCounters(db));
    const next: Counters = {
      journalSeq: now.journalSeq + (commit.put?.length ?? 0),
      outboxN: now.outboxN + (commit.outboxPut?.length ?? 0),
      cursor: commit.cursor ?? now.cursor,
      meta: commit.meta
        ? ({ ...(now.meta ?? {}), ...commit.meta } as StoreMeta)
        : now.meta,
    };
    await writeTransaction(db, ROWS, (tx) => {
      const journal = tx.objectStore(JOURNAL);
      const outbox = tx.objectStore(OUTBOX);
      const quarantine = tx.objectStore(QUARANTINE);
      const state = tx.objectStore(STATE);
      let seq = now.journalSeq;
      for (const row of commit.put ?? []) {
        const entry: JournalEntry = { seq: ++seq, row: sealed(row) };
        journal.put(entry, hexOf(row.slot));
      }
      let n = now.outboxN;
      for (const row of commit.outboxPut ?? []) {
        const entry: OutboxEntry = { n: ++n, row: sealed(row) };
        outbox.put(entry, hexOf(row.slot));
      }
      for (const slot of commit.outboxDelete ?? []) outbox.delete(hexOf(slot));
      for (const q of commit.quarantinePut ?? []) {
        quarantine.put({ ...sealed(q), reason: q.reason }, hexOf(q.slot));
      }
      for (const slot of commit.quarantineDelete ?? []) {
        quarantine.delete(hexOf(slot));
      }
      if (commit.put?.length) state.put(next.journalSeq, "journalSeq");
      if (commit.outboxPut?.length) state.put(next.outboxN, "outboxN");
      if (commit.cursor !== undefined) state.put(next.cursor, "cursor");
      if (commit.meta) state.put(next.meta, "meta");
    });
    this.counters = next;
  }

  /**
   * The store starts again under another key: everything it held goes and
   * `seed`'s rows, its outbox and its rows kept aside included, land in one
   * transaction, with the mark of the key that opens them (`keyMark`). Killed
   * at any point, the browser holds one store or the other, whole.
   */
  async replace(seed: StoreSeed, keyMark: string): Promise<void> {
    const db = await this.database();
    const now = this.counters ?? (await this.loadCounters(db));
    const start = seedCommit(seed);
    const next: Counters = {
      journalSeq: start.put.length,
      // Never back: a sign-out confirmed for the old rows covers none of these.
      outboxN: now.outboxN + start.outboxPut.length,
      cursor: start.cursor,
      meta: { ...start.meta } as StoreMeta,
    };
    await writeTransaction(db, ALL, (tx) => {
      for (const name of ALL) tx.objectStore(name).clear();
      start.put.forEach((row, i) => {
        const entry: JournalEntry = { seq: i + 1, row: sealed(row) };
        tx.objectStore(JOURNAL).put(entry, hexOf(row.slot));
      });
      start.outboxPut.forEach((row, i) => {
        const entry: OutboxEntry = { n: now.outboxN + i + 1, row: sealed(row) };
        tx.objectStore(OUTBOX).put(entry, hexOf(row.slot));
      });
      for (const q of start.quarantinePut) {
        tx.objectStore(QUARANTINE).put(
          { ...sealed(q), reason: q.reason },
          hexOf(q.slot),
        );
      }
      const state = tx.objectStore(STATE);
      state.put(next.journalSeq, "journalSeq");
      state.put(next.outboxN, "outboxN");
      state.put(next.cursor, "cursor");
      state.put(next.meta, "meta");
      state.put(keyMark, KEY_MARK);
    });
    this.counters = next;
  }

  /** Notes which key this store is under, when it isn't noted yet. */
  async markKey(keyMark: string): Promise<void> {
    const db = await this.database();
    const now = await requestResult(
      db.transaction([STATE], "readonly").objectStore(STATE).get(KEY_MARK),
    );
    if (now === keyMark) return;
    await writeTransaction(db, [STATE], (tx) => {
      tx.objectStore(STATE).put(keyMark, KEY_MARK);
    });
  }

  async wipe(): Promise<void> {
    const db = await this.database();
    await writeTransaction(db, ALL, (tx) => {
      for (const name of ALL) tx.objectStore(name).clear();
    });
    this.counters = { journalSeq: 0, outboxN: 0, cursor: 0, meta: null };
  }

  /** Closes the connection (a tab handing over, tests). */
  close(): void {
    const db = this.db;
    this.db = null;
    this.counters = null;
    db?.then((d) => d.close()).catch(() => undefined);
  }

  /** Deletes this Pocket's database: only after `wipe`'s typed confirmation. */
  async destroy(): Promise<void> {
    this.close();
    await deleteDatabase(this.idb, storeDatabaseName(this.pocketId));
  }

  private database(): Promise<IDBDatabase> {
    this.db ??= openDatabase(
      this.idb,
      storeDatabaseName(this.pocketId),
      1,
      (db) => {
        const journal = db.createObjectStore(JOURNAL);
        journal.createIndex(BY_SEQ, "seq", { unique: true });
        db.createObjectStore(OUTBOX);
        db.createObjectStore(QUARANTINE);
        db.createObjectStore(STATE);
        db.createObjectStore(SNAPSHOT);
      },
    );
    return this.db;
  }

  private async loadCounters(db: IDBDatabase): Promise<Counters> {
    const tx = db.transaction([STATE], "readonly");
    const state = tx.objectStore(STATE);
    const [journalSeq, outboxN, cursor, meta] = await Promise.all([
      requestResult(state.get("journalSeq")),
      requestResult(state.get("outboxN")),
      requestResult(state.get("cursor")),
      requestResult(state.get("meta")),
    ]);
    this.counters = {
      journalSeq: (journalSeq as number | undefined) ?? 0,
      outboxN: (outboxN as number | undefined) ?? 0,
      cursor: (cursor as number | undefined) ?? 0,
      meta: (meta as StoreMeta | undefined) ?? null,
    };
    return this.counters;
  }
}

/**
 * What this browser holds of a Pocket's store: `none`, or the mark of the key
 * it is under (null: from before stores were marked) and that key's epoch.
 */
export async function storedKeyMark(
  pocketId: Id,
  idb: IDBFactory = defaultIndexedDb(),
): Promise<{ mark: string | null; epoch: number } | "none"> {
  const db = await openExisting(idb, storeDatabaseName(pocketId));
  if (!db) return "none";
  try {
    if (!db.objectStoreNames.contains(STATE)) return { mark: null, epoch: 0 };
    const state = db.transaction([STATE], "readonly").objectStore(STATE);
    const [mark, meta] = await Promise.all([
      requestResult(state.get(KEY_MARK)),
      requestResult(state.get("meta")),
    ]);
    return {
      mark: (mark as string | undefined) ?? null,
      epoch: (meta as StoreMeta | undefined)?.epoch ?? 0,
    };
  } finally {
    db.close();
  }
}

function missingKeyRange(): never {
  throw new Error("local store: IDBKeyRange is unavailable");
}
