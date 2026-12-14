// `LocalStore.discardOutbox` (local-first plan, Task LO2; design §8.3): a
// device whose changes can't be sent any more (sync turned off elsewhere)
// deletes them only with the typed SUPPRIMER; the records it holds stay.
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
});

const ctx: StoreContext = {
  pocketId: TEST_POCKET_ID,
  deviceId: DEVICE,
  wallMs: () => Date.parse("2026-12-12T09:00:00.000Z"),
  today: () => "2026-12-12" as IsoDate,
  newId: () => "0193a5b2-7c00-7000-8000-00000000aaaa" as Id,
};

async function setup() {
  const p = testProvider();
  const keys = await deriveKeys(p, bytes(V.dataKey), V.epoch);
  const adapter = new MemoryAdapter();
  const store = await LocalStore.open(adapter, p, keys, ctx);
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
