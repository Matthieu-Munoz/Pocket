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
  type BrowserSession,
  forgetAtSignOut,
  pageSession,
  SignedOutError,
  signOutsKey,
  writeUnlessSignedOut,
} from "./browser-session";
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
/** A Pocket's entry: its key, and the one its store is moving to (`keepNext`). */
type Entry = Partial<Wrapped> & { next?: Wrapped };

const aadOf = (pocketId: Id, epoch: number) =>
  utf8Encode(`pocket/web-key/v1|${pocketId}|${epoch}`);

// TypeScript's DOM types want an ArrayBuffer-backed view.
const buf = (b: Uint8Array) => b as Uint8Array<ArrayBuffer>;

export type KeyStoreOptions = {
  indexedDB?: IDBFactory;
  crypto?: Crypto;
  session?: BrowserSession;
};

export class KeyStore {
  private readonly idb: IDBFactory;
  private readonly crypto: Crypto;
  private readonly session: BrowserSession;
  private readonly memory = new Map<Id, DataKey>();
  private db: Promise<IDBDatabase> | null = null;

  constructor(options: KeyStoreOptions = {}) {
    this.idb = options.indexedDB ?? defaultIndexedDb();
    this.crypto = options.crypto ?? globalThis.crypto;
    this.session = options.session ?? pageSession;
  }

  /** Notes the browser's session for this Pocket: a sign-out after this ends every write below. */
  async begin(pocketId: Id): Promise<void> {
    await this.noted(pocketId);
  }

  /**
   * Keeps the key under `id`: wrapped in IndexedDB, or in memory only (and
   * any remembered copy removed). `of` is the Pocket whose sign-out ends it
   * (`id` itself for the Pocket's own key). Throws `SignedOutError`, nothing
   * kept, once this browser signed out of it.
   */
  async keep(
    id: Id,
    key: DataKey,
    { remember, of = id }: KeepOptions,
  ): Promise<void> {
    if (key.dataKey.length !== 32) throw new Error("key: not a data key");
    this.session.check(of);
    if (!remember) {
      await this.write(of, (entries) => entries.delete(id));
      this.session.check(of);
      this.memory.set(id, copy(key));
      return;
    }
    await this.remember(id, of, key, false);
    this.memory.delete(id);
  }

  /**
   * The key this Pocket's store is about to move to, kept beside the current
   * one until `keep` replaces both: killed in between, the store's own mark
   * says which one opens it (`TabStore`).
   */
  async keepNext(pocketId: Id, key: DataKey): Promise<void> {
    this.session.check(pocketId);
    await this.remember(pocketId, pocketId, key, true);
  }

  private async remember(
    id: Id,
    of: Id,
    key: DataKey,
    next: boolean,
  ): Promise<void> {
    const signOuts = { key: signOutsKey(of), noted: await this.noted(of) };
    const kept = await rememberKeyIn(
      {
        pocketId: id,
        epoch: key.epoch,
        dataKey: key.dataKey,
        next,
        signOuts,
      },
      this.idb,
      this.crypto,
    );
    if (!kept) throw new SignedOutError();
  }

  /** The key under `id`: from memory, else unwrapped from IndexedDB; null when this browser has none. */
  async recall(id: Id): Promise<DataKey | null> {
    const held = this.memory.get(id);
    if (held) return copy(held);
    const entry = await this.entry(id);
    return entry?.sealed ? this.unwrap(id, entry as Wrapped) : null;
  }

  /** The key `keepNext` kept, or null. */
  async recallNext(pocketId: Id): Promise<DataKey | null> {
    const next = (await this.entry(pocketId))?.next;
    return next ? this.unwrap(pocketId, next) : null;
  }

  private async unwrap(id: Id, entry: Wrapped): Promise<DataKey | null> {
    try {
      const plain = await this.crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: buf(entry.nonce),
          additionalData: buf(aadOf(id, entry.epoch)),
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

  /** Forgets the key under `id`, in memory and in IndexedDB. */
  async forget(id: Id): Promise<void> {
    this.memory.delete(id);
    const db = await this.database();
    await writeTransaction(db, [KEYS], (tx) => {
      tx.objectStore(KEYS).delete(id);
    });
  }

  /** The sign-out: the Pocket's key and `others` go, and no page already open keeps one again. */
  async signOut(pocketId: Id, others: readonly Id[] = []): Promise<void> {
    const ids = [pocketId, ...others];
    for (const id of ids) this.memory.delete(id);
    await forgetAtSignOut(await this.database(), KEYS, pocketId, ids);
  }

  close(): void {
    const db = this.db;
    this.db = null;
    db?.then((d) => d.close()).catch(() => undefined);
  }

  private async entry(id: Id): Promise<Entry | undefined> {
    const db = await this.database();
    return requestResult(
      db.transaction([KEYS], "readonly").objectStore(KEYS).get(id),
    );
  }

  private noted(pocketId: Id): Promise<number> {
    return this.session.noteOf(KEYS, pocketId, async () => {
      const db = await this.database();
      const now = await requestResult(
        db
          .transaction([KEYS], "readonly")
          .objectStore(KEYS)
          .get(signOutsKey(pocketId)),
      );
      return (now as number | undefined) ?? 0;
    });
  }

  private async write(
    of: Id,
    write: (entries: IDBObjectStore) => void,
  ): Promise<void> {
    const noted = await this.noted(of);
    await writeUnlessSignedOut(await this.database(), KEYS, of, noted, write);
  }

  private database(): Promise<IDBDatabase> {
    this.db ??= openDatabase(this.idb, keyDatabaseName, 1, (db) => {
      db.createObjectStore(KEYS);
    });
    return this.db;
  }
}

export type KeepOptions = { remember: boolean; of?: Id };

/**
 * Remembers a data key for `pocketId` in a browser's IndexedDB as `keep`
 * does with _Se souvenir de ce navigateur_ (the layout `recall` reads: the
 * key sealed by a non-extractable AES-GCM key generated here, its AAD
 * binding the Pocket and the epoch). Self-contained: it reads only its
 * arguments and the globals it is given, so the E2E suite runs this very
 * function in a page (`page.evaluate(rememberKeyIn, …)`) to put the test
 * key where a pairing leaves it, the production build refusing
 * POCKET_DEV_KEY.
 *
 * `next` keeps it beside the current key instead of in its place. With
 * `signOuts`, nothing lands, and it resolves false, when the Pocket's count
 * of sign-outs is no longer the one noted.
 */
export async function rememberKeyIn(
  key: {
    pocketId: string;
    epoch: number;
    dataKey: Uint8Array | readonly number[];
    next?: boolean;
    signOuts?: { key: string; noted: number };
  },
  idb: IDBFactory = indexedDB,
  webCrypto: Crypto = crypto,
): Promise<boolean> {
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
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(["keys"], "readwrite");
      const keys = tx.objectStore("keys");
      const entry = { epoch: key.epoch, wrappingKey, nonce, sealed };
      let signedOut = false;
      const held = keys.get(key.pocketId);
      const outs = key.signOuts ? keys.get(key.signOuts.key) : null;
      (outs ?? held).onsuccess = () => {
        if (outs && (outs.result ?? 0) !== key.signOuts?.noted) {
          signedOut = true;
          tx.abort();
          return;
        }
        keys.put(
          key.next ? { ...held.result, next: entry } : entry,
          key.pocketId,
        );
      };
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => (signedOut ? resolve(false) : reject(tx.error));
      tx.onabort = () => (signedOut ? resolve(false) : reject(tx.error));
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
