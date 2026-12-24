// Rows this store can't read: a readable version of the same record is sent
// again above them, a newer app's records are kept as they came, and all of
// it is carried over to a new key.
import { afterEach, describe, expect, it } from "vitest";
import { deriveKeys, openRecord, sealRecord, slotOf } from "../crypto/envelope";
import type { PocketKeys } from "../crypto/types";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import type { Id, IsoDate } from "../domain/primitives";
import { exampleWorld as W } from "../fixtures/example-world";
import { RECORD_VERSION } from "./records";
import { sealSeed, seedCommit } from "./seed";
import {
  LocalStore,
  MAX_CLOCK_AHEAD_MS,
  REPAIRS_MAX,
  UNREAD_KEPT,
} from "./store";
import {
  bytes,
  MemoryAdapter,
  sealedRow,
  TEST_POCKET_ID,
  testProvider,
} from "./test-support";
import type { LocalRecord, SealedRow } from "./types";

const DEVICE = V.deviceId as Id;
const OTHER = "0193a5b2-7c00-7000-8000-0000000000e2" as Id;
const T = Date.parse("2026-12-12T09:00:00.000Z");
const at = (ms: number) => `${T + ms}-0000-${OTHER}`;
const example = W.accounts[0];
if (!example) throw new Error("no account");
const p = testProvider();
const env = { slotOf, sealRecord };
const stores: LocalStore[] = [];
afterEach(() => {
  for (const s of stores.splice(0)) s.close();
});

const keysAt = (epoch: number) => deriveKeys(p, bytes(V.dataKey), epoch);

async function open(adapter: MemoryAdapter, keys: PocketKeys) {
  let n = 0;
  const store = await LocalStore.open(adapter, p, keys, {
    pocketId: TEST_POCKET_ID,
    deviceId: DEVICE,
    wallMs: () => T + 60_000,
    today: () => "2026-12-12" as IsoDate,
    newId: () =>
      `0193a5b2-7c00-7000-8000-0000${(++n).toString(16).padStart(8, "0")}` as Id,
  });
  stores.push(store);
  return store;
}

async function setup() {
  const keys = await keysAt(V.epoch);
  const adapter = new MemoryAdapter();
  return { keys, adapter, store: await open(adapter, keys) };
}

const account = (hlc: string, extra: object = {}): LocalRecord =>
  ({
    kind: "account",
    id: example.id,
    v: RECORD_VERSION.account,
    hlc,
    deletedAt: null,
    data: { ...example, ...extra },
  }) as unknown as LocalRecord;

const read = (keys: PocketKeys, row: SealedRow) =>
  openRecord(
    p,
    keys,
    { pocketId: TEST_POCKET_ID, slot: row.slot, hlc: row.hlc },
    row.blob,
  );

/** Bytes no key opens, in `row`'s slot. */
const closed = (row: SealedRow, hlc: string): SealedRow => ({
  ...row,
  hlc,
  blob: new Uint8Array(96).fill(7),
});

/** The same page on two pulls: a row that fails to open is read twice before it is answered. */
async function pullTwice(store: LocalStore, row: SealedRow, cursor: number) {
  expect(await store.applyPulled([row], cursor)).toBe(true);
  expect(store.pending(10).some((r) => r.hlc > row.hlc)).toBe(false);
  await store.applyPulled([row], cursor);
}

describe("a relay row this key can't open", () => {
  it("is answered with the version held here, stamped above it", async () => {
    const { keys, adapter, store } = await setup();
    const row = await sealedRow(env, p, keys, account(at(0)));
    await store.applyPulled([row], 1);
    await pullTwice(store, closed(row, at(1000)), 2);
    const [mine] = store.pending(10);
    expect(mine && mine.hlc > at(1000)).toBe(true);
    expect(await read(keys, mine as SealedRow)).toEqual({
      ...account(mine?.hlc as string),
      origin: at(0),
    });
    expect(store.quarantineCount).toBe(0);
    // Kept on disk the same way.
    const again = await open(adapter, keys);
    expect(again.state.all("account")).toHaveLength(1);
    expect(again.pending(10)).toEqual([mine]);
  });

  it("is answered so many times per launch, then stays aside with the version held here", async () => {
    const { keys, store } = await setup();
    const row = await sealedRow(env, p, keys, account(at(0)));
    await store.applyPulled([row], 1);
    for (let i = 1; i <= REPAIRS_MAX; i++)
      await pullTwice(store, closed(row, at(i * 100_000)), i + 1);
    expect(store.quarantineCount).toBe(0);
    await store.applyPulled([closed(row, at(290_000))], 20);
    expect(store.quarantineCount).toBe(1);
    expect(store.state.all("account")).toHaveLength(1);
  });

  it("beyond the clock the relay takes is left aside, the version held here kept", async () => {
    const { keys, store } = await setup();
    const row = await sealedRow(env, p, keys, account(at(0)));
    await store.applyPulled([row], 1);
    await store.applyPulled(
      [closed(row, at(60_000 + 2 * MAX_CLOCK_AHEAD_MS))],
      2,
    );
    expect(store.pending(10)).toEqual([]);
    expect(store.quarantineCount).toBe(1);
    expect(store.state.all("account")).toHaveLength(1);
  });

  it("with no version here is kept aside, up to a limit", async () => {
    const { store } = await setup();
    const rows = Array.from({ length: UNREAD_KEPT + 5 }, (_, i) => ({
      slot: Uint8Array.from({ length: 16 }, (_, b) => (i >> (b * 8)) & 255),
      epoch: V.epoch,
      hlc: at(0),
      blob: new Uint8Array(96),
    }));
    await store.applyPulled(rows, 1);
    expect(store.quarantineCount).toBe(UNREAD_KEPT);
  });
});

it("a record a newer app wrote is kept aside, never answered", async () => {
  const { keys, store } = await setup();
  await store.applyPulled([await sealedRow(env, p, keys, account(at(0)))], 1);
  const newer = { ...account(at(1000)), v: 99 } as LocalRecord;
  await store.applyPulled([await sealedRow(env, p, keys, newer)], 2);
  expect(store.pending(10)).toEqual([]);
  expect(store.quarantineCount).toBe(1);
  expect((await store.carried()).aside).toEqual([
    { record: newer, reason: "version" },
  ]);
});

it("a record in another record's slot is kept aside, not read", async () => {
  const { keys, store } = await setup();
  const slot = await slotOf(p, keys, "account", OTHER);
  const record = account(at(0));
  const ctx = { pocketId: TEST_POCKET_ID, slot, hlc: record.hlc };
  const blob = await sealRecord(p, keys, ctx, record);
  await store.applyPulled(
    [{ slot, epoch: keys.epoch, hlc: record.hlc, blob }],
    1,
  );
  expect(store.state.all("account")).toHaveLength(0);
  expect(store.quarantineCount).toBe(1);
});

it("a field this version doesn't know stays in a record sent again", async () => {
  const { keys, store } = await setup();
  const row = await sealedRow(
    env,
    p,
    keys,
    account(at(0), { fromANewerApp: "kept" }),
  );
  await store.applyPulled([row], 1);
  await pullTwice(store, closed(row, at(1000)), 2);
  const [mine] = store.pending(10);
  expect(await read(keys, mine as SealedRow)).toMatchObject({
    data: { fromANewerApp: "kept" },
  });
});

it("a store started from the seed reads all the old one did, before any pull", async () => {
  const { keys, store } = await setup();
  const mine = account(at(0), { fromANewerApp: "kept" });
  const newer = {
    ...account(at(1000)),
    id: OTHER,
    v: 99,
  } as unknown as LocalRecord;
  await store.applyPulled(
    [await sealedRow(env, p, keys, mine), await sealedRow(env, p, keys, newer)],
    7,
    { complete: true, receipt: "r" },
  );
  const next = await keysAt(V.epoch + 1);
  const carried = await store.carried();
  const seed = await sealSeed(p, next, TEST_POCKET_ID, carried);
  const adapter = new MemoryAdapter();
  await adapter.commit(seedCommit(seed));
  const fresh = await open(adapter, next);
  expect(fresh.state.records("account")).toEqual(
    store.state.records("account"),
  );
  expect(fresh.quarantineCount).toBe(1);
  expect(fresh.cursor).toBe(0);
  expect(fresh.outboxCount).toBe(0);
  expect(fresh.firstPullDone).toBe(true);
  expect(fresh.meta.pullReceipt).toBeUndefined();
  // Carried on again, nothing is lost on the way.
  const twice = await fresh.carried();
  expect(twice.records).toEqual(carried.records);
  expect(twice.aside).toEqual(carried.aside);

  // Rows on the relay that nobody can open never take its records away.
  const [mineAgain] = seed.rows;
  await pullTwice(fresh, closed(mineAgain as SealedRow, at(2000)), 1);
  expect(fresh.state.all("account")).toHaveLength(1);
  expect(fresh.outboxCount).toBe(1);
});

it("an edit the relay refused for a row nobody can open goes up again above it", async () => {
  const { keys, store } = await setup();
  const row = await sealedRow(env, p, keys, account(at(0)));
  await store.applyPulled([row], 1);
  await store.keepOwnUnsent({ pulledSeq: 0 });
  const over = closed(row, at(1000));
  await store.acknowledge([row.slot], [{ slot: row.slot, hlc: over.hlc }], 2);
  await pullTwice(store, over, 2);
  const [mine] = store.pending(10);
  expect(mine && mine.hlc > over.hlc).toBe(true);
  expect(store.quarantineCount).toBe(0);
});
