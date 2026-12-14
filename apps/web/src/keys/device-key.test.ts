// This browser's own pair: made once, kept sealed, the same one after a reload.
import { webCryptoProvider } from "@pocket/shared";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { requestResult } from "@/local/idb";
import { deviceKeyCookie } from "./device-cookie";
import { DeviceKeyStore, deviceKeyDatabaseName } from "./device-key";

const provider = webCryptoProvider(crypto);

describe("DeviceKeyStore", () => {
  it("keeps the private key, so the same pair comes back after a reload", async () => {
    const idb = new IDBFactory();
    const first = await new DeviceKeyStore({ indexedDB: idb }).pair(provider);
    const again = await new DeviceKeyStore({ indexedDB: idb }).pair(provider);
    expect(again.publicKey).toEqual(first.publicKey);
    // The kept private half is the registered public key's.
    const peer = await provider.x25519.generate();
    expect(
      await provider.x25519.shared(again.privateKey, peer.publicKey),
    ).toEqual(await provider.x25519.shared(peer.privateKey, first.publicKey));
  });

  it("two tabs making it at once keep one pair, the first one kept", async () => {
    const idb = new IDBFactory();
    const pairs = await Promise.all(
      Array.from({ length: 3 }, () =>
        new DeviceKeyStore({ indexedDB: idb }).pair(provider),
      ),
    );
    const again = await new DeviceKeyStore({ indexedDB: idb }).pair(provider);
    for (const p of pairs) expect(p.publicKey).toEqual(again.publicKey);
  });

  it("never keeps the key bytes in clear", async () => {
    const idb = new IDBFactory();
    await new DeviceKeyStore({ indexedDB: idb }).pair(provider);
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const r = idb.open(deviceKeyDatabaseName);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
    const raw = (await requestResult(
      db.transaction(["keys"]).objectStore("keys").get("device"),
    )) as { sealed: Uint8Array; wrappingKey: CryptoKey };
    db.close();
    expect(raw.sealed.length).toBe(48 + 16);
    expect(raw.wrappingKey.extractable).toBe(false);
  });

  it("the cookie carries the public key only", () => {
    expect(deviceKeyCookie("abc", true)).toBe(
      "pocket_device_key=abc; Path=/; Max-Age=31536000; SameSite=Lax; Secure",
    );
  });
});
