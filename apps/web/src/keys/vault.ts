// The 12 words this browser made (a new Pocket on the web, a rotation that
// made new ones): kept so _Les noter_ and _Réglages › Mots de récupération_
// show them again, sealed like the data key (local/key.ts): by a
// non-extractable AES-GCM key this browser generated, in IndexedDB; or, when
// the browser isn't remembered, in the memory of the tab that made them, no
// other tab's. `noted` is set by _C’est noté_ or once the kit is printed: a
// change of key waits for it (rotation.ts), and signing out asks while it
// isn't. Nothing here logs a word.
import { type Id, utf8Decode, utf8Encode } from "@pocket/shared";
import {
  type BrowserSession,
  forgetAtSignOut,
  pageSession,
  SignedOutError,
  signOutsKey,
  writeUnlessSignedOut,
} from "@/local/browser-session";
import {
  defaultIndexedDb,
  openDatabase,
  requestResult,
  writeTransaction,
} from "@/local/idb";

export const phraseDatabaseName = "pocket-phrases";
const STORE = "phrases";
const NONCE_BYTES = 12;

/** `doubted`: they didn't open the Pocket's envelope when last checked; no screen shows them as good. */
export type KeptPhrase = {
  words: string[];
  noted: boolean;
  doubted?: boolean;
};

type Sealed = { wrappingKey: CryptoKey; nonce: Uint8Array; sealed: Uint8Array };

const buf = (b: Uint8Array) => b as Uint8Array<ArrayBuffer>;
const aadOf = (pocketId: Id) =>
  buf(utf8Encode(`pocket/web-phrase/v1|${pocketId}`));

export class PhraseVault {
  private readonly idb: IDBFactory;
  private readonly crypto: Crypto;
  private readonly memory = new Map<Id, KeptPhrase>();
  private readonly session: BrowserSession;
  private db: Promise<IDBDatabase> | null = null;

  constructor(
    options: {
      indexedDB?: IDBFactory;
      crypto?: Crypto;
      session?: BrowserSession;
    } = {},
  ) {
    this.idb = options.indexedDB ?? defaultIndexedDb();
    this.crypto = options.crypto ?? globalThis.crypto;
    this.session = options.session ?? pageSession;
  }

  /** Notes the browser's session for this Pocket: a sign-out after this ends every `keep`. */
  async begin(pocketId: Id): Promise<void> {
    await this.signOuts(pocketId);
  }

  /** Keeps the words. Throws `SignedOutError`, nothing kept, once this browser signed out. */
  async keep(
    pocketId: Id,
    words: readonly string[],
    {
      remember,
      noted = false,
      doubted = false,
    }: { remember: boolean; noted?: boolean; doubted?: boolean },
  ): Promise<void> {
    this.session.check(pocketId);
    const signOuts = await this.signOuts(pocketId);
    const kept: KeptPhrase = {
      words: [...words],
      noted,
      ...(doubted ? { doubted } : {}),
    };
    if (!remember) {
      // In memory before the stored ones go: never in neither.
      this.memory.set(pocketId, kept);
      try {
        const db = await this.database();
        await writeUnlessSignedOut(db, STORE, pocketId, signOuts, (entries) =>
          entries.delete(pocketId),
        );
      } catch (error) {
        if (error instanceof SignedOutError) this.memory.delete(pocketId);
        throw error;
      }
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
    await writeUnlessSignedOut(db, STORE, pocketId, signOuts, (entries) =>
      entries.put(entry, pocketId),
    );
    this.memory.delete(pocketId);
  }

  /** The same words kept as the browser now keeps its key (_Se souvenir de ce navigateur_). */
  async follow(
    pocketId: Id,
    { remember }: { remember: boolean },
  ): Promise<void> {
    const kept = await this.read(pocketId);
    if (kept) await this.keep(pocketId, kept.words, { ...kept, remember });
  }

  /** Marks the words as to check, or as good again. */
  async doubt(pocketId: Id, doubted: boolean): Promise<void> {
    const kept = await this.read(pocketId);
    if (!kept || (kept.doubted ?? false) === doubted) return;
    const remember = !this.memory.has(pocketId);
    await this.keep(pocketId, kept.words, { ...kept, remember, doubted });
  }

  /** This Pocket's words on this browser, or null. */
  async read(pocketId: Id): Promise<KeptPhrase | null> {
    const held = this.memory.get(pocketId);
    if (held) return { ...held, words: [...held.words] };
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
        ? {
            words: kept.words,
            noted: kept.noted === true,
            ...(kept.doubted === true ? { doubted: true } : {}),
          }
        : null;
    } catch {
      return null;
    }
  }

  /** _C’est noté_, or the kit printed: the banner goes. */
  async markNoted(pocketId: Id): Promise<void> {
    const kept = await this.read(pocketId);
    if (!kept) return;
    const remembered = !this.memory.has(pocketId);
    await this.keep(pocketId, kept.words, {
      ...kept,
      remember: remembered,
      noted: true,
    });
  }

  async forget(pocketId: Id): Promise<void> {
    this.memory.delete(pocketId);
    await this.removeStored(pocketId);
  }

  /** The sign-out: the words go, and no page already open keeps any again. */
  async signOut(pocketId: Id): Promise<void> {
    this.memory.delete(pocketId);
    await forgetAtSignOut(await this.database(), STORE, pocketId, [pocketId]);
  }

  private signOuts(pocketId: Id): Promise<number> {
    return this.session.noteOf(STORE, pocketId, async () => {
      const db = await this.database();
      const now = await requestResult(
        db
          .transaction([STORE], "readonly")
          .objectStore(STORE)
          .get(signOutsKey(pocketId)),
      );
      return (now as number | undefined) ?? 0;
    });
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
