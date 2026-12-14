// The web's data key (design §6.2; plan, Task WS1). Remembered (_Se souvenir
// de ce navigateur_, the default): the data key sealed by a non-extractable
// AES-GCM key that this browser generated and keeps in IndexedDB, so a script
// can use it but never copy it out. Not remembered: in this tab's memory
// only, gone at the next reload.
//
// WebCrypto directly, not the `CryptoProvider`: the wrapping key must be
// generated inside the browser (`generateKey`, never raw bytes in JS), which
// the provider's narrow interface doesn't offer. Nothing here logs a key.
import { base64urlToBytes, type Id, utf8Encode } from "@pocket/shared";
import {
  defaultIndexedDb,
  openDatabase,
  requestResult,
  writeTransaction,
} from "./idb";

/** One epoch's data key, raw (32 bytes). Never logged, never sent. */
export type DataKey = { dataKey: Uint8Array; epoch: number };

export const keyDatabaseName = "pocket-keys";
const KEYS = "keys";

type Wrapped = {
  epoch: number;
  wrappingKey: CryptoKey;
  nonce: Uint8Array;
  sealed: Uint8Array;
};

const aadOf = (pocketId: Id, epoch: number) =>
  utf8Encode(`pocket/web-key/v1|${pocketId}|${epoch}`);

// TypeScript's DOM types want an ArrayBuffer-backed view.
const buf = (b: Uint8Array) => b as Uint8Array<ArrayBuffer>;

export type KeyStoreOptions = { indexedDB?: IDBFactory; crypto?: Crypto };

export class KeyStore {
  private readonly idb: IDBFactory;
  private readonly crypto: Crypto;
  private readonly memory = new Map<Id, DataKey>();
  private db: Promise<IDBDatabase> | null = null;

  constructor(options: KeyStoreOptions = {}) {
    this.idb = options.indexedDB ?? defaultIndexedDb();
    this.crypto = options.crypto ?? globalThis.crypto;
  }

  /** Keeps the key for this Pocket: wrapped in IndexedDB, or in memory only (and any remembered copy removed). */
  async keep(
    pocketId: Id,
    key: DataKey,
    { remember }: { remember: boolean },
  ): Promise<void> {
    if (key.dataKey.length !== 32) throw new Error("key: not a data key");
    if (!remember) {
      await this.removeStored(pocketId);
      this.memory.set(pocketId, copy(key));
      return;
    }
    await rememberKeyIn(
      { pocketId, epoch: key.epoch, dataKey: key.dataKey },
      this.idb,
      this.crypto,
    );
    this.memory.delete(pocketId);
  }

  /** The key of this Pocket: from memory, else unwrapped from IndexedDB; null when this browser has none. */
  async recall(pocketId: Id): Promise<DataKey | null> {
    const held = this.memory.get(pocketId);
    if (held) return copy(held);
    const db = await this.database();
    const entry = (await requestResult(
      db.transaction([KEYS], "readonly").objectStore(KEYS).get(pocketId),
    )) as Wrapped | undefined;
    if (!entry) return null;
    try {
      const plain = await this.crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: buf(entry.nonce),
          additionalData: buf(aadOf(pocketId, entry.epoch)),
        },
        entry.wrappingKey,
        buf(entry.sealed),
      );
      return { dataKey: new Uint8Array(plain), epoch: entry.epoch };
    } catch {
      // Moved or altered: as if none (the unlock screens take over).
      return null;
    }
  }

  /** Forgets this Pocket's key, in memory and in IndexedDB (sign-out, revoked). */
  async forget(pocketId: Id): Promise<void> {
    this.memory.delete(pocketId);
    await this.removeStored(pocketId);
  }

  close(): void {
    const db = this.db;
    this.db = null;
    db?.then((d) => d.close()).catch(() => undefined);
  }

  private async removeStored(pocketId: Id): Promise<void> {
    const db = await this.database();
    await writeTransaction(db, [KEYS], (tx) => {
      tx.objectStore(KEYS).delete(pocketId);
    });
  }

  private database(): Promise<IDBDatabase> {
    this.db ??= openDatabase(this.idb, keyDatabaseName, 1, (db) => {
      db.createObjectStore(KEYS);
    });
    return this.db;
  }
}

/**
 * Remembers a data key for `pocketId` in a browser's IndexedDB as `keep`
 * does with _Se souvenir de ce navigateur_ (the layout `recall` reads: the
 * key sealed by a non-extractable AES-GCM key generated here, its AAD
 * binding the Pocket and the epoch). Self-contained: it reads only its
 * arguments and the globals it is given, so the E2E suite runs this very
 * function in a page (`page.evaluate(rememberKeyIn, …)`) to put the test
 * key where a pairing leaves it, the production build refusing
 * POCKET_DEV_KEY.
 */
export async function rememberKeyIn(
  key: {
    pocketId: string;
    epoch: number;
    dataKey: Uint8Array | readonly number[];
  },
  idb: IDBFactory = indexedDB,
  webCrypto: Crypto = crypto,
): Promise<void> {
  const raw = new Uint8Array(key.dataKey);
  if (raw.length !== 32) throw new Error("key: not a data key");
  const wrappingKey = await webCrypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const nonce = webCrypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(
    await webCrypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv: nonce,
        additionalData: new TextEncoder().encode(
          `pocket/web-key/v1|${key.pocketId}|${key.epoch}`,
        ),
      },
      wrappingKey,
      raw,
    ),
  );
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = idb.open("pocket-keys", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("keys");
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(["keys"], "readwrite");
      tx.objectStore("keys").put(
        { epoch: key.epoch, wrappingKey, nonce, sealed },
        key.pocketId,
      );
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

const copy = (key: DataKey): DataKey => ({
  dataKey: key.dataKey.slice(),
  epoch: key.epoch,
});

/**
 * POCKET_DEV_KEY as the page receives it (`pageDevKey`, server side, null in
 * production): base64url of a 32-byte data key, epoch 1. Anything else: null.
 */
export function parseDevKey(text: string | null | undefined): DataKey | null {
  if (!text) return null;
  try {
    const dataKey = base64urlToBytes(text.trim());
    return dataKey.length === 32 ? { dataKey, epoch: 1 } : null;
  } catch {
    return null;
  }
}
