// Promise helpers over IndexedDB, for the store's adapter and the key store.
// A transaction's requests are all issued in the same task (no await between
// them), so the transaction never commits early.

/** The browser's IndexedDB, or the one a test passes (fake-indexeddb). */
export function defaultIndexedDb(): IDBFactory {
  const idb = (globalThis as { indexedDB?: IDBFactory }).indexedDB;
  if (!idb) throw new Error("local store: IndexedDB is unavailable");
  return idb;
}

export function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Resolves when the transaction commits; rejects when it aborts. */
export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB: error"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB: aborted"));
  });
}

/**
 * Runs `write` in one readwrite transaction over `stores`. Anything `write`
 * throws aborts the whole transaction (nothing lands) and is rethrown.
 */
export async function writeTransaction(
  db: IDBDatabase,
  stores: string[],
  write: (tx: IDBTransaction) => void,
): Promise<void> {
  const tx = db.transaction(stores, "readwrite");
  const done = transactionDone(tx);
  try {
    write(tx);
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // Already finished: nothing more to undo.
    }
    await done.catch(() => undefined);
    throw error;
  }
  await done;
}

export function openDatabase(
  idb: IDBFactory,
  name: string,
  version: number,
  upgrade: (db: IDBDatabase) => void,
): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = idb.open(name, version);
    request.onupgradeneeded = () => upgrade(request.result);
    request.onsuccess = () => {
      const db = request.result;
      // Another tab upgrading the database: let it, this one reopens.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error("IndexedDB: blocked by another tab"));
  });
}

export function deleteDatabase(idb: IDBFactory, name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = idb.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

export const hexOf = (bytes: Uint8Array): string =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
