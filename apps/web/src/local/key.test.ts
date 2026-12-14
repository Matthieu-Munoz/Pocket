// The web's data key (design §6.2): remembered as the data key wrapped by a
// non-extractable AES-GCM key in IndexedDB, or kept in memory only.
import {
  bytesToBase64url,
  bytesToHex,
  hexToBytes,
  type Id,
} from "@pocket/shared";
import { CRYPTO_VECTORS } from "@pocket/shared/crypto/vectors";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pageDevKey } from "./dev-key";
import { requestResult } from "./idb";
import { KeyStore, keyDatabaseName, parseDevKey, rememberKeyIn } from "./key";

const POCKET = CRYPTO_VECTORS.pocketId as Id;
const OTHER = "0193a5b2-7c00-7000-8000-000000000002" as Id;
const dataKey = () => hexToBytes(CRYPTO_VECTORS.dataKey);

/** Everything stored for `pocketId`, raw. */
async function storedEntry(idb: IDBFactory, pocketId: Id) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = idb.open(keyDatabaseName);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  const value = await requestResult(
    db.transaction(["keys"]).objectStore("keys").get(pocketId),
  );
  db.close();
  return value as Record<string, unknown> | undefined;
}

describe("KeyStore", () => {
  it("remembers the data key wrapped, never in clear, and recalls it after a reload", async () => {
    const idb = new IDBFactory();
    await new KeyStore({ indexedDB: idb }).keep(
      POCKET,
      { dataKey: dataKey(), epoch: 1 },
      { remember: true },
    );

    const entry = await storedEntry(idb, POCKET);
    expect(entry).toBeDefined();
    const wrapping = entry?.wrappingKey as CryptoKey;
    expect(wrapping.extractable).toBe(false);
    expect(wrapping.algorithm).toMatchObject({ name: "AES-GCM", length: 256 });
    await expect(crypto.subtle.exportKey("raw", wrapping)).rejects.toThrow();
    const stored = JSON.stringify(entry, (_k, v) =>
      v instanceof Uint8Array ? bytesToHex(v) : v,
    );
    expect(stored).not.toContain(CRYPTO_VECTORS.dataKey);

    // A reload: a new KeyStore, nothing in memory.
    const recalled = await new KeyStore({ indexedDB: idb }).recall(POCKET);
    expect(recalled && bytesToHex(recalled.dataKey)).toBe(
      CRYPTO_VECTORS.dataKey,
    );
    expect(recalled?.epoch).toBe(1);
    expect(await new KeyStore({ indexedDB: idb }).recall(OTHER)).toBeNull();
  });

  it("not remembered: kept in memory only, gone after a reload, and an earlier remembered copy is removed", async () => {
    const idb = new IDBFactory();
    const keys = new KeyStore({ indexedDB: idb });
    await keys.keep(
      POCKET,
      { dataKey: dataKey(), epoch: 1 },
      { remember: true },
    );
    await keys.keep(
      POCKET,
      { dataKey: dataKey(), epoch: 2 },
      { remember: false },
    );
    expect((await keys.recall(POCKET))?.epoch).toBe(2);
    expect(await storedEntry(idb, POCKET)).toBeUndefined();
    expect(await new KeyStore({ indexedDB: idb }).recall(POCKET)).toBeNull();
  });

  it("forget removes both copies", async () => {
    const idb = new IDBFactory();
    const keys = new KeyStore({ indexedDB: idb });
    await keys.keep(
      POCKET,
      { dataKey: dataKey(), epoch: 1 },
      { remember: true },
    );
    await keys.forget(POCKET);
    expect(await keys.recall(POCKET)).toBeNull();
    expect(await new KeyStore({ indexedDB: idb }).recall(POCKET)).toBeNull();
  });

  it("a wrapped key moved to another Pocket or epoch doesn't open (the AAD binds both)", async () => {
    const idb = new IDBFactory();
    await new KeyStore({ indexedDB: idb }).keep(
      POCKET,
      { dataKey: dataKey(), epoch: 1 },
      { remember: true },
    );
    const entry = await storedEntry(idb, POCKET);
    const db = await new Promise<IDBDatabase>((resolve) => {
      const r = idb.open(keyDatabaseName);
      r.onsuccess = () => resolve(r.result);
    });
    const tx = db.transaction(["keys"], "readwrite");
    tx.objectStore("keys").put(entry, OTHER);
    tx.objectStore("keys").put({ ...entry, epoch: 2 }, POCKET);
    await new Promise((r) => {
      tx.oncomplete = r;
    });
    db.close();
    const keys = new KeyStore({ indexedDB: idb });
    expect(await keys.recall(OTHER)).toBeNull();
    expect(await keys.recall(POCKET)).toBeNull();
  });

  it("rememberKeyIn (self-contained: the E2E suite runs it in a page) writes what recall opens, from plain numbers", async () => {
    const idb = new IDBFactory();
    // As `page.evaluate` passes it: plain JSON, the page's globals by default.
    const source = rememberKeyIn.toString();
    expect(source).not.toMatch(
      /\bKEYS\b|keyDatabaseName|aadOf|NONCE_BYTES|utf8Encode|writeTransaction/,
    );
    await rememberKeyIn(
      { pocketId: POCKET, epoch: 2, dataKey: [...dataKey()] },
      idb,
      globalThis.crypto,
    );
    const back = await new KeyStore({ indexedDB: idb }).recall(POCKET);
    expect(back && bytesToHex(back.dataKey)).toBe(CRYPTO_VECTORS.dataKey);
    expect(back?.epoch).toBe(2);
    const entry = await storedEntry(idb, POCKET);
    expect(JSON.stringify(entry)).not.toContain(CRYPTO_VECTORS.dataKey);
  });

  it("refuses a data key that isn't 32 bytes", async () => {
    const keys = new KeyStore({ indexedDB: new IDBFactory() });
    await expect(
      keys.keep(
        POCKET,
        { dataKey: new Uint8Array(16), epoch: 1 },
        { remember: true },
      ),
    ).rejects.toThrow();
  });
});

describe("POCKET_DEV_KEY", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });
  const devKey = bytesToBase64url(dataKey());

  it("parses as the 32-byte data key of epoch 1 (base64url)", () => {
    const key = parseDevKey(devKey);
    expect(key && bytesToHex(key.dataKey)).toBe(CRYPTO_VECTORS.dataKey);
    expect(key?.epoch).toBe(1);
    expect(parseDevKey("dGVzdA")).toBeNull();
    expect(parseDevKey("not base64!")).toBeNull();
    expect(parseDevKey(null)).toBeNull();
  });

  it("reaches the page outside production", () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("POCKET_DEV_KEY", devKey);
    expect(pageDevKey()).toBe(devKey);
  });

  it("is refused in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("POCKET_DEV_KEY", devKey);
    expect(pageDevKey()).toBeNull();
  });
});
