// Sign-out and deletion (design §8.5): this browser's copy of a Pocket goes,
// its encrypted store and its remembered key. Another tab still holding the
// store closes its connection when asked (`onversionchange`), so the
// deletion goes through once it has. Before a sign-out, `unsentInBrowser`
// counts what this browser's outbox holds (no relay has it yet).
import type { Id } from "@pocket/shared";
import { storeDatabaseName } from "./adapter";
import { defaultIndexedDb, deleteDatabase, requestResult } from "./idb";
import { KeyStore } from "./key";

export async function wipeBrowserStore(
  pocketId: Id,
  idb: IDBFactory = defaultIndexedDb(),
): Promise<void> {
  const keys = new KeyStore({ indexedDB: idb });
  try {
    await keys.forget(pocketId);
  } finally {
    keys.close();
  }
  await deleteDatabase(idb, storeDatabaseName(pocketId));
}

/**
 * The changes this browser's store of `pocketId` hasn't sent: its outbox
 * rows, read from IndexedDB (the leader keeps it written), whichever tab
 * leads. 0 when this browser never opened that Pocket's store (none is made).
 */
export async function unsentInBrowser(
  pocketId: Id,
  idb: IDBFactory = defaultIndexedDb(),
): Promise<number> {
  const db = await new Promise<IDBDatabase | null>((resolve, reject) => {
    const request = idb.open(storeDatabaseName(pocketId));
    let missing = false;
    request.onupgradeneeded = () => {
      // No such database: abort its creation, nothing is unsent.
      missing = true;
      request.transaction?.abort();
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      if (missing) resolve(null);
      else reject(request.error);
    };
  });
  if (!db) return 0;
  try {
    if (!db.objectStoreNames.contains("outbox")) return 0;
    return await requestResult(
      db.transaction(["outbox"], "readonly").objectStore("outbox").count(),
    );
  } finally {
    db.close();
  }
}
