// Sign-out and deletion wipe this browser's copy (design §8.5): the store's
// database and the remembered key, nothing of another Pocket's.
import { hexToBytes, type Id } from "@pocket/shared";
import { CRYPTO_VECTORS } from "@pocket/shared/crypto/vectors";
import { IDBFactory, IDBKeyRange } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { forgetfulKey } from "@/keys/remember";
import { rotationKeyId, rotationStateItem } from "@/keys/rotation-key";
import { PhraseVault } from "@/keys/vault";
import { IndexedDbAdapter, storeDatabaseName } from "./adapter";
import { pendingEnvelopeItem } from "./first-envelope";
import { KeyStore } from "./key";
import {
  outboxRevision,
  StoreKeptError,
  unsentInBrowser,
  wipeBrowserStore,
} from "./wipe";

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

  it("forgets the words made here, an unfinished rotation and the Pocket's marks, and only its own", async () => {
    const idb = new IDBFactory();
    const words = Array.from({ length: 12 }, (_, i) => `mot${i}`);
    const vault = new PhraseVault({ indexedDB: idb });
    await vault.keep(POCKET, words, { remember: true });
    await vault.keep(OTHER, words, { remember: true });
    const keys = new KeyStore({ indexedDB: idb });
    await keys.keep(rotationKeyId(POCKET), key, { remember: true });
    await keys.keep(rotationKeyId(OTHER), key, { remember: true });
    keys.close();
    const items = new Map<string, string>();
    const storage = {
      getItem: (k: string) => items.get(k) ?? null,
      removeItem: (k: string) => void items.delete(k),
    };
    for (const id of [POCKET, OTHER]) {
      items.set(rotationStateItem(id), "{}");
      items.set(pendingEnvelopeItem(id), "1");
      items.set(`pocket.turnedOffHere.${id}`, "{}");
      items.set(forgetfulKey(id), "1");
    }

    await wipeBrowserStore(POCKET, idb, storage);

    const read = new PhraseVault({ indexedDB: idb });
    expect(await read.read(POCKET)).toBeNull();
    expect((await read.read(OTHER))?.words).toEqual(words);
    const after = new KeyStore({ indexedDB: idb });
    expect(await after.recall(rotationKeyId(POCKET))).toBeNull();
    expect(await after.recall(rotationKeyId(OTHER))).not.toBeNull();
    after.close();
    // A browser that keeps nothing still keeps nothing.
    expect([...items.keys()].sort()).toEqual(
      [
        forgetfulKey(POCKET),
        ...[OTHER].flatMap((id) => [
          rotationStateItem(id),
          pendingEnvelopeItem(id),
          `pocket.turnedOffHere.${id}`,
          forgetfulKey(id),
        ]),
      ].sort(),
    );
  });
});

describe("unsentInBrowser", () => {
  const row = (n: number) => ({
    slot: Uint8Array.of(n),
    hlc: `0000000000000-000${n}-x`,
    epoch: 1,
    blob: Uint8Array.of(n),
  });

  it.each(["kept", "replaced", "sent"] as const)(
    "checks the typed confirmation against a %s outbox slot",
    async (action) => {
      const idb = new IDBFactory();
      const adapter = new IndexedDbAdapter(POCKET, {
        indexedDB: idb,
        keyRange: IDBKeyRange,
      });
      await adapter.open();
      const keys = new KeyStore({ indexedDB: idb });
      await keys.keep(POCKET, key, { remember: true });
      keys.close();
      await adapter.commit({ outboxPut: [row(1)] } as never);
      const through = await outboxRevision(POCKET, idb);
      expect(through).toBe(1);
      if (action !== "kept")
        await adapter.commit({
          outboxPut: [{ ...row(2), slot: row(1).slot }],
        } as never);
      if (action === "sent")
        await adapter.commit({ outboxDelete: [row(1).slot] } as never);
      const wiped = wipeBrowserStore(POCKET, idb, null, { through });
      // An edit made after the confirmation stays, and that is said.
      if (action === "replaced")
        await expect(wiped).rejects.toBeInstanceOf(StoreKeptError);
      else await wiped;
      const after = new KeyStore({ indexedDB: idb });
      expect(await after.recall(POCKET)).toBeNull();
      after.close();
      const database = (await idb.databases()).find(
        (db) => db.name === storeDatabaseName(POCKET),
      );
      if (action === "replaced") {
        expect(database?.version).toBe(1);
        expect(await unsentInBrowser(POCKET, idb)).toBe(1);
        expect(await outboxRevision(POCKET, idb)).toBe(2);
      } else expect(database).toBeUndefined();
    },
  );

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
