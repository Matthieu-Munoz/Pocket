// `LocalStore.discardOutbox` (local-first plan, Task LO2; design §8.3): a
// device whose changes can't be sent any more (sync turned off elsewhere)
// deletes them only with the typed SUPPRIMER; the records it holds stay.
// `LocalStore.keepOwnUnsent`: sync turned off from a device that isn't the
// chosen home puts its own changes pushed past the home's pull position back
// among the unsent ones; `unsentRecords` lists them for their export, and
// `quarantined` lists the rows kept aside (the backup file carries them).
import { afterEach, describe, expect, it, vi } from "vitest";
import { deriveKeys } from "../crypto/envelope";
import { CRYPTO_VECTORS as V } from "../crypto/vectors";
import type { Id, IsoDate } from "../domain/primitives";
import { LocalStore, type StoreContext } from "./store";
import {
  bytes,
  expense,
  MemoryAdapter,
  TEST_POCKET_ID,
  testProvider,
} from "./test-support";

vi.mock("../commands/run", async (importOriginal) =>
  (await import("./test-support")).withTestRules(await importOriginal()),
);

const DEVICE = V.deviceId as Id;
const TX = "0193a5b2-7c00-7000-8000-00000000f001" as Id;
const TX2 = "0193a5b2-7c00-7000-8000-00000000f002" as Id;
let stores: LocalStore[] = [];

afterEach(() => {
  for (const s of stores) s.close();
  stores = [];
  wall = Date.parse("2026-12-12T09:00:00.000Z");
});

const OTHER = "0193a5b2-7c00-7000-8000-0000000000b2" as Id;
const TX3 = "0193a5b2-7c00-7000-8000-00000000f003" as Id;
let wall = Date.parse("2026-12-12T09:00:00.000Z");

const ctx: StoreContext = {
  pocketId: TEST_POCKET_ID,
  deviceId: DEVICE,
  wallMs: () => wall,
  today: () => "2026-12-12" as IsoDate,
  newId: () => "0193a5b2-7c00-7000-8000-00000000aaaa" as Id,
};

async function setup(deviceId: Id = DEVICE) {
  const p = testProvider();
  const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
  const adapter = new MemoryAdapter();
  const store = await LocalStore.open(adapter, p, keys, { ...ctx, deviceId });
  stores.push(store);
  return { p, keys, adapter, store };
}

describe("discardOutbox", () => {
  it("refuses without the typed word, and keeps everything", async () => {
    const { adapter, store } = await setup();
    await store.run(expense(TX, 1));
    await expect(store.discardOutbox("oui" as "SUPPRIMER")).rejects.toThrow();
    expect(store.outboxCount).toBe(1);
    expect(adapter.outbox.size).toBe(1);
  });

  it("with SUPPRIMER: the outbox goes, on disk too; the records stay; listeners hear it", async () => {
    const { p, keys, adapter, store } = await setup();
    await store.run(expense(TX, 1));
    await store.run(expense(TX2, 2));
    let heard = 0;
    store.subscribe(() => {
      heard += 1;
    });

    expect(await store.discardOutbox("SUPPRIMER")).toBe(2);
    expect(store.outboxCount).toBe(0);
    expect(store.pending(10)).toEqual([]);
    expect(adapter.outbox.size).toBe(0);
    expect(store.state.all("transaction")).toHaveLength(2);
    expect(heard).toBe(1);

    // Opened again: nothing waits to be sent.
    const again = await LocalStore.open(adapter, p, keys, ctx);
    stores.push(again);
    expect(again.outboxCount).toBe(0);
    expect(again.state.all("transaction")).toHaveLength(2);
  });

  it("an empty outbox: nothing to do", async () => {
    const { store } = await setup();
    expect(await store.discardOutbox("SUPPRIMER")).toBe(0);
  });
});

describe("keepOwnUnsent", () => {
  /** This store's outbox, acknowledged by the relay at `seq`. */
  async function pushed(store: LocalStore, seq: number) {
    await store.acknowledge(
      store.pending(10).map((r) => r.slot),
      [],
      seq,
    );
  }

  it("puts back this device's own changes pushed past the home's pull position, not earlier ones nor another device's", async () => {
    const { p, keys, adapter, store } = await setup();
    const other = await setup(OTHER);
    // An old change of this device, pushed at seq 3: the home pulled it.
    await store.run(expense(TX, 1));
    await pushed(store, 3);
    // A later one, pushed at seq 5, after the home's last pull (seq 4).
    await store.run(expense(TX2, 2));
    await pushed(store, 5);
    // Another device's change, pulled here.
    await other.store.run(expense(TX3, 3));
    await store.applyPulled(other.store.pending(10), 6);
    expect(store.outboxCount).toBe(0);
    let heard = 0;
    store.subscribe(() => {
      heard += 1;
    });

    expect(await store.keepOwnUnsent({ pulledSeq: 4 })).toBe(1);
    expect(store.outboxCount).toBe(1);
    const [row] = store.pending(10);
    // As it is: the same version, so sending it again changes nothing.
    expect(row?.hlc).toBe(store.state.record("transaction", TX2)?.hlc);
    expect(adapter.outbox.size).toBe(1);
    expect(heard).toBe(1);

    // Kept on disk; a second call adds nothing.
    expect(await store.keepOwnUnsent({ pulledSeq: 4 })).toBe(1);
    const again = await LocalStore.open(adapter, p, keys, ctx);
    stores.push(again);
    expect(again.outboxCount).toBe(1);
    // Only SUPPRIMER deletes them.
    expect(await again.discardOutbox("SUPPRIMER")).toBe(1);
  });

  it("keeps a change written offline before the home's last pull but pushed after it (push time, not write time)", async () => {
    // The review's case: written offline Monday 18:00, the home pulls
    // Tuesday 09:00 (up to seq 7), the change is pushed at 09:20 (seq 8),
    // sync goes off from this device at 09:25.
    const { p, keys, adapter, store } = await setup();
    wall = Date.parse("2026-12-14T17:00:00.000Z");
    await store.run(expense(TX, 1));
    wall = Date.parse("2026-12-15T08:20:00.000Z");
    await pushed(store, 8);
    // The push is remembered across a launch.
    const relaunched = await LocalStore.open(adapter, p, keys, ctx);
    stores.push(relaunched);
    wall = Date.parse("2026-12-15T08:25:00.000Z");
    expect(await relaunched.keepOwnUnsent({ pulledSeq: 7 })).toBe(1);
    expect((await relaunched.unsentRecords()).map((r) => r.id)).toEqual([TX]);
  });

  it("keeps the changes this store sent before the device signed in again under another id", async () => {
    const { p, keys, adapter, store } = await setup();
    await store.run(expense(TX, 1));
    await pushed(store, 8);
    const again = await LocalStore.open(adapter, p, keys, {
      ...ctx,
      deviceId: OTHER,
    });
    stores.push(again);
    expect(await again.keepOwnUnsent({ pulledSeq: 7 })).toBe(1);
    expect((await again.unsentRecords()).map((r) => r.id)).toEqual([TX]);
  });

  it("a version the relay superseded is kept until this device has read the newer one", async () => {
    const { store } = await setup();
    await store.run(expense(TX, 1));
    const [row] = store.pending(10);
    await store.acknowledge(
      [],
      [{ slot: row?.slot as Uint8Array, hlc: "9".repeat(13) as never }],
      9,
    );
    expect(await store.keepOwnUnsent({ pulledSeq: 2 })).toBe(1);
  });

  it("nothing pushed past it: nothing changes", async () => {
    const { store } = await setup();
    await store.run(expense(TX, 1));
    expect(await store.keepOwnUnsent({ pulledSeq: 0 })).toBe(1);
    expect(store.outboxCount).toBe(1);
    await pushed(store, 1);
    expect(await store.keepOwnUnsent({ pulledSeq: 1 })).toBe(0);
  });
});

describe("unsentRecords", () => {
  it("lists the records the outbox holds, as they are here", async () => {
    const { store } = await setup();
    await store.run(expense(TX, 1));
    await store.acknowledge(
      store.pending(10).map((r) => r.slot),
      [],
      1,
    );
    await store.run(expense(TX2, 2));
    expect((await store.unsentRecords()).map((r) => [r.kind, r.id])).toEqual([
      ["transaction", TX2],
    ]);
  });
});

describe("quarantined", () => {
  it("lists a copy of the rows kept aside", async () => {
    const { store } = await setup();
    const other = await setup(OTHER);
    await other.store.run(expense(TX3, 3));
    const [row] = other.store.pending(10);
    if (!row) throw new Error("no row");
    const tampered = { ...row, blob: row.blob.slice() };
    tampered.blob[30] = (tampered.blob[30] as number) ^ 1;
    await store.applyPulled([tampered], 1);
    const listed = store.quarantined();
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({ reason: "decrypt", hlc: row.hlc });
    listed.pop();
    expect(store.quarantineCount).toBe(1);
    expect(store.quarantined()).toHaveLength(1);
  });
});
