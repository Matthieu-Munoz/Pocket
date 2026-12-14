// The IndexedDB adapter (local-first plan, Task WS1): sealed rows only, one
// transaction per commit, the snapshot in its own store (Task S2's rules).
import {
  deriveKeys,
  hexToBytes,
  type Id,
  type IsoDate,
  LocalStore,
  type PersistenceAdapter,
  type QuarantinedRow,
  type SealedRow,
  type SealedSnapshot,
  webCryptoProvider,
} from "@pocket/shared";
import { CRYPTO_VECTORS } from "@pocket/shared/crypto/vectors";
import { exampleIds as X } from "@pocket/shared/fixtures/example-world";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { IndexedDbAdapter, storeDatabaseName } from "./adapter";
import { sealedWorld } from "./seed";

const provider = webCryptoProvider(globalThis.crypto);
const POCKET = CRYPTO_VECTORS.pocketId as Id;
const DEVICE = CRYPTO_VECTORS.deviceId as Id;

const row = (
  n: number,
  hlc = `000000000000${n}-0000-${DEVICE}`,
): SealedRow => ({
  slot: new Uint8Array(16).fill(n),
  epoch: 1,
  hlc,
  blob: new Uint8Array([n, n, n]),
});

const meta = {
  pocketId: POCKET,
  deviceId: DEVICE,
  epoch: 1,
  lastHlc: `0000000000000-0000-${DEVICE}`,
  clockOffsetMs: 0,
  lastPulledAt: null,
  tombstonesWipedOn: null,
};

function adapterOn(idb: IDBFactory) {
  return new IndexedDbAdapter(POCKET, {
    indexedDB: idb,
    keyRange: IDBKeyRange,
  });
}

describe("IndexedDbAdapter", () => {
  it("opens empty, then round trips journal, outbox, quarantine, cursor and meta", async () => {
    const idb = new IDBFactory();
    const a = adapterOn(idb);
    expect(await a.open()).toEqual({
      snapshot: null,
      rows: [],
      journalSeq: 0,
      outbox: [],
      quarantine: [],
      cursor: 0,
      meta: null,
    });
    const q: QuarantinedRow = { ...row(9), reason: "decrypt" };
    await a.commit({
      put: [row(1), row(2)],
      outboxPut: [row(1)],
      quarantinePut: [q],
      cursor: 7,
      meta,
    });
    a.close();

    const b = adapterOn(idb);
    const s = await b.open();
    expect(s.rows).toEqual([row(1), row(2)]);
    expect(s.rows[0]?.slot).toBeInstanceOf(Uint8Array);
    expect(s.journalSeq).toBe(2);
    expect(s.outbox).toEqual([row(1)]);
    expect(s.quarantine).toEqual([q]);
    expect(s.cursor).toBe(7);
    expect(s.meta).toEqual(meta);
    b.close();
  });

  it("keeps one journal row per slot: a put replaces it and takes the next seq", async () => {
    const a = adapterOn(new IDBFactory());
    await a.open();
    await a.commit({ put: [row(1), row(2), row(3)] });
    const newer = { ...row(2), hlc: `0000000000009-0000-${DEVICE}` };
    await a.commit({ put: [newer] });
    expect(await a.readJournal(0)).toEqual([row(1), row(3), newer]);
    expect(await a.readJournal(3)).toEqual([newer]);
    expect(await a.readJournal(4)).toEqual([]);
    expect((await a.open()).journalSeq).toBe(4);
    a.close();
  });

  it("coalesces the outbox per slot and deletes acknowledged slots", async () => {
    const a = adapterOn(new IDBFactory());
    await a.open();
    await a.commit({ outboxPut: [row(1), row(2)] });
    const newer = { ...row(1), hlc: `0000000000009-0000-${DEVICE}` };
    await a.commit({ outboxPut: [newer] });
    expect((await a.open()).outbox).toEqual([row(2), newer]);
    await a.commit({ outboxDelete: [row(2).slot] });
    expect((await a.open()).outbox).toEqual([newer]);
    await a.commit({ quarantinePut: [{ ...row(5), reason: "schema" }] });
    await a.commit({ quarantineDelete: [row(5).slot] });
    expect((await a.open()).quarantine).toEqual([]);
    a.close();
  });

  it("merges a partial meta into the stored one", async () => {
    const a = adapterOn(new IDBFactory());
    await a.open();
    await a.commit({ meta });
    await a.commit({ meta: { clockOffsetMs: 1200 } });
    expect((await a.open()).meta).toEqual({ ...meta, clockOffsetMs: 1200 });
    a.close();
  });

  it("commits atomically: a write failing mid-commit leaves the previous state", async () => {
    const idb = new IDBFactory();
    const a = adapterOn(idb);
    await a.open();
    await a.commit({ put: [row(1)], outboxPut: [row(1)], cursor: 3, meta });
    const before = await a.open();

    // A value IndexedDB can't store, after rows that it could: the whole
    // transaction is aborted.
    const broken = {
      ...row(8),
      blob: (() => 0) as unknown as Uint8Array,
      reason: "decrypt",
    } as QuarantinedRow;
    await expect(
      a.commit({
        put: [row(2)],
        outboxPut: [row(2)],
        quarantinePut: [broken],
        cursor: 9,
        meta: { clockOffsetMs: 5 },
      }),
    ).rejects.toThrow();
    expect(await a.open()).toEqual(before);

    // The seq didn't move: the next commit continues from the saved one.
    await a.commit({ put: [row(3)] });
    expect(await a.readJournal(1)).toEqual([row(3)]);
    a.close();
    const fresh = await adapterOn(idb).open();
    expect(fresh.journalSeq).toBe(2);
    expect(fresh.cursor).toBe(3);
  });

  it("keeps one snapshot, and open returns only the journal rows after it", async () => {
    const idb = new IDBFactory();
    const a = adapterOn(idb);
    await a.open();
    await a.commit({ put: [row(1), row(2)] });
    const snap: SealedSnapshot = {
      journalSeq: 2,
      epoch: 1,
      recordVersions: "v",
      blob: new Uint8Array([7]),
    };
    await a.writeSnapshot(snap);
    await a.writeSnapshot({ ...snap, blob: new Uint8Array([8]) });
    await a.commit({ put: [row(3)] });
    const s = await adapterOn(idb).open();
    expect(s.snapshot).toEqual({ ...snap, blob: new Uint8Array([8]) });
    expect(s.rows).toEqual([row(3)]);
    expect(s.journalSeq).toBe(3);
    a.close();
  });

  it("wipe deletes everything", async () => {
    const idb = new IDBFactory();
    const a = adapterOn(idb);
    await a.open();
    await a.commit({ put: [row(1)], outboxPut: [row(1)], cursor: 4, meta });
    await a.writeSnapshot({
      journalSeq: 1,
      epoch: 1,
      recordVersions: "v",
      blob: new Uint8Array([1]),
    });
    await a.wipe();
    expect(await adapterOn(idb).open()).toEqual({
      snapshot: null,
      rows: [],
      journalSeq: 0,
      outbox: [],
      quarantine: [],
      cursor: 0,
      meta: null,
    });
    a.close();
  });

  it("keeps each Pocket in its own database", () => {
    expect(storeDatabaseName(POCKET)).toBe(`pocket-store-${POCKET}`);
  });
});

// The store over the adapter: Task S2's open rules on IndexedDB.
describe("LocalStore on IndexedDB", () => {
  const today = "2026-12-13" as IsoDate;
  let ids = 0;
  const ctx = {
    pocketId: POCKET,
    deviceId: DEVICE,
    wallMs: () => Date.parse("2026-12-13T10:00:00.000Z"),
    today: () => today,
    newId: () =>
      `0193a5b2-7c00-7000-8000-${String(++ids).padStart(12, "0")}` as Id,
  };

  /** Counts the adapter's journal reads (a full read is the snapshot's fallback). */
  function spied(inner: PersistenceAdapter) {
    const reads: number[] = [];
    const adapter: PersistenceAdapter = {
      open: () => inner.open(),
      readJournal: (after) => {
        reads.push(after);
        return inner.readJournal(after);
      },
      writeSnapshot: (s) => inner.writeSnapshot(s),
      commit: (tx) => inner.commit(tx),
      wipe: () => inner.wipe(),
    };
    return { adapter, reads };
  }

  it("re-opens equal, from the snapshot plus only the newer journal rows", async () => {
    const idb = new IDBFactory();
    const keys = await deriveKeys(
      provider,
      hexToBytes(CRYPTO_VECTORS.dataKey),
      1,
    );
    const first = await LocalStore.open(adapterOn(idb), provider, keys, ctx);
    const world = await sealedWorld(provider, keys, POCKET);
    await first.applyPulled(world, world.length, { complete: true });
    const outcome = await first.run({
      type: "transaction.upsert",
      id: ctx.newId(),
      body: {
        type: "expense",
        amount: 1250,
        date: "2026-12-12" as IsoDate,
        accountId: X.accounts.compteCourant,
        lineId: X.lines.courses,
        tags: [],
      },
    });
    expect("error" in outcome).toBe(false);
    await first.settled();
    first.close();

    const { adapter, reads } = spied(adapterOn(idb));
    const again = await LocalStore.open(adapter, provider, keys, ctx);
    expect(reads).toEqual([]);
    for (const kind of [
      "transaction",
      "line",
      "account",
      "settings",
    ] as const) {
      expect(again.state.records(kind)).toEqual(first.state.records(kind));
    }
    expect(again.cursor).toBe(world.length);
    expect(again.meta.lastHlc).toBe(first.meta.lastHlc);
    again.close();
  });

  it("falls back to the whole journal when the snapshot fails its tag, with the same state", async () => {
    const idb = new IDBFactory();
    const keys = await deriveKeys(
      provider,
      hexToBytes(CRYPTO_VECTORS.dataKey),
      1,
    );
    const first = await LocalStore.open(adapterOn(idb), provider, keys, ctx);
    const world = await sealedWorld(provider, keys, POCKET);
    await first.applyPulled(world, world.length, { complete: true });
    first.close();

    const raw = adapterOn(idb);
    const stored = await raw.open();
    const snapshot = stored.snapshot as SealedSnapshot;
    const blob = snapshot.blob.slice();
    blob[blob.length - 1] = (blob[blob.length - 1] ?? 0) ^ 1;
    await raw.writeSnapshot({ ...snapshot, blob });

    const { adapter, reads } = spied(adapterOn(idb));
    const again = await LocalStore.open(adapter, provider, keys, ctx);
    expect(reads).toEqual([0]);
    expect(again.state.records("transaction")).toEqual(
      first.state.records("transaction"),
    );
    // A new snapshot is written after the open (at the idle or, here, the
    // background): the next open reads no journal.
    await again.background();
    const third = spied(adapterOn(idb));
    await LocalStore.open(third.adapter, provider, keys, ctx);
    expect(third.reads).toEqual([]);
    again.close();
  });
});
