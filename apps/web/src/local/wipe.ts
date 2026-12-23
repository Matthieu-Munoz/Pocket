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

/** Highest outbox write covered by the typed confirmation, or zero. */
export type SignOutGuard = { through: number };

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
  guard?: SignOutGuard,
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
  // A later edit may be the only copy. Even then the signed-out
  // browser must forget the key and recovery words above.
  if (guard) return deleteIfConfirmed(factory, pocketId, guard);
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
  const db = await existingStore(idb, pocketId);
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

function existingStore(
  idb: IDBFactory,
  pocketId: Id,
): Promise<IDBDatabase | null> {
  return new Promise<IDBDatabase | null>((resolve, reject) => {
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
}

/** The adapter increments outboxN even when the new edit replaces a slot. */
export async function outboxRevision(
  pocketId: Id,
  idb = defaultIndexedDb(),
): Promise<number> {
  const db = await existingStore(idb, pocketId);
  if (!db) return 0;
  try {
    return (
      (await requestResult(
        db.transaction("state").objectStore("state").get("outboxN"),
      )) ?? 0
    );
  } finally {
    db.close();
  }
}

/**
 * A normal read followed by deleteDatabase can miss another tab's last
 * commit. An upgrade request drains those commits and closes the other
 * connections. Queue a deletion only if the final outbox is covered, then
 * always abort the upgrade. A retained store keeps its original version.
 */
async function deleteIfConfirmed(
  idb: IDBFactory,
  pocketId: Id,
  { through }: SignOutGuard,
) {
  const db = await existingStore(idb, pocketId);
  if (!db) return;
  const { name, version } = db;
  db.close();
  await new Promise<void>((resolve, reject) => {
    const request = idb.open(name, version + 1);
    let stopped = false;
    request.onblocked = () => {
      // A suspended tab may hold its connection indefinitely.
      stopped = true;
      resolve();
    };
    request.onsuccess = () => {
      // Another upgrade already ran. Leave that store alone.
      request.result.close();
      resolve();
    };
    request.onupgradeneeded = () => {
      const tx = request.transaction;
      if (!tx) return;
      if (
        stopped ||
        !tx.objectStoreNames.contains("outbox") ||
        !tx.objectStoreNames.contains("state")
      )
        return tx.abort();
      const count = tx.objectStore("outbox").count();
      const revision = tx.objectStore("state").get("outboxN");
      revision.onsuccess = () => {
        const confirmed =
          count.result === 0 || (through > 0 && revision.result === through);
        tx.abort();
        if (confirmed) {
          stopped = true;
          deleteDatabase(idb, name).then(resolve, reject);
        }
      };
    };
    request.onerror = () => {
      if (!stopped) resolve(); // retained, including any failed inspection
    };
  });
}
