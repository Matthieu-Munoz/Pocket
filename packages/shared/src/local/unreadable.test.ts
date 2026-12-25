// Rows this store can't read: a readable version of the same record is sent
// again above them, a newer app's records are kept as they came, and all of
// it is carried over to a new key.
import { afterEach, describe, expect, it } from "vitest";
import { deriveKeys, openRecord, sealRecord, slotOf } from "../crypto/envelope";
import {
  CryptoError,
  type CryptoProvider,
  type PocketKeys,
} from "../crypto/types";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import type { Id, IsoDate } from "../domain/primitives";
import { exampleWorld as W } from "../fixtures/example-world";
import { PullSession } from "./pull";
import { hlcSchema, RECORD_VERSION } from "./records";
import { newPass } from "./replication";
import { sealSeed, seedCommit } from "./seed";
import { LocalStore, MAX_CLOCK_AHEAD_MS, UNREAD_KEPT } from "./store";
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

async function open(
  adapter: MemoryAdapter,
  keys: PocketKeys,
  provider: CryptoProvider = p,
  deviceId: Id = DEVICE,
) {
  let n = 0;
  const store = await LocalStore.open(adapter, provider, keys, {
    pocketId: TEST_POCKET_ID,
    deviceId,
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

/**
 * A page that holds `row`, pulled in this session of the store and in the
 * next one, whose key the relay confirmed: the store of the second.
 */
async function pullAgainLater(
  { adapter, keys, store }: Awaited<ReturnType<typeof setup>>,
  row: SealedRow,
  cursor: number,
) {
  await store.applyPulled([row], cursor);
  await store.applyPulled([row], cursor);
  expect(store.pending(10).some((r) => r.hlc > row.hlc)).toBe(false);
  store.close();
  const later = await open(adapter, keys);
  later.setRepairsAllowed(true);
  await later.applyPulled([row], cursor);
  return later;
}

describe("a relay row this key can't open", () => {
  it("is answered with the version held here, stamped above it", async () => {
    const s = await setup();
    const { keys, adapter } = s;
    const row = await sealedRow(env, p, keys, account(at(0)));
    await s.store.applyPulled([row], 1);
    const store = await pullAgainLater(s, closed(row, at(1000)), 2);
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

  it("leaves this device's clock well formed, whatever its own is like", async () => {
    const { store, adapter, keys } = await setup();
    const row = await sealedRow(env, p, keys, account(at(0)));
    await store.applyPulled([row], 1);
    const odd = at(240_000).replace("-0000-", "-zzzz-");
    await store.applyPulled([closed(row, odd)], 2);
    const again = await open(adapter, keys);
    expect(hlcSchema.safeParse(again.meta.lastHlc).success).toBe(true);
    expect(again.meta.lastHlc > odd).toBe(true);
    await again.run(create);
    expect(again.pending(10).some((r) => r.hlc > odd)).toBe(true);
  });

  it("a saved clock that isn't one is made again when the store opens", async () => {
    const { store, adapter, keys } = await setup();
    const row = await sealedRow(env, p, keys, account(at(120_000)));
    await store.applyPulled([row], 1);
    const { meta } = await adapter.open();
    if (!meta) throw new Error("no meta");
    await adapter.commit({
      meta: { ...meta, lastHlc: `0000000000NaN-0NaN-${DEVICE}` },
    });
    const again = await open(adapter, keys);
    await again.run(create);
    expect(hlcSchema.safeParse(again.meta.lastHlc).success).toBe(true);
    expect(again.meta.lastHlc > row.hlc).toBe(true);
    expect(again.pending(10).length).toBeGreaterThan(0);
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
  const s = await setup();
  const { keys } = s;
  const row = await sealedRow(
    env,
    p,
    keys,
    account(at(0), { fromANewerApp: "kept" }),
  );
  await s.store.applyPulled([row], 1);
  const store = await pullAgainLater(s, closed(row, at(1000)), 2);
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
  const later = await pullAgainLater(
    { adapter, keys: next, store: fresh },
    closed(mineAgain as SealedRow, at(2000)),
    1,
  );
  expect(later.state.all("account")).toHaveLength(1);
  expect(later.outboxCount).toBe(1);
});

describe("nothing is sent over a row that doesn't open", () => {
  const cases = async () => {
    const s = await setup();
    const row = await sealedRow(env, p, s.keys, account(at(0)));
    await s.store.applyPulled([row], 1);
    const over = closed(row, at(1000));
    await s.store.applyPulled([over], 2);
    s.store.close();
    return { ...s, row, over };
  };

  it("while the relay hasn't confirmed this key, in any session", async () => {
    const { adapter, keys, over } = await cases();
    for (let session = 0; session < 3; session++) {
      const store = await open(adapter, keys);
      expect(store.pullFrom).toBe(store.cursor);
      await store.applyPulled([over], 2, { complete: true });
      expect(store.pending(10)).toEqual([]);
      expect(store.quarantineCount).toBe(1);
      store.close();
    }
    // Confirmed later, the row is still known.
    const store = await open(adapter, keys);
    store.setRepairsAllowed(true);
    expect(store.pullFrom).toBeLessThan(store.cursor);
  });

  it("in the session that saw it first, however many pulls it takes, the key confirmed", async () => {
    const { adapter, keys, store } = await setup();
    store.setRepairsAllowed(true);
    const row = await sealedRow(env, p, keys, account(at(0)));
    await store.applyPulled([row], 1);
    const over = closed(row, at(1000));
    for (let pull = 0; pull < 4; pull++)
      await store.applyPulled([over], 2, { complete: true });
    expect(store.pending(10)).toEqual([]);
    // At another clock in the next session, it is a row seen for the first time.
    store.close();
    const later = await open(adapter, keys);
    later.setRepairsAllowed(true);
    for (let pull = 0; pull < 2; pull++)
      await later.applyPulled([closed(row, at(2000))], 3, { complete: true });
    expect(later.pending(10)).toEqual([]);
  });

  it("when this device's own stored row doesn't open either", async () => {
    const { adapter, keys, row, over } = await cases();
    const store = await open(adapter, keys);
    store.setRepairsAllowed(true);
    for (const held of adapter.journal.values())
      held.row = closed(row, held.row.hlc);
    await store.applyPulled([over], 2);
    expect(store.pending(10)).toEqual([]);
    expect(store.state.all("account")).toHaveLength(1);
  });

  it("when no other row of the pull opened", async () => {
    const { adapter, keys, over } = await cases();
    const store = await open(adapter, keys);
    store.setRepairsAllowed(true);
    const slot = await slotOf(p, keys, "account", OTHER);
    await store.applyPulled([over, { ...over, slot }], 3);
    expect(store.pending(10)).toEqual([]);
  });

  it("when this device can't open what it just sealed", async () => {
    const { adapter, keys, over } = await cases();
    let broken = false;
    const provider = {
      ...p,
      aesGcmOpen: (...a: Parameters<typeof p.aesGcmOpen>) =>
        broken
          ? Promise.reject(new CryptoError("tampered"))
          : p.aesGcmOpen(...a),
    };
    const store = await open(adapter, keys, provider);
    store.setRepairsAllowed(true);
    broken = true;
    await store.applyPulled([over], 2);
    broken = false;
    expect(store.pending(10)).toEqual([]);
  });
});

it("a pull reads again, once per session, from before a row an earlier one couldn't open", async () => {
  const { adapter, keys, store } = await setup();
  const row = await sealedRow(env, p, keys, account(at(0)));
  await store.applyPulled([row], 1);
  await store.applyPulled([closed(row, at(1000))], 200, {
    pass: newPass(150),
  });
  await store.applyPulled([], 300, { complete: true });
  store.close();
  const later = await open(adapter, keys);
  later.setRepairsAllowed(true);
  const pull = new PullSession(later);
  expect(pull.after).toBe(100);
  // The row was replaced meanwhile: this device's cursor never goes back.
  await pull.apply({ records: [], seq: 250, more: true });
  expect(later.cursor).toBe(300);
  await pull.apply({ records: [], seq: 300, more: false });
  expect(later.cursor).toBe(300);
  expect(new PullSession(later).after).toBe(300);
});

/** The relay's answer to a push of all that is pending: `over` won. */
const refuse = (store: LocalStore, over: SealedRow) =>
  store.acknowledge(
    store.pending(10).map((r) => r.slot),
    [{ slot: over.slot, hlc: over.hlc }],
    2,
  );

const create = {
  type: "account.create",
  body: {
    name: "Compte",
    kind: "current",
    startingBalance: 0,
    startingDate: "2026-12-01",
    sortOrder: 0,
  },
} as never;

describe("an edit the relay refused for a row nobody can open", () => {
  /** An edit made here, and an unreadable row above it on the relay. */
  const edited = async () => {
    const s = await setup();
    await s.store.run(create);
    const [mine] = s.store.pending(10) as [SealedRow];
    return { ...s, mine, over: closed(mine, at(120_000)) };
  };

  /** The row pulled, then the store opened again, its key confirmed. */
  const later = async (
    { adapter, keys, store }: Awaited<ReturnType<typeof edited>>,
    over: SealedRow,
    provider?: CryptoProvider,
  ) => {
    await store.applyPulled([over], 2, { complete: true });
    store.close();
    const next = await open(adapter, keys, provider);
    next.setRepairsAllowed(true);
    return next;
  };

  it.each(["before", "after"] as const)(
    "waits, unsent, in the session that sees that row, whoever confirms the key (the row pulled %s the push)",
    async (when) => {
      const { store, mine, over } = await edited();
      store.setRepairsAllowed(true);
      if (when === "before") await store.applyPulled([over], 2);
      await refuse(store, over);
      for (let pull = 0; pull < 3; pull++) {
        await store.applyPulled([over], 2, { complete: true });
        expect(store.pending(10)).toEqual([]);
        expect(store.toSend).toBe(0);
        expect(store.outboxCount).toBe(1);
      }
      expect((await store.unsentRecords()).map((r) => r.hlc)).toEqual([
        mine.hlc,
      ]);
    },
  );

  it("goes up above it in a later session, its own clock kept, and says so", async () => {
    const s = await edited();
    await refuse(s.store, s.over);
    const store = await later(s, s.over);
    // Sent once more as it is: the relay's answer is the same.
    await refuse(store, s.over);
    expect(store.toSend).toBe(0);
    let told = 0;
    store.subscribe(() => told++);
    await store.applyPulled([s.over], 2, { complete: true });
    expect(told).toBe(1);
    expect(store.toSend).toBe(1);
    const [again] = store.pending(10) as [SealedRow];
    expect(again.hlc > s.over.hlc).toBe(true);
    expect(await read(s.keys, again)).toMatchObject({
      origin: s.mine.hlc,
      data: { name: "Compte" },
    });
  });

  it("waits on while the key isn't confirmed or its stored row doesn't open", async () => {
    const s = await edited();
    await refuse(s.store, s.over);
    const unconfirmed = await later(s, s.over);
    unconfirmed.setRepairsAllowed(false);
    await refuse(unconfirmed, s.over);
    const damaged = await later({ ...s, store: unconfirmed }, s.over);
    await refuse(damaged, s.over);
    for (const held of s.adapter.journal.values())
      held.row = closed(held.row, held.row.hlc);
    await damaged.applyPulled([s.over], 2, { complete: true });
    expect(damaged.pending(10)).toEqual([]);
    expect(damaged.outboxCount).toBe(1);
  });

  it("stays in the outbox under another device id, through launches", async () => {
    const s = await edited();
    await refuse(s.store, s.over);
    s.store.close();
    for (let launch = 0; launch < 3; launch++) {
      const store = await open(s.adapter, s.keys, p, OTHER);
      expect(store.outboxCount).toBe(1);
      await refuse(store, s.over);
      await store.applyPulled([s.over], 2, { complete: true });
      expect(store.outboxCount).toBe(1);
      expect((await store.unsentRecords()).map((r) => r.hlc)).toEqual([
        s.mine.hlc,
      ]);
      store.close();
    }
  });

  it("gives way when that row opens in the next session and holds a later version", async () => {
    const s = await edited();
    const theirs = (await read(s.keys, s.mine)) as LocalRecord;
    const row = await sealedRow(env, p, s.keys, {
      ...theirs,
      hlc: s.over.hlc,
      data: { ...theirs.data, name: "Plus récent" },
    } as LocalRecord);
    await refuse(s.store, s.over);
    const store = await later(s, s.over);
    await store.applyPulled([row], 2, { complete: true });
    expect(store.outboxCount).toBe(0);
    expect(store.state.all("account").map((a) => a.name)).toEqual([
      "Plus récent",
    ]);
  });

  it("goes up above that row when it opens in the next session and holds an earlier version", async () => {
    const s = await edited();
    const theirs = (await read(s.keys, s.mine)) as LocalRecord;
    const row = await sealedRow(env, p, s.keys, {
      ...theirs,
      hlc: s.over.hlc,
      origin: at(-60_000),
      data: { ...theirs.data, name: "Avant" },
    } as LocalRecord);
    await refuse(s.store, s.over);
    const store = await later(s, s.over);
    await store.applyPulled([row], 2, { complete: true });
    const [again] = store.pending(10) as [SealedRow];
    expect(again.hlc > row.hlc).toBe(true);
    expect(store.state.all("account").map((a) => a.name)).toEqual(["Compte"]);
  });

  it("asks for the row again when the pull no longer brings it", async () => {
    const s = await edited();
    // The relay is past it: this store pulled up to 9 and never kept it.
    await s.store.applyPulled([], 9);
    await refuse(s.store, s.over);
    await s.store.applyPulled([], 9, { complete: true });
    s.store.close();
    const store = await open(s.adapter, s.keys);
    store.setRepairsAllowed(true);
    expect(store.pullFrom).toBe(0);
    await store.applyPulled([s.over], 9, { complete: true });
    expect(store.toSend).toBe(1);
  });

  it("pulls from the start only until the row has come back, when it can't be answered", async () => {
    const s = await edited();
    await s.store.applyPulled([], 900);
    await refuse(s.store, s.over);
    await s.store.applyPulled([], 900, { complete: true });
    s.store.close();
    for (const held of s.adapter.journal.values())
      held.row = closed(held.row, held.row.hlc);
    const starts: number[] = [];
    for (let launch = 0; launch < 4; launch++) {
      const store = await open(s.adapter, s.keys);
      store.setRepairsAllowed(true);
      const pull = new PullSession(store);
      starts.push(pull.after);
      if (pull.after < 500)
        await pull.apply({ records: [], seq: 500, more: true });
      await pull.apply({ records: [s.over], seq: 900, more: false });
      expect(store.outboxCount).toBe(1);
      expect(store.cursor).toBe(900);
      store.close();
    }
    expect(starts).toEqual([0, 450, 450, 450]);
  });

  it("waits in the outbox while that row's clock is further ahead than the relay takes, a new launch included", async () => {
    const { adapter, keys, store, mine } = await edited();
    const over = closed(mine, at(60_000 + 2 * MAX_CLOCK_AHEAD_MS));
    await refuse(store, over);
    await store.applyPulled([over], 2, { complete: true });
    expect(store.pending(10)).toEqual([]);
    expect(store.outboxCount).toBe(1);
    expect(store.meta.lastHlc < over.hlc).toBe(true);
    store.close();
    expect((await open(adapter, keys)).outboxCount).toBe(1);
  });

  it("gives way to a later version that does open", async () => {
    const { keys, store, mine } = await edited();
    const theirs = (await read(keys, mine)) as LocalRecord;
    const later = {
      ...theirs,
      hlc: at(120_000),
      data: { ...theirs.data, name: "Plus récent" },
    } as LocalRecord;
    const row = await sealedRow(env, p, keys, later);
    await refuse(store, row);
    await store.applyPulled([row], 2, { complete: true });
    expect(store.outboxCount).toBe(0);
    expect(store.state.all("account").map((a) => a.name)).toEqual([
      "Plus récent",
    ]);
  });
});

it("a change is stamped above the unreadable rows this device has seen", async () => {
  const { store } = await setup();
  const slot = new Uint8Array(16).fill(4);
  const over = { slot, epoch: V.epoch, hlc: at(200_000), blob: slot };
  await store.applyPulled([over], 1);
  await store.run(create);
  const [mine] = store.pending(10) as [SealedRow];
  expect(mine.hlc > over.hlc).toBe(true);
});

it("the stored rows are read once for a page, however many of its rows don't open", async () => {
  const { adapter, keys, store } = await setup();
  const ids = [1, 2, 3].map(
    (n) => `0193a5b2-7c00-7000-8000-0000000000f${n}` as Id,
  );
  const rows = await Promise.all(
    ids.map((id) =>
      sealedRow(env, p, keys, {
        ...account(at(0), { id }),
        id,
      } as LocalRecord),
    ),
  );
  const readable = await sealedRow(env, p, keys, account(at(0)));
  await store.applyPulled([...rows, readable], 4);
  const over = rows.map((r) => closed(r, at(1000)));
  await store.applyPulled(over, 7);
  store.close();
  const later = await open(adapter, keys);
  later.setRepairsAllowed(true);
  adapter.journalReads = [];
  await later.applyPulled([readable, ...over], 7);
  expect(later.pending(10)).toHaveLength(3);
  expect(adapter.journalReads).toHaveLength(1);
});

it("a row that comes back after its answer waits for the next session", async () => {
  const s = await setup();
  const row = await sealedRow(env, p, s.keys, account(at(0)));
  await s.store.applyPulled([row], 1);
  const over = closed(row, at(1000));
  const store = await pullAgainLater(s, over, 2);
  const [answer] = store.pending(10) as [SealedRow];
  await store.acknowledge([answer.slot], [], 3);
  // The same row once more, then another over the answer.
  await store.applyPulled([over], 3);
  const next = closed(row, `${answer.hlc.slice(0, 13)}-ffff-${OTHER}`);
  await store.applyPulled([next], 4);
  await store.applyPulled([next], 4);
  expect(store.pending(10)).toEqual([]);
});
