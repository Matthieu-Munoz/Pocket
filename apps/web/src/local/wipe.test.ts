// Sign-out and deletion wipe this browser's copy (design §8.5): the store's
// database and the remembered key, nothing of another Pocket's.
import { hexToBytes, type Id } from "@pocket/shared";
import { CRYPTO_VECTORS } from "@pocket/shared/crypto/vectors";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { IndexedDbAdapter, storeDatabaseName } from "./adapter";
import { KeyStore } from "./key";
import { unsentInBrowser, wipeBrowserStore } from "./wipe";

const POCKET = CRYPTO_VECTORS.pocketId as Id;
const OTHER = "0193a5b2-7c00-7000-8000-0000000000ff" as Id;
const key = { dataKey: hexToBytes(CRYPTO_VECTORS.dataKey), epoch: 1 };

describe("wipeBrowserStore", () => {
  it("deletes the Pocket's store and forgets its key, and only its own", async () => {
    const idb = new IDBFactory();
    const adapter = new IndexedDbAdapter(POCKET, {
      indexedDB: idb,
      keyRange: IDBKeyRange,
    });
    await adapter.open();
    const keys = new KeyStore({ indexedDB: idb });
    await keys.keep(POCKET, key, { remember: true });
    await keys.keep(OTHER, key, { remember: true });
    keys.close();

    // The open connection closes when the deletion asks (another tab's).
    await wipeBrowserStore(POCKET, idb);

    const names = (await idb.databases()).map((d) => d.name);
    expect(names).not.toContain(storeDatabaseName(POCKET));
    const after = new KeyStore({ indexedDB: idb });
    expect(await after.recall(POCKET)).toBeNull();
    expect(await after.recall(OTHER)).not.toBeNull();
    after.close();
  });
});

describe("unsentInBrowser", () => {
  const row = (n: number) => ({
    slot: Uint8Array.of(n),
    hlc: `0000000000000-000${n}-x`,
    epoch: 1,
    blob: Uint8Array.of(n),
  });

  it("counts the store's outbox, what no relay has yet", async () => {
    const idb = new IDBFactory();
    const adapter = new IndexedDbAdapter(POCKET, {
      indexedDB: idb,
      keyRange: IDBKeyRange,
    });
    await adapter.open();
    expect(await unsentInBrowser(POCKET, idb)).toBe(0);
    await adapter.commit({ outboxPut: [row(1), row(2)] as never });
    // Counted while the leader holds the store open.
    expect(await unsentInBrowser(POCKET, idb)).toBe(2);
    adapter.close();
  });

  it("is 0 for a Pocket this browser never opened, and creates nothing", async () => {
    const idb = new IDBFactory();
    expect(await unsentInBrowser(OTHER, idb)).toBe(0);
    const names = (await idb.databases()).map((d) => d.name);
    expect(names).not.toContain(storeDatabaseName(OTHER));
  });
});
