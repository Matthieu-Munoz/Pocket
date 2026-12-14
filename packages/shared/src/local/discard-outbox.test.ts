// `LocalStore.discardOutbox` (local-first plan, Task LO2; design §8.3): a
// device whose changes can't be sent any more (sync turned off elsewhere)
// deletes them only with the typed SUPPRIMER; the records it holds stay.
// `LocalStore.keepOwnUnsent`: sync turned off from a device that isn't the
// chosen home puts its own recent changes back among the unsent ones.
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

vi.mock("../crypto/envelope", async (importOriginal) =>
  (await import("./test-support")).withFallback(await importOriginal()),
);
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
  it("puts back this device's own changes since the time, not older ones nor another device's", async () => {
    const { p, keys, adapter, store } = await setup();
    const other = await setup(OTHER);
    // An old change of this device, sent: the home had it.
    await store.run(expense(TX, 1));
    await store.acknowledge(
      store.pending(10).map((r) => r.slot),
      [],
    );
    const since = wall + 60_000;
    wall += 120_000;
    // A recent change of this device, sent within seconds.
    await store.run(expense(TX2, 2));
    await store.acknowledge(
      store.pending(10).map((r) => r.slot),
      [],
    );
    // Another device's recent change, pulled here.
    await other.store.run(expense(TX3, 3));
    await store.applyPulled(other.store.pending(10), 1);
    expect(store.outboxCount).toBe(0);
    let heard = 0;
    store.subscribe(() => {
      heard += 1;
    });

    expect(await store.keepOwnUnsent(since)).toBe(1);
    expect(store.outboxCount).toBe(1);
    const [row] = store.pending(10);
    // As it is: the same version, so sending it again changes nothing.
    expect(row?.hlc).toBe(store.state.record("transaction", TX2)?.hlc);
    expect(adapter.outbox.size).toBe(1);
    expect(heard).toBe(1);

    // Kept on disk; a second call adds nothing.
    expect(await store.keepOwnUnsent(since)).toBe(1);
    const again = await LocalStore.open(adapter, p, keys, ctx);
    stores.push(again);
    expect(again.outboxCount).toBe(1);
    // Only SUPPRIMER deletes them.
    expect(await again.discardOutbox("SUPPRIMER")).toBe(1);
  });

  it("nothing recent: nothing changes", async () => {
    const { store } = await setup();
    await store.run(expense(TX, 1));
    expect(await store.keepOwnUnsent(wall + 1)).toBe(1);
    expect(store.outboxCount).toBe(1);
  });
});
