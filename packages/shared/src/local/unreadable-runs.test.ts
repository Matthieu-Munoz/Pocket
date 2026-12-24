// Seeded runs of several devices around relay rows that don't open: edits and
// deletions made online and offline, stores reopened, clocks a little apart,
// one device that fails to open good rows for a session at a time, one that
// signs in again under another id, and one that doesn't know `origin` while
// the Pocket's key isn't confirmed. An edit the relay never took stays in its
// device's outbox all along. Then every device is up to date and the key
// confirmed: the newest edit is everywhere, and the pushes stop.
import { afterEach, describe, expect, it, vi } from "vitest";
import { deriveKeys, sealRecord, slotOf } from "../crypto/envelope";
import { CryptoError, type CryptoProvider } from "../crypto/types";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import type { Id, IsoDate } from "../domain/primitives";
import { exampleWorld as W } from "../fixtures/example-world";
import { recordsFromWorld } from "../fixtures/state-from-world";
import { PullSession } from "./pull";
import { LocalStore } from "./store";
import {
  bytes,
  expense,
  MemoryAdapter,
  sealedRow,
  TEST_POCKET_ID,
  TestRelay,
  testProvider,
  toHex,
} from "./test-support";
import type { Hlc, LocalRecord, SealedRow } from "./types";

vi.mock("../commands/run", async (importOriginal) =>
  (await import("./test-support")).withTestRules(await importOriginal()),
);
/** While true, records are compared by their own clock alone. */
const app = vi.hoisted(() => ({ ignoresOrigin: false }));
vi.mock("./hlc", async (importOriginal) => {
  const real = await importOriginal<typeof import("./hlc")>();
  return {
    ...real,
    originOf: (r: { hlc: Hlc; origin?: unknown }) =>
      app.ignoresOrigin ? r.hlc : real.originOf(r),
  };
});

const T0 = Date.parse("2026-12-12T09:00:00.000Z");
const AHEAD_MS = 5 * 60_000;
const p = testProvider();
const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
const seedRows = await Promise.all(
  recordsFromWorld(W).map((r) => sealedRow({ slotOf, sealRecord }, p, keys, r)),
);
const id = (kind: string, n: number) =>
  `0193a5b2-7c00-7000-8000-000000${kind}00${n}` as Id;
const POOL = [1, 2, 3].map((n) => id("0f0", n));
const slots = await Promise.all(
  POOL.map((tx) => slotOf(p, keys, "transaction", tx)),
);

type Device = {
  id: Id;
  adapter: MemoryAdapter;
  store: LocalStore;
  skew: number;
  offline: boolean;
  /** Runs the app that doesn't know `origin`; it only edits just after a sync. */
  older: boolean;
  /** Which rows it fails to open, until it is opened again. */
  fault: "none" | "some" | "all";
};
const opened: Device[] = [];
afterEach(() => {
  app.ignoresOrigin = false;
  for (const d of opened.splice(0)) d.store.close();
});

/** Mulberry32: the same numbers for the same seed. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function run(seed: number, count: number, withOlder: boolean) {
  const next = random(seed);
  const upTo = (n: number) => Math.floor(next() * n);
  const relay = new TestRelay();
  relay.push(seedRows);
  let wall = T0;
  let confirmed = !withOlder;
  let garbled = 0;
  let faults = 0;
  let ids = count;
  /** The clocks the relay took a row with, by slot. */
  const taken = new Set<string>();

  const open = async (d: Omit<Device, "store">): Promise<LocalStore> => {
    d.fault = "none";
    const session = upTo(256);
    const provider: CryptoProvider = {
      ...p,
      aesGcmOpen: async (key, iv, data, aad) => {
        // The same rows for the whole session, others in the next one.
        const some = d.fault === "some" && ((iv[0] ?? 0) ^ session) % 2 === 0;
        if (d.fault === "all" || some) throw new CryptoError("tampered");
        return p.aesGcmOpen(key, iv, data, aad);
      },
    };
    const store = await LocalStore.open(d.adapter, provider, keys, {
      pocketId: TEST_POCKET_ID,
      deviceId: d.id,
      wallMs: () => wall + d.skew,
      today: () => "2026-12-12" as IsoDate,
      newId: () => id("abc", 1),
      repairsAllowed: confirmed,
    });
    return store;
  };
  /** Work of one device, by the app it runs. */
  const as = async <T>(d: Device, work: () => Promise<T>): Promise<T> => {
    app.ignoresOrigin = d.older;
    try {
      return await work();
    } finally {
      app.ignoresOrigin = false;
    }
  };
  const reopen = (d: Device) =>
    as(d, async () => {
      d.store.close();
      // The second device signs in again: another id, the same store.
      if (d === devices[1] && next() < 0.5) d.id = id("0e1", ids++ % 10);
      d.store = await open(d);
      check(d);
    });
  /** What `d` holds and the relay never took is in its outbox. */
  const check = (d: Device) => {
    POOL.forEach((tx, n) => {
      const held = d.store.state.record("transaction", tx);
      const h = toHex(slots[n] as Uint8Array);
      if (held && !taken.has(`${h}:${held.hlc}`))
        expect([...d.adapter.outbox.keys()]).toContain(h);
    });
  };
  /** The push, then the pull, once more when the pull left something to send, as both apps do; how many rows went up. */
  const sync = async (d: Device) => {
    const sent = await pass(d);
    return d.store.toSend > 0 ? sent + (await pass(d)) : sent;
  };
  const pass = (d: Device) =>
    as(d, async () => {
      const { store } = d;
      const rows = store.pending(100);
      if (rows.length > 0) {
        for (const r of rows)
          expect(Number(r.hlc.slice(0, 13)) - wall).toBeLessThanOrEqual(
            AHEAD_MS + 60_000,
          );
        const lost = relay.push(rows);
        const refused = new Set(lost.map((s) => toHex(s.slot)));
        for (const r of rows)
          if (!refused.has(toHex(r.slot)))
            taken.add(`${toHex(r.slot)}:${r.hlc}`);
        await store.acknowledge(
          rows.map((r) => r.slot),
          lost,
          relay.seq,
        );
      }
      const pull = new PullSession(store);
      for (let more = true; more; ) {
        const page = relay.pull(pull.after, 50);
        more = page.rows.length === 50;
        await pull.apply({ records: page.rows, seq: page.cursor, more });
      }
      check(d);
      return rows.length;
    });

  const devices: Device[] = [];
  for (let n = 0; n < count; n++) {
    const d: Omit<Device, "store"> = {
      id: id("0e0", n),
      fault: "none",
      adapter: new MemoryAdapter(),
      skew: upTo(60_000) - 30_000,
      offline: false,
      older: withOlder && n === count - 1,
    };
    const device: Device = Object.assign(d, { store: await open(d) });
    devices.push(device);
    opened.push(device);
    await sync(device);
  }

  const newest = new Map<Id, LocalRecord>();
  const edit = async (d: Device, tx: Id, amount: number) => {
    if (d.older) await sync(d);
    const before = d.store.state.record("transaction", tx);
    await as<unknown>(d, () =>
      d.store.run(
        next() < 0.2
          ? { type: "transaction.delete", id: tx }
          : expense(tx, amount),
      ),
    );
    const made = d.store.state.record("transaction", tx);
    if (made && made !== before) {
      const held = newest.get(tx);
      if (!held || made.hlc > held.hlc) newest.set(tx, made);
    }
    if (d.older) await sync(d);
  };
  /** Bytes nobody opens over a row that a device which knows `origin` has read. */
  const garble = (n: number) => {
    const slot = slots[n] as Uint8Array;
    const row = relay.slots.get(toHex(slot))?.row;
    const read = devices.some(
      (d) =>
        !d.older &&
        d.store.state.record("transaction", POOL[n] as Id)?.hlc === row?.hlc,
    );
    if (!row || !read) return;
    const ms = Math.max(
      Number(row.hlc.slice(0, 13)) + 1,
      wall + upTo(AHEAD_MS - 10_000),
    );
    if (ms > wall + AHEAD_MS) return;
    const blob = new Uint8Array(96).fill(7);
    const over: SealedRow = { ...row, hlc: `${ms}-0000-${id("0e0", 9)}`, blob };
    relay.push([over]);
    garbled++;
  };

  for (let step = 0; step < 50; step++) {
    wall += 1000 + upTo(40_000);
    const d = devices[upTo(count)] as Device;
    const n = upTo(POOL.length);
    const what = next();
    if (what < 0.35) await edit(d, POOL[n] as Id, 100 + step);
    else if (what < 0.65) {
      if (!d.offline) await sync(d);
    } else if (what < 0.72) d.offline = !d.offline && !d.older;
    else if (what < 0.78) await reopen(d);
    else if (what < 0.84) {
      // The first device reads badly from here to its next opening.
      if (!devices[0]?.older) {
        (devices[0] as Device).fault = next() < 0.5 ? "some" : "all";
        faults++;
      }
    } else garble(n);
  }

  // Every device online, up to date, its key confirmed; opened now and then.
  confirmed = true;
  let quiet = 0;
  let rounds = 0;
  while (quiet < 3 && rounds < 30) {
    wall += 60_000;
    let sent = 0;
    for (const d of devices) {
      d.older = false;
      if (rounds % 2 === 0) await reopen(d);
      sent += await sync(d);
      sent += d.store.outboxCount;
    }
    quiet = sent === 0 ? quiet + 1 : 0;
    rounds++;
  }
  expect(rounds, "the pushes stop").toBeLessThan(30);
  for (const d of devices) {
    expect(d.store.outboxCount).toBe(0);
    expect(d.store.quarantineCount).toBe(0);
    for (const [tx, made] of newest) {
      const held = d.store.state.record("transaction", tx);
      expect({ data: held?.data, deletedAt: held?.deletedAt }).toEqual({
        data: made.data,
        deletedAt: made.deletedAt,
      });
    }
    d.store.close();
  }
  return { edited: newest.size, garbled, faults };
}

describe("the newest edit is everywhere and the pushes stop", () => {
  const RUNS = 40;
  it.each([
    [2, false],
    [4, false],
    [3, true],
    [4, true],
  ] as const)(
    "%i devices, one that doesn't know `origin`: %s",
    async (count, withOlder) => {
      const seen = { edited: 0, garbled: 0, faults: 0 };
      for (let seed = 1; seed <= RUNS; seed++) {
        const did = await run(seed * 7919, count, withOlder).catch((error) => {
          throw new Error(`seed ${seed}`, { cause: error });
        });
        seen.edited += did.edited;
        seen.garbled += did.garbled;
        seen.faults += did.faults;
      }
      expect(seen.edited).toBeGreaterThan(RUNS);
      expect(seen.garbled).toBeGreaterThan(RUNS);
      expect(seen.faults).toBeGreaterThan(RUNS);
    },
    60_000,
  );
});
