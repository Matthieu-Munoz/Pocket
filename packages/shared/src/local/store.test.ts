import { afterEach, describe, expect, it, vi } from "vitest";
import { ERROR_MESSAGES } from "../api/errors";
import { exportJsonSchema } from "../api/export";
import { bytesToBase64url } from "../crypto/bytes";
import { deriveKeys, openRecord, sealRecord, slotOf } from "../crypto/envelope";
import type { CryptoProvider, PocketKeys } from "../crypto/types";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import type { Id, IsoDate } from "../domain/primitives";
import { exampleWorld as W, exampleIds as X } from "../fixtures/example-world";
import seedExport from "../views/fixtures/export.json";
import { idFor } from "./ids";
import { PullSession } from "./pull";
import { RECORD_VERSION } from "./records";
import { openSnapshot } from "./snapshot";
import {
  CAUGHT_UP_MS,
  LocalStore,
  MAX_CLOCK_AHEAD_MS,
  type StoreContext,
} from "./store";
import {
  bytes,
  expense,
  MemoryAdapter,
  sealedRow,
  TEST_POCKET_ID,
  testProvider,
  toHex,
} from "./test-support";
import { type LocalRecord, RECORD_KINDS, type SealedRow } from "./types";
import { pushSealed } from "./upload";

vi.mock("../commands/run", async (importOriginal) =>
  (await import("./test-support")).withTestRules(await importOriginal()),
);

/** The mocked envelope: the crypto lane's functions, or the fallback until they land. */
const env = { slotOf, sealRecord };

const DEVICE = V.deviceId as Id;
const OTHER = "0193a5b2-7c00-7000-8000-0000000000e2" as Id;
const T = Date.parse("2026-12-12T09:00:00.000Z");
const DAY = 86_400_000;
const LOCAL_ONLY = { localOnly: true } as const;
const TX = "0193a5b2-7c00-7000-8000-00000000f001" as Id;
const TX2 = "0193a5b2-7c00-7000-8000-00000000f002" as Id;
const txIds = Array.from(
  { length: 9 },
  (_, i) =>
    `0193a5b2-7c00-7000-8000-00000000f1${i.toString(16).padStart(2, "0")}` as Id,
);

let wall = T;
let today = "2026-12-12" as IsoDate;
let stores: LocalStore[] = [];

afterEach(() => {
  for (const s of stores) s.close();
  stores = [];
  wall = T;
  today = "2026-12-12" as IsoDate;
  vi.useRealTimers();
});

function ctxFor(deviceId: Id, pocketId: Id = TEST_POCKET_ID): StoreContext {
  let n = 0;
  return {
    pocketId,
    deviceId,
    wallMs: () => wall,
    today: () => today,
    newId: () =>
      `0193a5b2-7c00-7000-8000-${deviceId.slice(-4)}${(++n).toString(16).padStart(8, "0")}` as Id,
  };
}

async function keysOf(p: CryptoProvider): Promise<PocketKeys> {
  return deriveKeys(p, bytes(V.dataKey), V.epoch);
}

async function open(
  adapter: MemoryAdapter,
  p: CryptoProvider,
  keys: PocketKeys,
  deviceId: Id = DEVICE,
): Promise<LocalStore> {
  const store = await LocalStore.open(adapter, p, keys, ctxFor(deviceId));
  stores.push(store);
  return store;
}

async function setup(deviceId: Id = DEVICE) {
  const p = testProvider();
  const keys = await keysOf(p);
  const adapter = new MemoryAdapter();
  const store = await open(adapter, p, keys, deviceId);
  return { p, keys, adapter, store };
}

/** Every record, every kind, tombstones included. */
const dump = (store: LocalStore) =>
  RECORD_KINDS.flatMap((k) => store.state.records(k));
const hexes = (rows: readonly SealedRow[]) =>
  rows.map((r) => `${toHex(r.slot)}@${r.hlc}`);

const coursesDimanche = W.transactions.find(
  (t) => t.id === X.transactions.coursesDimanche,
);
if (!coursesDimanche) throw new Error("no transaction");

/** A transaction record as another device would have written it. */
function txRecord(
  id: Id,
  amount: number,
  hlc: string,
  patch: Partial<LocalRecord<"transaction">> = {},
): LocalRecord<"transaction"> {
  return {
    kind: "transaction",
    id,
    v: RECORD_VERSION.transaction,
    hlc,
    deletedAt: null,
    data: { ...coursesDimanche, id, amount, tags: [], deletedAt: null },
    ...patch,
  } as LocalRecord<"transaction">;
}
const otherHlc = (ms: number, counter = 0) =>
  `${ms}-${counter.toString(16).padStart(4, "0")}-${OTHER}`;

describe("LocalStore", () => {
  it("S2: a command's writes are applied atomically, stamped, sealed and put in the outbox", async () => {
    const { p, keys, adapter, store } = await setup();
    const notes: unknown[] = [];
    store.subscribe((n) => notes.push(n));

    const out = await store.run(expense(TX, 1290, { tags: ["Courses"] }));
    expect("error" in out).toBe(false);
    const tx = store.state.record("transaction", TX);
    const tagId = idFor("tag", ["courses"]);
    expect(tx?.hlc).toBe(`${T}-0000-${DEVICE}`);
    expect(tx?.data?.amount).toBe(1290);
    expect(tx?.data?.tags).toEqual([tagId]);
    expect(store.state.get("tag", tagId)?.name).toBe("Courses");
    expect(store.state.record("tag", tagId)?.hlc).toBe(tx?.hlc);
    expect(notes).toEqual([[]]);

    // One commit: journal, outbox and the clock together.
    const commit = adapter.commits.at(-1);
    expect(commit?.put).toHaveLength(2);
    expect(hexes(commit?.outboxPut ?? [])).toEqual(hexes(commit?.put ?? []));
    expect(commit?.meta?.lastHlc).toBe(tx?.hlc);

    // Sealed: each row opens to its record, in its own slot.
    const rows = store.pending(10);
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.epoch).toBe(V.epoch);
      const record = (await openRecord(
        p,
        keys,
        { pocketId: TEST_POCKET_ID, slot: row.slot, hlc: row.hlc },
        row.blob,
      )) as LocalRecord;
      expect(store.state.record(record.kind, record.id)).toEqual(record);
      expect(toHex(row.slot)).toBe(
        toHex(await slotOf(p, keys, record.kind, record.id)),
      );
    }

    // A failed commit leaves nothing behind, in memory or on disk.
    adapter.failCommits = 1;
    await expect(store.run(expense(TX2, 500))).rejects.toThrow();
    expect(store.state.record("transaction", TX2)).toBeNull();
    expect(store.pending(10)).toHaveLength(2);
    expect(adapter.journal.size).toBe(2);
    expect(notes).toHaveLength(1);
    await store.run(expense(TX2, 500));
    expect(store.state.get("transaction", TX2)?.amount).toBe(500);

    // A refused command writes nothing.
    const commits = adapter.commits.length;
    expect(
      await store.run({ type: "transaction.delete", id: txIds[0] as Id }),
    ).toEqual({ error: "not_found", message: ERROR_MESSAGES.not_found });
    expect(adapter.commits).toHaveLength(commits);
  });

  it("checks admission after the preceding commit and refuses without writing or notifying", async () => {
    const { store } = await setup();
    const emitted = vi.fn();
    const counted = vi.fn();
    store.subscribe(emitted);
    const refusal = { error: "conflict", message: "stale" } as const;
    const ahead = store.run(expense(TX, 100));
    const mine = store.run(expense(TX2, 200), {
      beforeRun: () => (store.outboxCount ? refusal : undefined),
      beforeEmit: counted,
    });
    expect(await ahead).toHaveProperty("result");
    expect(await mine).toEqual(refusal);
    expect(store.outboxCount).toBe(1);
    expect(store.state.get("transaction", TX2)).toBeFalsy();
    expect(emitted).toHaveBeenCalledTimes(1);
    expect(counted).not.toHaveBeenCalled();
  });

  it("S2: beforeEmit runs just before its own command's change is told, not before one queued ahead", async () => {
    const { store } = await setup();
    const log: string[] = [];
    store.subscribe(() => log.push("emit"));
    const ahead = store.run(expense(TX, 1290));
    const mine = store.run(expense(TX2, 500), {
      beforeEmit: () => log.push("mine"),
    });
    await Promise.all([ahead, mine]);
    expect(log).toEqual(["emit", "mine", "emit"]);

    // Refused: nothing is told, beforeEmit doesn't run.
    const refused = await store.run(
      { type: "transaction.delete", id: OTHER },
      { beforeEmit: () => log.push("refused") },
    );
    expect("error" in refused).toBe(true);
    expect(log).toEqual(["emit", "mine", "emit"]);
  });

  it("S2: a delete is a tombstone that keeps the row, its own deletedAt the record's", async () => {
    const { store } = await setup();
    await store.run(expense(TX, 1290));
    wall += 60_000;
    await store.run({ type: "transaction.delete", id: TX });
    const r = store.state.record("transaction", TX);
    expect(r?.deletedAt).toBe(new Date(wall).toISOString());
    expect(r?.data?.deletedAt).toBe(r?.deletedAt);
    expect(r?.data?.amount).toBe(1290);
    expect(store.state.get("transaction", TX)).toBeNull();
    expect(store.state.all("transaction")).toEqual([]);
    // Restore writes the row again, newer than the tombstone.
    wall += 60_000;
    await store.run({ type: "transaction.restore", id: TX });
    expect(store.state.get("transaction", TX)?.deletedAt).toBeNull();
  });

  it("S2: the zero clock: materialized entries lose to any real write, and aren't written twice", async () => {
    const { store } = await setup();
    await store.run({ type: "automatic.materialize" });
    const id = idFor("transaction", [X.lines.netflix, "2026-12"]);
    expect(store.state.record("transaction", id)?.hlc).toBe(
      `0000000000000-0000-${DEVICE}`,
    );
    await store.run({ type: "transaction.delete", id });
    await store.run({ type: "automatic.materialize" });
    expect(store.state.get("transaction", id)).toBeNull();
  });

  it("S2: a second write to the same record replaces its unsent outbox row", async () => {
    const { adapter, store } = await setup();
    await store.run(expense(TX, 100));
    wall += 1_000;
    await store.run(expense(TX, 200));
    const [row] = store.pending(10);
    expect(store.pending(10)).toHaveLength(1);
    expect(row?.hlc).toBe(store.state.record("transaction", TX)?.hlc);
    expect(adapter.outbox.size).toBe(1);
    expect(store.outboxCount).toBe(1);

    // A write made while a push is out survives that push's acknowledgement.
    const sent = store.pending(10);
    wall += 1_000;
    await store.run(expense(TX, 300));
    await store.acknowledge(
      sent.map((r) => r.slot),
      [],
      1,
    );
    const left = store.pending(10);
    expect(left).toHaveLength(1);
    expect(left[0]?.hlc).toBe(store.state.record("transaction", TX)?.hlc);
    await store.acknowledge(
      left.map((r) => r.slot),
      [],
      2,
    );
    expect(store.pending(10)).toEqual([]);
    expect(adapter.outbox.size).toBe(0);
    expect(store.outboxCount).toBe(0);
  });

  it("S2: acknowledge with a superseded slot pulls the winner and adds the conflict note", async () => {
    const a = await setup();
    const b = await setup(OTHER);
    await a.store.run(expense(TX, 100));
    wall += 5_000;
    await b.store.run(expense(TX, 999));
    const winner = b.store.pending(10);

    const sent = a.store.pending(10);
    await a.store.acknowledge(
      [],
      [{ slot: sent[0]?.slot as Uint8Array, hlc: winner[0]?.hlc as string }],
      1,
    );
    expect(a.store.pending(10)).toEqual([]);

    const notes: unknown[] = [];
    a.store.subscribe((n) => notes.push(...n));
    await a.store.applyPulled(winner, 2);
    expect(a.store.state.get("transaction", TX)?.amount).toBe(999);
    expect(notes).toEqual([{ code: "conflict", kind: "transaction", id: TX }]);
  });

  it("keeps a pending slot at the winning version until relay acknowledgement, including across restart", async () => {
    const { store, adapter, p, keys } = await setup();
    await store.run(expense(TX, 100));
    const sent = store.pending(10);
    const newer = await sealedRow(
      env,
      p,
      keys,
      txRecord(TX, 999, otherHlc(T + 5000)),
    );
    const notes: unknown[] = [];
    store.subscribe((n) => notes.push(...n));
    await store.applyBackup([newer]);
    expect(store.state.get("transaction", TX)?.amount).toBe(999);
    expect(notes).toEqual([{ code: "conflict", kind: "transaction", id: TX }]);
    // A reply to a push that started before the import is stale.
    await store.acknowledge(
      sent.map((r) => r.slot),
      [],
      1,
    );
    expect(hexes(store.pending(10))).toEqual(hexes([newer]));
    store.close();
    const again = await open(adapter, p, keys);
    expect(hexes(again.pending(10))).toEqual(hexes([newer]));
    await again.applyPulled([newer], 2);
    expect(again.outboxCount).toBe(0);
  });

  it("S2: a pulled version beating an unsent write replaces it with a note; an echo of our own clears the outbox", async () => {
    const a = await setup();
    const b = await setup(OTHER);
    await a.store.run(expense(TX, 100));
    await a.store.run(expense(TX2, 200));
    wall += 5_000;
    await b.store.run(expense(TX, 999));
    const notes: unknown[] = [];
    a.store.subscribe((n) => notes.push(...n));

    const own = a.store.pending(10).filter((r) => r.hlc.endsWith(DEVICE));
    const echo = own.find(
      (r) => r.hlc === a.store.state.record("transaction", TX2)?.hlc,
    ) as SealedRow;
    await a.store.applyPulled([...b.store.pending(10), echo], 3);
    expect(a.store.state.get("transaction", TX)?.amount).toBe(999);
    expect(notes).toEqual([{ code: "conflict", kind: "transaction", id: TX }]);
    expect(a.store.pending(10)).toEqual([]);
  });

  it("S2: applyPulled quarantines a blob failing to decrypt, its schema or with an unknown v; counted; cursor after the commit", async () => {
    const { p, keys, adapter, store } = await setup();
    const seal = (r: LocalRecord) => sealedRow(env, p, keys, r);
    const ms = T + 1_000;
    const good = await seal(txRecord(TX2, 4200, otherHlc(ms)));
    const [r0, r1, r2, r3, r4, r5, r6] = txIds as [Id, Id, Id, Id, Id, Id, Id];
    const tampered = await seal(txRecord(r0, 1, otherHlc(ms)));
    tampered.blob[30] = (tampered.blob[30] as number) ^ 1;
    // The relay swaps two slots' blobs.
    const x = await seal(txRecord(r1, 2, otherHlc(ms)));
    const y = await seal(txRecord(r2, 3, otherHlc(ms)));
    const swapped = [
      { ...x, blob: y.blob },
      { ...y, blob: x.blob },
    ];
    // The relay relabels an epoch.
    const relabeled = {
      ...(await seal(txRecord(r3, 4, otherHlc(ms)))),
      epoch: 2,
    };
    const unparsable = txRecord(r4, 5, otherHlc(ms));
    const badSchema = await seal({
      ...unparsable,
      data: { ...unparsable.data, date: "demain" },
    } as unknown as LocalRecord);
    const newerV = await seal(txRecord(r5, 6, otherHlc(ms), { v: 99 }));
    const unknownKind = await seal({
      ...txRecord(r6, 7, otherHlc(ms)),
      kind: "budget",
    } as unknown as LocalRecord);

    await store.applyPulled(
      [tampered, ...swapped, relabeled, good, badSchema, newerV, unknownKind],
      7,
    );
    expect(store.state.get("transaction", TX2)?.amount).toBe(4200);
    // The later epoch's row is kept too, and not counted: its key reads it.
    expect(store.quarantineCount).toBe(6);
    const reasons = [...adapter.quarantine.values()].map((q) => q.reason);
    expect(reasons.sort()).toEqual([
      "decrypt",
      "decrypt",
      "decrypt",
      "decrypt",
      "schema",
      "version",
      "version",
    ]);
    for (const id of txIds.slice(0, 7)) {
      expect(store.state.record("transaction", id)).toBeNull();
    }
    // Everything in one commit, the cursor with it.
    const commit = adapter.commits.at(-1);
    expect(commit?.cursor).toBe(7);
    expect(commit?.put).toHaveLength(1);
    expect(commit?.quarantinePut).toHaveLength(7);
    expect(store.cursor).toBe(7);
    // Still counted after a restart.
    const again = await open(adapter, p, keys);
    expect(again.quarantineCount).toBe(6);
  });

  it("S2: a quarantined row is read again at open once it parses, and leaves the quarantine", async () => {
    const { p, keys, adapter, store } = await setup();
    const ok = await sealedRow(env, p, keys, txRecord(TX, 10, otherHlc(T + 1)));
    adapter.quarantine.set(toHex(ok.slot), { ...ok, reason: "version" });
    store.close();
    const again = await open(adapter, p, keys);
    expect(again.quarantineCount).toBe(0);
    expect(again.state.get("transaction", TX)?.amount).toBe(10);
    expect(adapter.quarantine.size).toBe(0);
  });

  it("S2: a pull cut mid-page resumes from the saved cursor", async () => {
    const { p, keys, adapter, store } = await setup();
    const page = [
      await sealedRow(env, p, keys, txRecord(TX, 10, otherHlc(T + 1))),
      await sealedRow(env, p, keys, txRecord(TX2, 20, otherHlc(T + 2))),
    ];
    adapter.failCommits = 1;
    await expect(store.applyPulled(page, 2)).rejects.toThrow();
    expect(store.cursor).toBe(0);
    expect(adapter.cursor).toBe(0);
    expect(store.state.record("transaction", TX)).toBeNull();

    // After a restart, the runner pulls from the saved cursor: the same page.
    store.close();
    const again = await open(adapter, p, keys);
    expect(again.cursor).toBe(0);
    await again.applyPulled(page, 2);
    expect(again.cursor).toBe(2);
    expect(again.state.get("transaction", TX)?.amount).toBe(10);
    expect(again.state.get("transaction", TX2)?.amount).toBe(20);
    // A page pulled twice changes nothing.
    const before = dump(again);
    await again.applyPulled(page, 2);
    expect(dump(again)).toEqual(before);
  });

  it("S2: a device's own pending write survives a pull of an older version", async () => {
    const { p, keys, store } = await setup();
    wall = T + 10_000;
    await store.run(expense(TX, 777));
    await store.applyPulled(
      [await sealedRow(env, p, keys, txRecord(TX, 1, otherHlc(T)))],
      1,
    );
    expect(store.state.get("transaction", TX)?.amount).toBe(777);
    expect(store.pending(10)).toHaveLength(1);
  });

  it("keeps a pot movement's posting order during undo but wipes it with its data", async () => {
    const { p, keys, adapter, store } = await setup();
    const tx = txRecord(TX, 1290, otherHlc(T, 3));
    if (!tx.data) throw new Error("Missing movement");
    tx.data = {
      ...tx.data,
      type: "transfer",
      lineId: null,
      toAccountId: X.accounts.livretA,
      toPotId: X.pots.provision,
      updatedAt: tx.data.createdAt,
    };
    await store.applyPulled([await sealedRow(env, p, keys, tx)], 1);
    await store.run({ type: "transaction.delete", id: TX });
    expect(store.state.record("transaction", TX)?.potOrder).toBe(`${T}-0003`);
    store.close();
    const again = await open(adapter, p, keys);
    expect(again.state.record("transaction", TX)?.potOrder).toBe(`${T}-0003`);
    expect(
      await again.wipeTombstoneData("2027-01-11" as IsoDate, LOCAL_ONLY),
    ).toBe(1);
    expect(again.state.record("transaction", TX)).not.toHaveProperty(
      "potOrder",
    );
    again.close();
    const reopened = await open(adapter, p, keys);
    expect(reopened.state.record("transaction", TX)).not.toHaveProperty(
      "potOrder",
    );
  });

  it("S2: tombstone data wiped after 30 days, id, hlc and deletedAt kept", async () => {
    const { p, keys, adapter, store } = await setup();
    await store.run(expense(TX, 1290));
    await store.run({ type: "transaction.delete", id: TX });
    const before = store.state.record("transaction", TX);
    const outbox = hexes(store.pending(10));

    expect(
      await store.wipeTombstoneData("2027-01-10" as IsoDate, LOCAL_ONLY),
    ).toBe(0);
    expect(store.state.record("transaction", TX)).toEqual(before);
    expect(
      await store.wipeTombstoneData("2027-01-11" as IsoDate, LOCAL_ONLY),
    ).toBe(1);
    expect(store.state.record("transaction", TX)).toEqual({
      ...before,
      data: null,
    });
    expect(adapter.meta?.tombstonesWipedOn).toBe("2027-01-11");
    // Local only: the wipe isn't pushed.
    expect(hexes(store.pending(10))).toEqual(outbox);
    // The journal holds the wiped version.
    const slot = await slotOf(p, keys, "transaction", TX);
    const row = adapter.journal.get(toHex(slot))?.row as SealedRow;
    expect(
      await openRecord(
        p,
        keys,
        { pocketId: TEST_POCKET_ID, slot, hlc: row.hlc },
        row.blob,
      ),
    ).toEqual({ ...before, data: null });
    expect(
      await store.wipeTombstoneData("2027-02-11" as IsoDate, LOCAL_ONLY),
    ).toBe(0);
  });

  it("S2: with Cloud Sync on, tombstone data is wiped only right after a complete pull", async () => {
    const { store } = await setup();
    await store.run(expense(TX, 1290));
    await store.run({ type: "transaction.delete", id: TX });
    const day31 = "2027-01-12" as IsoDate;
    wall = T + 31 * DAY;
    // Never pulled: a restore made elsewhere may be on its way.
    expect(await store.wipeTombstoneData(day31)).toBe(0);
    expect(store.meta.tombstonesWipedOn).toBeNull();
    // A pull that stopped mid-way isn't caught up either.
    await store.applyPulled([], 3);
    expect(await store.wipeTombstoneData(day31)).toBe(0);
    await store.applyPulled([], 3, { complete: true });
    wall += CAUGHT_UP_MS + 1;
    expect(await store.wipeTombstoneData(day31)).toBe(0);
    expect(store.state.record("transaction", TX)?.data).not.toBeNull();
    await store.applyPulled([], 3, { complete: true });
    wall += CAUGHT_UP_MS;
    expect(await store.wipeTombstoneData(day31)).toBe(1);
    expect(store.meta.tombstonesWipedOn).toBe(day31);
    expect(store.state.record("transaction", TX)?.data).toBeNull();
  });

  it("S2: a complete pull stamped ahead of the clock never counts as caught up", async () => {
    const { store } = await setup();
    await store.run(expense(TX, 1290));
    await store.run({ type: "transaction.delete", id: TX });
    const day31 = "2027-01-12" as IsoDate;
    // A complete pull while the phone's clock read 2030, then the clock is
    // set right by hand (no offset): the pull's time is years ahead.
    wall = Date.parse("2030-01-01T00:00:00.000Z");
    await store.applyPulled([], 3, { complete: true });
    wall = T + 31 * DAY;
    expect(await store.wipeTombstoneData(day31)).toBe(0);
    expect(store.meta.tombstonesWipedOn).toBeNull();
    // Even a second ahead isn't caught up.
    await store.applyPulled([], 3, { complete: true });
    wall -= 1_000;
    expect(await store.wipeTombstoneData(day31)).toBe(0);
    // A pull on the right clock is.
    await store.applyPulled([], 3, { complete: true });
    expect(await store.wipeTombstoneData(day31)).toBe(1);
  });

  it("S2: a corrected clock offset forgets the last pull's time", async () => {
    const { adapter, store } = await setup();
    await store.run(expense(TX, 1290));
    await store.run({ type: "transaction.delete", id: TX });
    const day31 = "2027-01-12" as IsoDate;
    const in2030 = Date.parse("2030-01-01T00:00:00.000Z");
    wall = in2030;
    await store.applyPulled([], 3, { complete: true });
    expect(store.meta.lastPulledAt?.startsWith("2030-")).toBe(true);
    // The relay answers clock_skew: the pull's time was read on a clock now
    // known wrong, so the store waits for the next complete pull.
    await store.setClockOffset(T + 31 * DAY - in2030);
    expect(store.meta.lastPulledAt).toBeNull();
    expect(adapter.meta?.lastPulledAt).toBeNull();
    expect(await store.wipeTombstoneData(day31)).toBe(0);
    await store.applyPulled([], 3, { complete: true });
    expect(store.meta.lastPulledAt).toBe(new Date(T + 31 * DAY).toISOString());
    // The same offset again changes nothing.
    await store.setClockOffset(T + 31 * DAY - in2030);
    expect(store.meta.lastPulledAt).toBe(new Date(T + 31 * DAY).toISOString());
    expect(await store.wipeTombstoneData(day31)).toBe(1);
  });

  it("S2: the first pull stays done across a clock correction (review nit: no skeletons, settings writes kept)", async () => {
    const { adapter, p, keys, store } = await setup();
    expect(store.firstPullDone).toBe(false);
    const in2030 = Date.parse("2030-01-01T00:00:00.000Z");
    wall = in2030;
    await store.applyPulled([], 3, { complete: true });
    expect(store.firstPullDone).toBe(true);
    // clock_skew: the pull's time goes, the pull having happened doesn't.
    await store.setClockOffset(T - in2030);
    expect(store.meta.lastPulledAt).toBeNull();
    expect(store.firstPullDone).toBe(true);
    expect(adapter.meta?.pulledOnce).toBe(true);
    // Kept across a launch, before any new pull.
    const again = await open(adapter, p, keys, DEVICE);
    expect(again.meta.lastPulledAt).toBeNull();
    expect(again.firstPullDone).toBe(true);
  });

  it("S2: a store written before the marker: a kept lastPulledAt counts, and a correction then keeps it", async () => {
    const { adapter, p, keys, store } = await setup();
    await store.applyPulled([], 3, { complete: true });
    // As a store written before `pulledOnce` existed.
    if (adapter.meta) delete adapter.meta.pulledOnce;
    const before = await open(adapter, p, keys, DEVICE);
    expect(before.firstPullDone).toBe(true);
    await before.setClockOffset(60_000);
    expect(before.meta.lastPulledAt).toBeNull();
    expect(before.firstPullDone).toBe(true);
  });

  it("S2: a cut first pull is not done, a correction or not", async () => {
    const { store } = await setup();
    await store.applyPulled([], 3);
    await store.setClockOffset(60_000);
    expect(store.firstPullDone).toBe(false);
  });

  it("S2: a write over a purged row is refused, not dropped in silence", async () => {
    const { store } = await setup();
    await store.run(expense(TX, 1290));
    await store.run({ type: "transaction.delete", id: TX });
    expect(
      await store.wipeTombstoneData("2027-01-11" as IsoDate, LOCAL_ONLY),
    ).toBe(1);
    const outbox = hexes(store.pending(10));
    const lastHlc = store.meta.lastHlc;
    wall = T + 40 * DAY;
    expect(await store.run(expense(TX, 5))).toEqual({
      error: "not_found",
      message: ERROR_MESSAGES.not_found,
    });
    expect(store.state.record("transaction", TX)?.data).toBeNull();
    expect(hexes(store.pending(10))).toEqual(outbox);
    expect(store.meta.lastHlc).toBe(lastHlc);
  });

  it("S2: a purge write keeps no data: a before-Pocket row replaced by step 6 run again is gone, not soft-deleted", async () => {
    const { store } = await setup();
    await store.run({
      type: "legacy.import",
      body: exportJsonSchema.parse(seedExport),
    });
    const step6 = (amount: number) =>
      store.run({
        type: "beforePocket.set",
        body: { lines: [{ lineId: X.lines.loyer, amount }], spent: [] },
      });
    const first = await step6(78000);
    if ("error" in first) throw new Error(first.message);
    const replaced = first.result.transactions[0]?.id;
    if (!replaced) throw new Error("no before-Pocket row");
    await step6(77000);
    const record = store.state.record("transaction", replaced);
    expect(record?.deletedAt).not.toBeNull();
    expect(record?.data).toBeNull();
  });

  it("S2: re-opened from the adapter, the store equals the store before", async () => {
    const { p, keys, adapter, store } = await setup();
    await store.run(expense(TX, 1290, { tags: ["Courses"] }));
    await store.run(expense(TX2, 500));
    await store.run({ type: "transaction.delete", id: TX2 });
    await store.run({ type: "automatic.materialize" });
    const bad = await sealedRow(
      env,
      p,
      keys,
      txRecord(TX2, 1, otherHlc(T), { v: 99 }),
    );
    await store.applyPulled(
      [
        await sealedRow(
          env,
          p,
          keys,
          txRecord(txIds[0] as Id, 42, otherHlc(T + 5)),
        ),
        bad,
      ],
      9,
    );
    await store.setClockOffset(1_500);
    store.close();

    const again = await open(adapter, p, keys);
    expect(dump(again)).toEqual(dump(store));
    expect(hexes(again.pending(100))).toEqual(hexes(store.pending(100)));
    expect(again.quarantineCount).toBe(store.quarantineCount);
    expect(again.cursor).toBe(9);
    expect(again.meta).toEqual(store.meta);
    expect(again.meta.clockOffsetMs).toBe(1_500);
  });

  it("S2: the clock offset corrects the wall clock for new writes", async () => {
    const { store } = await setup();
    await store.setClockOffset(-2_000);
    await store.run(expense(TX, 1));
    expect(store.state.record("transaction", TX)?.hlc).toBe(
      `${T - 2_000}-0000-${DEVICE}`,
    );
  });

  it("S2: a clock set to 2030 recovers once the offset is corrected (clock_skew)", async () => {
    const { p, keys, adapter, store } = await setup();
    // Another device's version, pulled while the clock was right.
    await store.applyPulled(
      [await sealedRow(env, p, keys, txRecord(TX2, 42, otherHlc(T - 1_000)))],
      1,
    );
    const in2030 = Date.parse("2030-01-01T00:00:00.000Z");
    wall = in2030;
    await store.run(expense(TX, 100));
    await store.run(expense(txIds[0] as Id, 200));
    const sent = store.pending(10);
    expect(sent.every((r) => Number(r.hlc.slice(0, 13)) >= in2030)).toBe(true);

    // The relay answers clock_skew with its time, T: the offset is corrected.
    await store.setClockOffset(T - in2030);
    // An acknowledgement of the refused push, arriving late, drops nothing.
    await store.acknowledge(
      sent.map((r) => r.slot),
      [],
      1,
    );
    const rows = store.pending(10);
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      const ms = Number(row.hlc.slice(0, 13));
      expect(ms).toBeGreaterThanOrEqual(T);
      expect(ms).toBeLessThan(T + MAX_CLOCK_AHEAD_MS);
    }
    // Re-stamped in their order, above every clock pulled, the records' too.
    expect(rows.map((r) => r.hlc)).toEqual([
      `${T}-0000-${DEVICE}`,
      `${T}-0001-${DEVICE}`,
    ]);
    expect(store.state.record("transaction", TX)?.hlc).toBe(rows[0]?.hlc);
    expect(store.state.get("transaction", TX)?.amount).toBe(100);
    expect(store.meta.lastHlc).toBe(rows[1]?.hlc);
    // Sealed under the new clock.
    const row = rows[0] as SealedRow;
    expect(
      await openRecord(
        p,
        keys,
        { pocketId: TEST_POCKET_ID, slot: row.slot, hlc: row.hlc },
        row.blob,
      ),
    ).toEqual(store.state.record("transaction", TX));

    // Later writes use the corrected clock.
    await store.run(expense(TX2, 300));
    expect(store.state.record("transaction", TX2)?.hlc).toBe(
      `${T}-0002-${DEVICE}`,
    );
    // Re-opened, the store is the same.
    store.close();
    const again = await open(adapter, p, keys);
    expect(dump(again)).toEqual(dump(store));
    expect(again.meta).toEqual(store.meta);
  });

  it("S2: a corrected offset leaves clocks within the relay's 5 minutes alone", async () => {
    const { p, keys, store } = await setup();
    await store.applyPulled(
      [await sealedRow(env, p, keys, txRecord(TX2, 42, otherHlc(T + 60_000)))],
      1,
    );
    await store.run(expense(TX, 1));
    const before = store.pending(10).map((r) => r.hlc);
    const lastHlc = store.meta.lastHlc;
    await store.setClockOffset(-1_000);
    expect(store.pending(10).map((r) => r.hlc)).toEqual(before);
    expect(store.meta.lastHlc).toBe(lastHlc);
  });

  it("S2: wipe only through an explicit, typed call", async () => {
    const { p, keys, adapter, store } = await setup();
    await store.run(expense(TX, 1));
    await expect(store.wipe("oui" as "SUPPRIMER")).rejects.toThrow();
    // Another Pocket's store is refused, not wiped.
    await expect(
      LocalStore.open(
        adapter,
        p,
        keys,
        ctxFor(DEVICE, "0193a5b2-7c00-7000-8000-00000000eeee" as Id),
      ),
    ).rejects.toThrow();
    expect(adapter.wipes).toBe(0);
    expect(adapter.journal.size).toBe(1);

    await store.wipe("SUPPRIMER");
    expect(adapter.wipes).toBe(1);
    expect(store.state.all("transaction")).toEqual([]);
    expect(store.pending(10)).toEqual([]);
  });

  describe("S2: the snapshot", () => {
    it("is written after 2 s idle", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const { adapter, store } = await setup();
      const first = adapter.snapshotWrites;
      await store.run(expense(TX, 1));
      await vi.advanceTimersByTimeAsync(1_000);
      await store.run(expense(TX2, 2));
      await vi.advanceTimersByTimeAsync(1_999);
      await store.settled();
      expect(adapter.snapshotWrites).toBe(first);
      await vi.advanceTimersByTimeAsync(1);
      await store.settled();
      expect(adapter.snapshotWrites).toBe(first + 1);
      expect(adapter.snapshot?.journalSeq).toBe(adapter.journalSeq);
      // Nothing new: nothing written.
      await vi.advanceTimersByTimeAsync(5_000);
      await store.settled();
      expect(adapter.snapshotWrites).toBe(first + 1);
    });

    it("is written on background and after a pull", async () => {
      const { p, keys, adapter, store } = await setup();
      await store.run(expense(TX, 1));
      const first = adapter.snapshotWrites;
      await store.background();
      expect(adapter.snapshotWrites).toBe(first + 1);
      expect(adapter.snapshot?.journalSeq).toBe(adapter.journalSeq);
      await store.background();
      expect(adapter.snapshotWrites).toBe(first + 1);

      await store.applyPulled(
        [await sealedRow(env, p, keys, txRecord(TX2, 2, otherHlc(T + 1)))],
        1,
        { complete: true },
      );
      expect(adapter.snapshotWrites).toBe(first + 2);
      expect(adapter.snapshot?.journalSeq).toBe(adapter.journalSeq);
      expect(store.meta.lastPulledAt).toBe(new Date(T).toISOString());
    });

    it("opens with only the newer journal rows replayed", async () => {
      const { p, keys, adapter, store } = await setup();
      await store.run(expense(TX, 1, { tags: ["Courses"] }));
      await store.background();
      wall += 1_000;
      await store.run(expense(TX2, 2));
      await store.run(expense(TX, 3));
      store.close();
      adapter.journalReads = [];

      let opens = 0;
      const counting: CryptoProvider = Object.create(p);
      counting.aesGcmOpen = (...args) => {
        opens++;
        return p.aesGcmOpen(...args);
      };
      const again = await open(adapter, counting, keys);
      expect(dump(again)).toEqual(dump(store));
      expect(adapter.journalReads).toEqual([]);
      // The snapshot, then the two rows written after it.
      expect(opens).toBe(3);
    });

    it("a rebuilt snapshot is written after the open resolves, at the idle, never during it", async () => {
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      const { p, keys, adapter, store } = await setup();
      await store.run(expense(TX, 1));
      await store.run(expense(TX2, 2));
      await store.background();
      store.close();
      adapter.snapshot = null;
      const writes = adapter.snapshotWrites;

      const again = await open(adapter, p, keys);
      // State ready from the journal, nothing sealed or written yet.
      expect(dump(again)).toEqual(dump(store));
      expect(adapter.snapshotWrites).toBe(writes);
      await vi.advanceTimersByTimeAsync(1_999);
      await again.settled();
      expect(adapter.snapshotWrites).toBe(writes);
      await vi.advanceTimersByTimeAsync(1);
      await again.settled();
      expect(adapter.snapshotWrites).toBe(writes + 1);
      // Read through a cast: the assignment above narrowed it to null.
      const fresh = (adapter as MemoryAdapter).snapshot;
      if (!fresh) throw new Error("no snapshot");
      expect(fresh.journalSeq).toBe(adapter.journalSeq);
      expect(await openSnapshot(p, keys, TEST_POCKET_ID, fresh)).toEqual(
        dump(store),
      );

      // Closed before the idle (the app killed): nothing written; the next
      // open rebuilds from the journal again, with the same state.
      again.close();
      adapter.snapshot = null;
      const killed = await open(adapter, p, keys);
      killed.close();
      await vi.advanceTimersByTimeAsync(5_000);
      expect(adapter.snapshotWrites).toBe(writes + 1);
      const next = await open(adapter, p, keys);
      expect(adapter.snapshot).toBe(null);
      expect(dump(next)).toEqual(dump(store));
    });

    it("every fallback rebuilds from the full journal and writes a new one, with the same state", async () => {
      const { p, keys, adapter, store } = await setup();
      await store.run(expense(TX, 1, { tags: ["Courses"] }));
      await store.run({ type: "transaction.delete", id: TX });
      await store.background();
      await store.run(expense(TX2, 2));
      await store.background();
      store.close();
      const good = adapter.snapshot;
      if (!good) throw new Error("no snapshot");
      const tampered = good.blob.slice();
      tampered[40] = (tampered[40] as number) ^ 1;

      for (const broken of [
        null,
        { ...good, epoch: 2 },
        { ...good, recordVersions: "settings:0" },
        { ...good, blob: tampered },
      ]) {
        adapter.snapshot = broken;
        adapter.journalReads = [];
        const writes = adapter.snapshotWrites;
        const again = await open(adapter, p, keys);
        expect(dump(again)).toEqual(dump(store));
        // No snapshot: the rows the open read are the whole journal, read
        // once; a snapshot that can't serve: the whole journal read again.
        expect(adapter.journalReads).toEqual(broken === null ? [] : [0]);
        // Written after the open, at the idle (or the background).
        await again.background();
        expect(adapter.snapshotWrites).toBe(writes + 1);
        const fresh = adapter.snapshot as unknown as typeof good;
        expect(fresh.journalSeq).toBe(adapter.journalSeq);
        expect(await openSnapshot(p, keys, TEST_POCKET_ID, fresh)).toEqual(
          dump(store),
        );
        again.close();
      }
    });
  });
});

describe("interrupted store transitions", () => {
  it("drains accepted writes, refuses new ones during finalization and resumes on failure", async () => {
    const { store } = await setup();
    const accepted = store.run(expense(TX, 100));
    await expect(
      store.withWritesPaused(async () => {
        expect(store.state.get("transaction", TX)?.amount).toBe(100);
        expect(await store.run(expense(TX2, 101))).toMatchObject({
          error: "conflict",
        });
        throw new Error("upload");
      }),
    ).rejects.toThrow("upload");
    await accepted;
    await store.run(expense(TX2, 102));
    expect(store.state.get("transaction", TX2)?.amount).toBe(102);
  });
  it("does not commit late pages or commands to a closed store", async () => {
    const { store, adapter } = await setup();
    store.close();
    await expect(store.applyPulled([], 99)).rejects.toThrow("closed");
    await expect(store.run(expense(TX, 100))).rejects.toThrow("closed");
    expect(adapter.cursor).toBe(0);
    expect(adapter.outbox.size).toBe(0);
  });
  it("preserves newer quarantined ciphertext when replaying an unreadable journal", async () => {
    const { p, keys, store, adapter } = await setup();
    const old = await sealedRow(env, p, keys, txRecord(TX, 1, otherHlc(T + 1)));
    const newer = await sealedRow(
      env,
      p,
      keys,
      txRecord(TX, 2, otherHlc(T + 2)),
    );
    old.blob.fill(0);
    newer.blob.fill(0);
    await adapter.commit({
      put: [old],
      quarantinePut: [{ ...newer, reason: "version" }],
    });
    store.close();
    const again = await open(adapter, p, keys);
    expect(again.quarantined().map((q) => q.hlc)).toEqual([newer.hlc]);
  });
  it("rejects an oversized transaction without writing orphaned tags", async () => {
    const { store, adapter } = await setup();
    const tags = Array.from({ length: 1800 }, (_, i) => `Tag${i}`);
    const result = await store.run(expense(TX, 101, { tags }));
    expect(result).toMatchObject({ error: "invalid" });
    expect(adapter.outbox.size).toBe(0);
    expect(store.state.all("tag")).toHaveLength(0);
  });
  it("reports a winning remote line deletion once, after commit", async () => {
    const { store, p, keys } = await setup();
    const line = W.lines[0];
    if (!line) throw new Error("missing line");
    await store.run(expense(TX, 100, { lineId: line.id }));
    const deletedAt = "2026-12-12T10:00:00.000Z";
    const row = await sealedRow(env, p, keys, {
      kind: "line",
      id: line.id,
      v: RECORD_VERSION.line,
      hlc: otherHlc(T + 1),
      deletedAt,
      data: null,
    } as LocalRecord);
    const notes: unknown[] = [];
    store.subscribe((n) => notes.push(...n));
    await store.applyPulled([row], 1);
    await store.applyPulled([row], 1);
    expect(notes).toEqual([{ code: "lineGone", transactionId: TX }]);
  });
});

it("reopens a historical oversized outbox, drains unrelated edits and refuses a partial acknowledgement", async () => {
  const { p, keys, adapter, store } = await setup();
  const record = txRecord(TX, 12345, otherHlc(T));
  if (!record.data) throw new Error("transaction expected");
  record.data.tags = Array.from({ length: 1800 }, (_, i) =>
    idFor("tag", [`large${i}`]),
  );
  const large = await sealedRow(env, p, keys, record);
  const normal = await sealedRow(
    env,
    p,
    keys,
    txRecord(TX2, 124, otherHlc(T + 1)),
  );
  expect(large.blob.length).toBeGreaterThan(65536);
  store.close();
  await adapter.commit({ put: [large, normal], outboxPut: [large, normal] });
  const reopened = await open(adapter, p, keys);
  expect(reopened.pending(1)).toEqual([normal]);
  await reopened.acknowledge([normal.slot], [], 1);
  expect(reopened.pending(1)).toEqual([large]);
  const wire = {
    ...large,
    blob: bytesToBase64url(large.blob),
    slot: bytesToBase64url(large.slot),
  };
  await expect(
    pushSealed(
      { syncPush: async () => ({ seq: 1, superseded: [], staged: 0 }) },
      [wire],
      keys.proof,
    ),
  ).rejects.toMatchObject({ code: "bad_response" });
  reopened.close();
  const retry = await open(adapter, p, keys);
  expect(retry.pending(1)).toEqual([large]);
  expect(await retry.unsentRecords()).toEqual([record]);
  expect(retry.quarantineCount).toBe(0);
});

it("commits the rollback cursor, receipt and missing rows together or none of them", async () => {
  const { p, keys, adapter, store } = await setup();
  const row = await sealedRow(env, p, keys, txRecord(TX, 997, otherHlc(T)));
  await store.applyPulled([row], 17, { complete: true, receipt: "old" });
  const page = {
    replay: true as const,
    seq: 0,
    head: 0,
    more: false,
    records: [],
    receipt: "new",
  };
  adapter.failCommits = 1;
  await expect(new PullSession(store).apply(page)).rejects.toThrow(
    "commit failed",
  );
  expect(store.cursor).toBe(17);
  expect(store.meta.pullReceipt).toBe("old");
  expect(store.outboxCount).toBe(0);
  const retry = await open(adapter, p, keys);
  await new PullSession(retry).apply(page);
  const again = await open(adapter, p, keys);
  expect(again.cursor).toBe(0);
  expect(again.meta.pullReceipt).toBe("new");
  expect(hexes(again.pending(1))).toEqual(hexes([row]));
});
