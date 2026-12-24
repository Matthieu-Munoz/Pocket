// What a page may still keep on this browser after a sign-out. Each sign-out
// raises a number kept beside the keys, and one beside the words, in the
// transaction that forgets them. A page notes the numbers as it opens and
// every later write compares them in its own transaction: a tab that slept
// through a sign-out keeps nothing more, whoever signs in next, and nothing
// has to be cleared at the next sign-in (that page reads the new number).
import type { Id } from "@pocket/shared";

/** This page's session ended (a sign-out, here or in another tab): the write didn't land. */
export class SignedOutError extends Error {
  constructor() {
    super("local store: this browser signed out");
    this.name = "SignedOutError";
  }
}

/** Where a database counts a Pocket's sign-outs, among its own entries. */
export const signOutsKey = (pocketId: string): string =>
  `signed-out:${pocketId}`;

export class BrowserSession {
  private readonly noted = new Map<string, Promise<number>>();
  private readonly over = new Set<string>();

  /** The number `store` had as this page first read it; `read` reads it now. */
  noteOf(
    store: string,
    pocketId: string,
    read: () => Promise<number>,
  ): Promise<number> {
    const key = `${store}:${pocketId}`;
    const known = this.noted.get(key);
    if (known) return known;
    const reading = read();
    this.noted.set(key, reading);
    // Not read: asked again by the next write.
    reading.catch(() => this.noted.delete(key));
    return reading;
  }

  /** The page keeps nothing more for this Pocket, at once. */
  end(pocketId: Id): void {
    this.over.add(pocketId);
  }

  /** Whether `end` was called: what runs for this Pocket stops where it is. */
  ended(pocketId: string): boolean {
    return this.over.has(pocketId);
  }

  check(pocketId: string): void {
    if (this.ended(pocketId)) throw new SignedOutError();
  }
}

/** The page's own session. */
export const pageSession = new BrowserSession();

/**
 * Runs `write` on `store` unless this Pocket signed out since `noted`, all in
 * one transaction. `write` issues its requests at once, awaiting nothing.
 */
export function writeUnlessSignedOut(
  db: IDBDatabase,
  store: string,
  pocketId: string,
  noted: number,
  write: (entries: IDBObjectStore) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([store], "readwrite");
    const entries = tx.objectStore(store);
    let failure: unknown = null;
    const now = entries.get(signOutsKey(pocketId));
    now.onsuccess = () => {
      if ((now.result ?? 0) === noted) {
        write(entries);
        return;
      }
      failure = new SignedOutError();
      tx.abort();
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(failure ?? tx.error);
    tx.onabort = () => reject(failure ?? tx.error);
  });
}

/** Forgets `ids` and counts one more sign-out, in one transaction. */
export function forgetAtSignOut(
  db: IDBDatabase,
  store: string,
  pocketId: string,
  ids: readonly (string | IDBKeyRange)[],
): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction([store], "readwrite");
    const entries = tx.objectStore(store);
    for (const id of ids) entries.delete(id);
    const key = signOutsKey(pocketId);
    const now = entries.get(key);
    now.onsuccess = () => entries.put((now.result ?? 0) + 1, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
