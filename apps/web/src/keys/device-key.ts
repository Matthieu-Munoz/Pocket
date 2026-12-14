// This browser's own X25519 pair (local-first design §5.4, §6.6), made and
// kept here only: its PKCS#8 bytes sealed by a non-extractable AES-GCM key
// this browser generated, in IndexedDB (as the words are, vault.ts). One
// pair per browser, across sign-outs: the server registers it from the
// cookie that carries its public key (device-cookie.ts, read by
// `KeyRoot`), so the page after a sign-in mounts once; the pairing code
// carries it, so the approving phone names this browser by its label.
import {
  type CryptoProvider,
  type DeviceKeyPair,
  newDeviceKey,
  openDeviceKey,
} from "@pocket/shared";
import {
  defaultIndexedDb,
  openDatabase,
  requestResult,
  writeTransaction,
} from "@/local/idb";

export const deviceKeyDatabaseName = "pocket-device";
const STORE = "keys";
const ENTRY = "device";
const AAD = new TextEncoder().encode("pocket/web-device-key/v1");

type Sealed = { wrappingKey: CryptoKey; nonce: Uint8Array; sealed: Uint8Array };
const buf = (b: Uint8Array) => b as Uint8Array<ArrayBuffer>;

export class DeviceKeyStore {
  private readonly idb: IDBFactory;
  private readonly crypto: Crypto;
  private db: Promise<IDBDatabase> | null = null;

  constructor(options: { indexedDB?: IDBFactory; crypto?: Crypto } = {}) {
    this.idb = options.indexedDB ?? defaultIndexedDb();
    this.crypto = options.crypto ?? globalThis.crypto;
  }

  /**
   * The kept pair, or a new one made and kept now. Two tabs making it at
   * once keep one: the first kept wins (`add`), the other reads it back.
   */
  async pair(p: CryptoProvider): Promise<DeviceKeyPair> {
    const kept = await this.read();
    if (kept) {
      try {
        return await openDeviceKey(p, kept);
      } catch {
        // Unreadable bytes: a new pair below, in their place.
      }
    }
    const made = await newDeviceKey(p);
    try {
      await this.keep(made.pkcs8, kept === null ? "add" : "put");
    } catch (error) {
      const first = kept === null ? await this.read() : null;
      if (!first) throw error;
      return openDeviceKey(p, first);
    } finally {
      made.pkcs8.fill(0);
    }
    return { publicKey: made.publicKey, privateKey: made.privateKey };
  }

  private async keep(pkcs8: Uint8Array, how: "add" | "put"): Promise<void> {
    const wrappingKey = await this.crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
    const nonce = this.crypto.getRandomValues(new Uint8Array(12));
    const sealed = new Uint8Array(
      await this.crypto.subtle.encrypt(
        { name: "AES-GCM", iv: nonce, additionalData: AAD },
        wrappingKey,
        buf(pkcs8),
      ),
    );
    const entry: Sealed = { wrappingKey, nonce, sealed };
    const db = await this.database();
    await writeTransaction(db, [STORE], (tx) => {
      tx.objectStore(STORE)[how](entry, ENTRY);
    });
  }

  private async read(): Promise<Uint8Array | null> {
    const db = await this.database();
    const entry = (await requestResult(
      db.transaction([STORE], "readonly").objectStore(STORE).get(ENTRY),
    )) as Sealed | undefined;
    if (!entry) return null;
    try {
      return new Uint8Array(
        await this.crypto.subtle.decrypt(
          { name: "AES-GCM", iv: buf(entry.nonce), additionalData: AAD },
          entry.wrappingKey,
          buf(entry.sealed),
        ),
      );
    } catch {
      return null;
    }
  }

  private database(): Promise<IDBDatabase> {
    this.db ??= openDatabase(this.idb, deviceKeyDatabaseName, 1, (db) => {
      db.createObjectStore(STORE);
    });
    return this.db;
  }
}
