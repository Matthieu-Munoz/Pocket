// Sign-out and deletion (design §8.5): this browser's copy of a Pocket goes,
// its encrypted store and its remembered key. Another tab still holding the
// store closes its connection when asked (`onversionchange`), so the
// deletion goes through once it has.
import type { Id } from "@pocket/shared";
import { storeDatabaseName } from "./adapter";
import { defaultIndexedDb, deleteDatabase } from "./idb";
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
