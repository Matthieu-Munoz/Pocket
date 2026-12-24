// A record sent again above a row nobody can open keeps the clock of its own
// edit (`origin`): whichever device answers first, the latest edit stays.
import { afterEach, describe, expect, it } from "vitest";
import { deriveKeys, openRecord, sealRecord, slotOf } from "../crypto/envelope";
import type { PocketKeys } from "../crypto/types";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import type { Id, IsoDate } from "../domain/primitives";
import { exampleWorld as W } from "../fixtures/example-world";
import { originOf } from "./hlc";
import { mergeRecord, repaired } from "./merge";
import { PullSession } from "./pull";
import { parseRecord, RECORD_VERSION } from "./records";
import { LocalStore } from "./store";
import {
  bytes,
  MemoryAdapter,
  sealedRow,
  TEST_POCKET_ID,
  TestRelay,
  testProvider,
} from "./test-support";
import type { Hlc, LocalRecord, SealedRow } from "./types";

const T = Date.parse("2026-12-12T09:00:00.000Z");
const device = (n: number) => `0193a5b2-7c00-7000-8000-0000000000e${n}` as Id;
const at = (ms: number, n = 9) => `${T + ms}-0000-${device(n)}` as Hlc;
const example = W.accounts[0];
if (!example) throw new Error("no account");
const p = testProvider();
const env = { slotOf, sealRecord };
const stores: LocalStore[] = [];
afterEach(() => {
  for (const s of stores.splice(0)) s.close();
});
const keysAt = (epoch: number) => deriveKeys(p, bytes(V.dataKey), epoch);

type Phone = { adapter: MemoryAdapter; store: LocalStore; n: number };

async function open(adapter: MemoryAdapter, keys: PocketKeys, n = 1) {
  let ids = 0;
  const store = await LocalStore.open(adapter, p, keys, {
    pocketId: TEST_POCKET_ID,
    deviceId: device(n),
    wallMs: () => T + 60_000,
    today: () => "2026-12-12" as IsoDate,
    newId: () =>
      `0193a5b2-7c00-7000-8000-000${n}${(++ids).toString(16).padStart(8, "0")}` as Id,
  });
  stores.push(store);
  return store;
}

const account = (
  hlc: Hlc,
  name: string,
  over: Partial<Record<keyof LocalRecord, unknown>> = {},
): LocalRecord =>
  ({
    kind: "account",
    id: example.id,
    v: RECORD_VERSION.account,
    hlc,
    deletedAt: null,
    data: { ...example, name },
    ...over,
  }) as unknown as LocalRecord;
const deleted = (hlc: Hlc, name: string) => {
  const deletedAt = "2026-12-12T09:00:00.000Z";
  return account(hlc, name, {
    deletedAt,
    data: { ...example, name, deletedAt },
  });
};

/** Bytes no key opens, in `row`'s slot. */
const closed = (row: SealedRow, hlc: Hlc): SealedRow => ({
  ...row,
  hlc,
  blob: new Uint8Array(96).fill(7),
});

const read = (keys: PocketKeys, row: SealedRow) =>
  openRecord(
    p,
    keys,
    { pocketId: TEST_POCKET_ID, slot: row.slot, hlc: row.hlc },
    row.blob,
  );

/** A pull to the end, then a push, as both sync clients do; how many rows it sent. */
async function sync(relay: TestRelay, { store }: Phone): Promise<number> {
  const session = new PullSession(store);
  for (;;) {
    const page = relay.pull(session.after, 50);
    const more = page.rows.length === 50;
    await session.apply({ records: page.rows, seq: page.cursor, more });
    if (!more) break;
  }
  const rows = store.pending(100);
  if (rows.length === 0) return 0;
  const superseded = relay.push(rows);
  await store.acknowledge(
    rows.map((r) => r.slot),
    superseded,
    relay.seq,
  );
  return rows.length;
}

const orders = [
  [0, 1, 2],
  [0, 2, 1],
  [1, 0, 2],
  [1, 2, 0],
  [2, 0, 1],
  [2, 1, 0],
];

describe.each([
  ["edits", [account, account, account]],
  ["a deletion last", [account, account, deleted]],
  ["an edit after a deletion", [account, deleted, account]],
  ["deletions first", [deleted, deleted, account]],
] as const)(
  "three devices holding an old, a newer and the newest copy (%s)",
  (_name, makers) => {
    it.each(orders)(
      "agree on the newest, synced %i, %i, %i",
      async (...order) => {
        const keys = await keysAt(V.epoch);
        const relay = new TestRelay();
        const versions = makers.map((make, i) =>
          make(at(i * 1000, i + 1), `copie ${i}`),
        );
        const phones: Phone[] = [];
        for (const [i, version] of versions.entries()) {
          const adapter = new MemoryAdapter();
          const store = await open(adapter, keys, i + 1);
          await store.applyPulled([await sealedRow(env, p, keys, version)], 0);
          phones.push({ adapter, store, n: i + 1 });
        }
        const [row] = (await phones[0]?.adapter.open())?.rows ?? [];
        relay.push([closed(row as SealedRow, at(30_000))]);

        let sent = 0;
        const reopen = async () => {
          for (const phone of phones) {
            phone.store.close();
            phone.store = await open(phone.adapter, keys, phone.n);
            phone.store.setRepairsAllowed(true);
          }
        };
        for (let round = 0; round < 8; round++) {
          for (const i of order) sent += await sync(relay, phones[i] as Phone);
          // One session never answers a row it couldn't open.
          if (round < 2) expect(sent).toBe(0);
          if (round === 1) await reopen();
        }
        // Quiet: nothing more goes either way.
        const seq = relay.seq;
        for (const i of order) sent += await sync(relay, phones[i] as Phone);
        expect(relay.seq).toBe(seq);
        expect(sent).toBeLessThanOrEqual(6);

        const newest = versions[2] as LocalRecord;
        const [kept] = relay.pull(0, 10).rows;
        expect(await read(keys, kept as SealedRow)).toMatchObject({
          origin: newest.hlc,
          deletedAt: newest.deletedAt,
          data: newest.data,
        });
        for (const { adapter, store, n } of phones) {
          const held = store.state.record("account", example.id as Id);
          expect(held).toMatchObject({
            deletedAt: newest.deletedAt,
            data: { name: "copie 2" },
          });
          expect(store.quarantineCount).toBe(0);
          // The same on disk.
          const again = await open(adapter, keys, n);
          expect(again.state.record("account", example.id as Id)).toEqual(held);
        }
      },
    );
  },
);

describe("a record sent again", () => {
  it("loses to a real edit made after it, and to one made before it but after its own edit", async () => {
    const keys = await keysAt(V.epoch);
    const again = repaired(account(at(0), "ancienne"), at(5000));
    const after = account(at(6000), "après");
    const between = account(at(1000), "entre");
    for (const edit of [after, between]) {
      expect(mergeRecord(again, edit)).toBe(edit);
      expect(mergeRecord(edit, again)).toBe(edit);
    }
    const store = await open(new MemoryAdapter(), keys);
    await store.applyPulled([await sealedRow(env, p, keys, between)], 1);
    await store.applyPulled([await sealedRow(env, p, keys, again)], 2);
    // The relay keeps the higher clock: the later edit goes above it.
    const [mine] = store.pending(10);
    expect((mine as SealedRow).hlc > again.hlc).toBe(true);
    expect(await read(keys, mine as SealedRow)).toMatchObject({
      origin: between.hlc,
      data: { name: "entre" },
    });
  });

  it("keeps its edit's clock through the schema, and an edit has none", () => {
    const again = repaired(account(at(0), "a"), at(5000));
    const parsed = parseRecord(JSON.parse(JSON.stringify(again)));
    expect(parsed).toEqual({ ok: true, record: again });
    expect(originOf(again)).toBe(at(0));
    expect(originOf(account(at(3), "b"))).toBe(at(3));
    // Never above its own clock.
    expect(originOf({ hlc: at(1), origin: at(2) })).toBe(at(1));
  });
});

describe("a row that fails to open once", () => {
  it("is read again in a later session, and nothing is sent when it opens then", async () => {
    const keys = await keysAt(V.epoch);
    const adapter = new MemoryAdapter();
    const store = await open(adapter, keys);
    await store.applyPulled(
      [await sealedRow(env, p, keys, account(at(0), "ancienne"))],
      1,
    );
    const good = await sealedRow(env, p, keys, account(at(1000), "nouvelle"));
    await store.applyPulled([closed(good, good.hlc)], 2);
    expect(store.pending(10)).toEqual([]);
    store.close();
    const later = await open(adapter, keys);
    later.setRepairsAllowed(true);
    expect(later.pullFrom).toBe(0);
    await later.applyPulled([good], 2);
    expect(later.pending(10)).toEqual([]);
    expect(later.pullFrom).toBe(2);
    expect(later.state.get("account", example.id as Id)?.name).toBe("nouvelle");
  });

  it("isn't answered from this store's own journal, at any launch", async () => {
    const keys = await keysAt(V.epoch);
    const adapter = new MemoryAdapter();
    const store = await open(adapter, keys);
    await store.applyPulled(
      [await sealedRow(env, p, keys, account(at(0), "ancienne"))],
      1,
      { complete: true },
    );
    const good = await sealedRow(env, p, keys, account(at(1000), "nouvelle"));
    await store.applyPulled([good], 2);
    store.close();
    for (const held of adapter.journal.values())
      if (held.row.hlc === good.hlc) held.row = closed(good, good.hlc);
    for (let launch = 0; launch < 3; launch++) {
      const again = await open(adapter, keys);
      expect(again.pending(10)).toEqual([]);
      again.close();
    }
  });
});

describe("a record a newer app wrote, kept aside", () => {
  const newer = account(at(2000), "récente", { v: 99 });
  const setup = async () => {
    const keys = await keysAt(V.epoch);
    const adapter = new MemoryAdapter();
    const store = await open(adapter, keys);
    await store.applyPulled(
      [await sealedRow(env, p, keys, account(at(0), "ancienne"))],
      1,
    );
    const row = await sealedRow(env, p, keys, newer);
    await store.applyPulled([row], 2);
    return { keys, adapter, store, row };
  };

  it("stays when a row nobody opens comes over it, and is what goes back up", async () => {
    const { keys, adapter, store, row } = await setup();
    const over = closed(row, at(3000));
    await store.applyPulled([over], 3);
    expect(store.pending(10)).toEqual([]);
    expect([...adapter.quarantine.values()]).toEqual([
      { ...row, reason: "version" },
    ]);
    store.close();
    const later = await open(adapter, keys);
    later.setRepairsAllowed(true);
    await later.applyPulled([over], 3);
    const [mine] = later.pending(10) as [SealedRow];
    expect(mine.hlc > over.hlc).toBe(true);
    expect(await read(keys, mine)).toEqual({
      ...newer,
      hlc: mine.hlc,
      origin: newer.hlc,
    });
    expect((await later.carried()).aside).toHaveLength(1);
    expect(later.state.get("account", example.id as Id)?.name).toBe("ancienne");
    expect(await later.asideCounts()).toEqual([
      { kind: "account", reason: "version", count: 1 },
    ]);
  });

  it("stays over an older copy sent again above it", async () => {
    const { keys, store } = await setup();
    const again = repaired(account(at(0), "ancienne"), at(4000));
    await store.applyPulled([await sealedRow(env, p, keys, again)], 3);
    const [mine] = store.pending(10) as [SealedRow];
    expect(await read(keys, mine)).toMatchObject({
      v: 99,
      origin: newer.hlc,
    });
    expect(mine.hlc > again.hlc).toBe(true);
  });
});

it("rows of the next key are kept, not counted as unreadable nor carried over", async () => {
  const [keys, next] = await Promise.all([
    keysAt(V.epoch),
    keysAt(V.epoch + 1),
  ]);
  const store = await open(new MemoryAdapter(), keys);
  const mine = account(at(0), "à moi");
  await store.applyPulled(
    [await sealedRow(env, p, keys, mine), await sealedRow(env, p, next, mine)],
    2,
  );
  expect(store.quarantineCount).toBe(0);
  const carried = await store.carried();
  expect(carried.records).toHaveLength(1);
  expect(carried.unread).toEqual([]);
});

it("a date typed with a two-digit year is the same from the snapshot and from the journal", async () => {
  const keys = await keysAt(V.epoch);
  const adapter = new MemoryAdapter();
  const store = await open(adapter, keys);
  const typed = account(at(0), "à moi", {
    data: { ...example, startingDate: "0026-12-01" },
  });
  await store.applyPulled([await sealedRow(env, p, keys, typed)], 1, {
    complete: true,
  });
  const shown = store.state.get("account", example.id as Id);
  expect(shown?.startingDate).toBe("0026-12-01");
  store.close();
  expect(adapter.snapshot).not.toBeNull();
  const warm = await open(adapter, keys);
  expect(warm.state.get("account", example.id as Id)).toEqual(shown);
  warm.close();
  adapter.snapshot = null;
  const cold = await open(adapter, keys);
  expect(cold.state.get("account", example.id as Id)).toEqual(shown);
});
