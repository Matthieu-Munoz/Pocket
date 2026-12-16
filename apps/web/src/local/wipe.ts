// Sign-out and deletion (design §8.5): this browser's copy of a Pocket goes,
// its encrypted store and its remembered key, and with them what else the
// browser kept of it: the 12 words made here (with them and the Google
// account, the budget opens), an unfinished rotation's key and step, the
// pending envelope and the turned-off mark. Whether the browser remembers
// anything stays: one that keeps nothing still keeps nothing. Another tab
// still holding the store closes its connection when asked
// (`onversionchange`), so the deletion goes through once it has. Before a
// sign-out, `unsentInBrowser` counts what this browser's outbox holds (no
// relay has it yet).
import type { Id } from "@pocket/shared";
import { rotationKeyId, rotationStateItem } from "@/keys/rotation-key";
import { PhraseVault, phraseVault } from "@/keys/vault";
import { turnedOffKey } from "@/sync-mode/logic";
import { storeDatabaseName } from "./adapter";
import { pendingEnvelopeItem } from "./first-envelope";
import { defaultIndexedDb, deleteDatabase, requestResult } from "./idb";
import { KeyStore } from "./key";

type Items = Pick<Storage, "removeItem">;

function browserItems(): Items | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** `idb` and `items` for tests; the page's IndexedDB, vault and localStorage otherwise. */
export async function wipeBrowserStore(
  pocketId: Id,
  idb?: IDBFactory,
  items: Items | null = browserItems(),
): Promise<void> {
  const factory = idb ?? defaultIndexedDb();
  const keys = new KeyStore({ indexedDB: factory });
  try {
    await keys.forget(pocketId);
    await keys.forget(rotationKeyId(pocketId));
  } finally {
    keys.close();
  }
  // The page's own vault also holds words kept for the tab only.
  await (idb ? new PhraseVault({ indexedDB: idb }) : phraseVault()).forget(
    pocketId,
  );
  for (const item of [
    rotationStateItem(pocketId),
    pendingEnvelopeItem(pocketId),
    turnedOffKey(pocketId),
  ])
    items?.removeItem(item);
  await deleteDatabase(factory, storeDatabaseName(pocketId));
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
