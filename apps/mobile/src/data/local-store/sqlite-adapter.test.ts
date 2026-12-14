import { DatabaseSync } from "node:sqlite";
import { LocalStore, type SealedRow, type StoreMeta } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { createSqliteAdapter, STORE_SCHEMA_VERSION } from "./sqlite-adapter";
import {
  provider,
  row,
  TEST_DEVICE_ID,
  TEST_POCKET_ID,
  testDb,
  testKeys,
} from "./test-support";

const meta: StoreMeta = {
  pocketId: TEST_POCKET_ID,
  deviceId: TEST_DEVICE_ID,
  epoch: 1,
  lastHlc: `0000000000000-0000-${TEST_DEVICE_ID}`,
  clockOffsetMs: 0,
  lastPulledAt: null,
  tombstonesWipedOn: null,
};

const same = (a: SealedRow[], b: SealedRow[]) =>
  expect(a.map(plain)).toEqual(b.map(plain));
const plain = (r: SealedRow) => ({
  slot: [...r.slot],
  epoch: r.epoch,
  hlc: r.hlc,
  blob: [...r.blob],
});

describe("the expo-sqlite adapter", () => {
  it("opens an empty store", async () => {
    const adapter = createSqliteAdapter(testDb());
    const stored = await adapter.open();
    expect(stored).toEqual({
      snapshot: null,
      rows: [],
      journalSeq: 0,
      outbox: [],
      quarantine: [],
      cursor: 0,
      meta: null,
    });
    expect(await adapter.hasData()).toBe(false);
  });

  it("sets the schema version", async () => {
    const db = testDb();
    await createSqliteAdapter(db).open();
    const [v] = await db.getAllAsync<{ user_version: number }>(
      "PRAGMA user_version",
    );
    expect(v?.user_version).toBe(STORE_SCHEMA_VERSION);
  });

  it("round trips sealed rows, the cursor and the meta", async () => {
    const db = testDb();
    const adapter = createSqliteAdapter(db);
    const [a, b, c] = [row(1), row(2), row(3)];
    await adapter.commit({
      put: [a, b, c],
      outboxPut: [a, b],
      quarantinePut: [{ ...c, reason: "version" }],
      cursor: 42,
      meta,
    });
    // A second adapter over the same file reads what the first wrote.
    const stored = await createSqliteAdapter(db).open();
    same(stored.rows, [a, b, c]);
    same(stored.outbox, [a, b]);
    same(stored.quarantine, [c]);
    expect(stored.quarantine[0]?.reason).toBe("version");
    expect(stored.cursor).toBe(42);
    expect(stored.journalSeq).toBe(3);
    expect(stored.meta).toEqual(meta);
    expect(await adapter.hasData()).toBe(true);
  });

  it("keeps one journal row per slot and gives a put the next seq", async () => {
    const adapter = createSqliteAdapter(testDb());
    const [a, b] = [row(1), row(2)];
    await adapter.commit({ put: [a, b] });
    const a2 = { ...row(1, 1_765_000_009_000), blob: new Uint8Array([9, 9]) };
    await adapter.commit({ put: [a2] });
    const stored = await adapter.open();
    expect(stored.journalSeq).toBe(3);
    same(stored.rows, [b, a2]);
    same(await adapter.readJournal(2), [a2]);
    same(await adapter.readJournal(0), [b, a2]);
  });

  it("coalesces the outbox per slot, keeping the first one's place", async () => {
    const adapter = createSqliteAdapter(testDb());
    const [a, b, c] = [row(1), row(2), row(3)];
    await adapter.commit({ outboxPut: [a, b] });
    const a2 = row(1, 1_765_000_009_000);
    await adapter.commit({ outboxPut: [c, a2] });
    same((await adapter.open()).outbox, [a2, b, c]);
    expect(await adapter.outboxCount()).toBe(3);
    await adapter.commit({ outboxDelete: [b.slot], quarantineDelete: [] });
    same((await adapter.open()).outbox, [a2, c]);
  });

  it("merges a partial meta into the stored one", async () => {
    const adapter = createSqliteAdapter(testDb());
    await adapter.commit({ meta });
    await adapter.commit({ meta: { clockOffsetMs: 1234 } });
    expect((await adapter.open()).meta).toEqual({
      ...meta,
      clockOffsetMs: 1234,
    });
  });

  it("keeps the snapshot in its own table, one row, and serves the journal after it", async () => {
    const db = testDb();
    const adapter = createSqliteAdapter(db);
    const [a, b, c] = [row(1), row(2), row(3)];
    await adapter.commit({ put: [a, b] });
    await adapter.writeSnapshot({
      journalSeq: 2,
      epoch: 1,
      recordVersions: "v1",
      blob: new Uint8Array([1, 2, 3]),
    });
    await adapter.writeSnapshot({
      journalSeq: 2,
      epoch: 1,
      recordVersions: "v2",
      blob: new Uint8Array([4, 5]),
    });
    await adapter.commit({ put: [c] });
    const stored = await adapter.open();
    expect(stored.snapshot).toEqual({
      journalSeq: 2,
      epoch: 1,
      recordVersions: "v2",
      blob: new Uint8Array([4, 5]),
    });
    same(stored.rows, [c]);
    const [n] = await db.getAllAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM snapshot",
    );
    expect(n?.n).toBe(1);
  });

  it("commits atomically: a throw mid-commit leaves the previous state", async () => {
    const db = testDb();
    const adapter = createSqliteAdapter(db);
    const [a, b, c] = [row(1), row(2), row(3)];
    await adapter.commit({ put: [a], outboxPut: [a], cursor: 5, meta });
    const before = await adapter.open();

    // The journal's insert lands, then the outbox's throws.
    db.failRun(1);
    await expect(
      adapter.commit({
        put: [b, c],
        outboxPut: [b, c],
        outboxDelete: [a.slot],
        quarantinePut: [{ ...c, reason: "decrypt" }],
        cursor: 9,
        meta: { clockOffsetMs: 77 },
      }),
    ).rejects.toThrow("disk");

    expect(await adapter.open()).toEqual(before);
    // The adapter still works after a failed commit.
    await adapter.commit({ put: [b] });
    expect((await adapter.open()).journalSeq).toBe(2);
  });

  it("runs writes one at a time, in order", async () => {
    const adapter = createSqliteAdapter(testDb());
    const writes = [1, 2, 3, 4].map((n) =>
      adapter.commit({ put: [row(n)], cursor: n }),
    );
    await Promise.all(writes);
    const stored = await adapter.open();
    expect(stored.cursor).toBe(4);
    expect(stored.rows.map((r) => r.slot[15])).toEqual([1, 2, 3, 4]);
  });

  it("keeps plain prefs apart from the store", async () => {
    const adapter = createSqliteAdapter(testDb());
    expect(await adapter.readPref("syncMode")).toBeNull();
    await adapter.writePref("syncMode", "local");
    await adapter.writePref("syncMode", "cloud");
    expect(await adapter.readPref("syncMode")).toBe("cloud");
    expect(await adapter.hasData()).toBe(false);
  });

  it("wipe deletes everything", async () => {
    const adapter = createSqliteAdapter(testDb());
    await adapter.commit({ put: [row(1)], outboxPut: [row(1)], meta });
    await adapter.writeSnapshot({
      journalSeq: 1,
      epoch: 1,
      recordVersions: "v",
      blob: new Uint8Array([1]),
    });
    await adapter.wipe();
    expect(await adapter.open()).toEqual({
      snapshot: null,
      rows: [],
      journalSeq: 0,
      outbox: [],
      quarantine: [],
      cursor: 0,
      meta: null,
    });
  });

  it("moves a store aside, never deleting it, and starts empty", async () => {
    const db = testDb();
    const adapter = createSqliteAdapter(db);
    await adapter.commit({ put: [row(1), row(2)], outboxPut: [row(2)], meta });
    const aside = await adapter.moveAside("key_missing");
    expect(aside).toBe("aside_1");
    expect(await adapter.hasData()).toBe(false);
    expect((await adapter.open()).rows).toEqual([]);

    const kept = await db.getAllAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM aside_1_journal",
    );
    expect(kept[0]?.n).toBe(2);
    const outbox = await db.getAllAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM aside_1_outbox",
    );
    expect(outbox[0]?.n).toBe(1);
    const asides = await db.getAllAsync<{ name: string; reason: string }>(
      "SELECT name, reason FROM asides",
    );
    expect(asides).toEqual([{ name: "aside_1", reason: "key_missing" }]);

    // The fresh store works, and a second move gets its own name.
    await adapter.commit({ put: [row(3)], meta });
    expect(await adapter.moveAside("other_pocket")).toBe("aside_2");
  });

  it("carries the shared store: write, close, reopen from the snapshot and the journal", async () => {
    const raw = new DatabaseSync(":memory:");
    const keys = await testKeys();
    let ms = 1_765_000_000_000;
    let n = 0;
    const ctx = {
      pocketId: TEST_POCKET_ID,
      deviceId: TEST_DEVICE_ID,
      wallMs: () => ms++,
      today: () => "2026-12-13" as never,
      newId: () =>
        `01939a00-0000-7000-8000-${(++n).toString(16).padStart(12, "0")}` as never,
    };
    const first = await LocalStore.open(
      createSqliteAdapter(testDb(raw)),
      provider,
      keys,
      ctx,
    );
    const made = await first.run({
      type: "account.create",
      body: {
        name: "Compte courant",
        kind: "current",
        startingBalance: 12_345,
        startingDate: "2026-12-01",
        sortOrder: 0,
      },
    });
    expect("error" in made).toBe(false);
    await first.background();
    await first.run({
      type: "account.create",
      body: {
        name: "Livret A",
        kind: "savings",
        startingBalance: 600_000,
        startingDate: "2026-12-01",
        sortOrder: 1,
      },
    });
    first.close();

    const adapter = createSqliteAdapter(testDb(raw));
    const reopened = await LocalStore.open(adapter, provider, keys, ctx);
    expect(reopened.state.all("account").map((a) => a.name)).toEqual(
      first.state.all("account").map((a) => a.name),
    );
    expect(reopened.pending(10).map((r) => r.hlc)).toEqual(
      first.pending(10).map((r) => r.hlc),
    );
    reopened.close();
  });
});
