// The 12 words this browser made (a new Pocket on the web, a rotation that
// made new ones): kept so _Les noter_ and _Réglages › Mots de récupération_
// show them again, sealed like the data key (local/key.ts): by a
// non-extractable AES-GCM key this browser generated, in IndexedDB; or in
// memory only when the browser isn't remembered. `noted` is set once three
// words were typed back or the kit printed. Nothing here logs a word.
import { type Id, utf8Decode, utf8Encode } from "@pocket/shared";
import {
  defaultIndexedDb,
  openDatabase,
  requestResult,
  writeTransaction,
} from "@/local/idb";

export const phraseDatabaseName = "pocket-phrases";
const STORE = "phrases";
const NONCE_BYTES = 12;

export type KeptPhrase = { words: string[]; noted: boolean };

type Sealed = { wrappingKey: CryptoKey; nonce: Uint8Array; sealed: Uint8Array };

const buf = (b: Uint8Array) => b as Uint8Array<ArrayBuffer>;
const aadOf = (pocketId: Id) =>
  buf(utf8Encode(`pocket/web-phrase/v1|${pocketId}`));

export class PhraseVault {
  private readonly idb: IDBFactory;
  private readonly crypto: Crypto;
  private readonly memory = new Map<Id, KeptPhrase>();
  private db: Promise<IDBDatabase> | null = null;

  constructor(options: { indexedDB?: IDBFactory; crypto?: Crypto } = {}) {
    this.idb = options.indexedDB ?? defaultIndexedDb();
    this.crypto = options.crypto ?? globalThis.crypto;
  }

  async keep(
    pocketId: Id,
    words: readonly string[],
    { remember, noted = false }: { remember: boolean; noted?: boolean },
  ): Promise<void> {
    const kept: KeptPhrase = { words: [...words], noted };
    if (!remember) {
      this.memory.set(pocketId, kept);
      await this.removeStored(pocketId);
      return;
    }
    const wrappingKey = await this.crypto.subtle.generateKey(
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"],
    );
    const nonce = this.crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
    const sealed = new Uint8Array(
      await this.crypto.subtle.encrypt(
        { name: "AES-GCM", iv: nonce, additionalData: aadOf(pocketId) },
        wrappingKey,
        buf(utf8Encode(JSON.stringify(kept))),
      ),
    );
    const entry: Sealed = { wrappingKey, nonce, sealed };
    const db = await this.database();
    await writeTransaction(db, [STORE], (tx) => {
      tx.objectStore(STORE).put(entry, pocketId);
    });
    this.memory.delete(pocketId);
  }

  /** This Pocket's words on this browser, or null. */
  async read(pocketId: Id): Promise<KeptPhrase | null> {
    const held = this.memory.get(pocketId);
    if (held) return { words: [...held.words], noted: held.noted };
    const db = await this.database();
    const entry = (await requestResult(
      db.transaction([STORE], "readonly").objectStore(STORE).get(pocketId),
    )) as Sealed | undefined;
    if (!entry) return null;
    try {
      const plain = await this.crypto.subtle.decrypt(
        {
          name: "AES-GCM",
          iv: buf(entry.nonce),
          additionalData: aadOf(pocketId),
        },
        entry.wrappingKey,
        buf(entry.sealed),
      );
      const kept = JSON.parse(utf8Decode(new Uint8Array(plain))) as KeptPhrase;
      return Array.isArray(kept.words) && kept.words.length === 12
        ? { words: kept.words, noted: kept.noted === true }
        : null;
    } catch {
      return null;
    }
  }

  /** Three words typed back, or the kit printed: the banner goes. */
  async markNoted(pocketId: Id): Promise<void> {
    const kept = await this.read(pocketId);
    if (!kept) return;
    const remembered = !this.memory.has(pocketId);
    await this.keep(pocketId, kept.words, {
      remember: remembered,
      noted: true,
    });
  }

  async forget(pocketId: Id): Promise<void> {
    this.memory.delete(pocketId);
    await this.removeStored(pocketId);
  }

  private async removeStored(pocketId: Id): Promise<void> {
    const db = await this.database();
    await writeTransaction(db, [STORE], (tx) => {
      tx.objectStore(STORE).delete(pocketId);
    });
  }

  private database(): Promise<IDBDatabase> {
    this.db ??= openDatabase(this.idb, phraseDatabaseName, 1, (db) => {
      db.createObjectStore(STORE);
    });
    return this.db;
  }
}

let shared: PhraseVault | null = null;
/** The page's vault (one per tab, so a not-remembered phrase survives navigation). */
export function phraseVault(): PhraseVault {
  shared ??= new PhraseVault();
  return shared;
}
