// The Pocket whose copy this browser holds, for the page of a browser
// removed from it (/unlock?etat=retire): its session is gone, so the server
// can't say. The gate notes it each time it lets a session through; a
// browser the gate hasn't noted yet still names it by its only store.
import type { Id } from "@pocket/shared";
import { storeDatabaseName } from "@/local/store-info";

const ITEM = "pocket.keys.here";

export type ThisBrowser = {
  pocketId: Id;
  /** Null: known by its store only (its copy can be counted and deleted, not read). */
  deviceId: Id | null;
};

export function noteThisBrowser(
  here: { pocketId: Id; deviceId: Id },
  items: Pick<Storage, "setItem"> = localStorage,
): void {
  try {
    items.setItem(ITEM, JSON.stringify(here));
  } catch {
    // Storage refused: the store's name says it.
  }
}

/** This browser signs out: it holds no Pocket any more, and the other tabs hear it. */
export function forgetHere(
  items: () => Pick<Storage, "removeItem"> = () => localStorage,
): void {
  try {
    items().removeItem(ITEM);
  } catch {
    // Storage refused: nothing was noted.
  }
}

/**
 * What a change of the note in another tab says to the page showing
 * `pocketId`: the browser signed out, or in to another Pocket.
 */
export function noteChanged(
  { key, newValue }: Pick<StorageEvent, "key" | "newValue">,
  pocketId: Id,
): "signedOut" | "wrongPocket" | null {
  if (key !== ITEM) return null;
  if (newValue === null) return "signedOut";
  try {
    return JSON.parse(newValue).pocketId === pocketId ? null : "wrongPocket";
  } catch {
    return null;
  }
}

/** Throws or rejects where `databases` doesn't exist or is refused. */
async function listed(idb: Pick<IDBFactory, "databases">): Promise<string[]> {
  const all = await idb.databases();
  return all.flatMap(({ name }) => (name ? [name] : []));
}

/** Null: this browser holds no copy it can name. */
export async function thisBrowser(
  items: () => Pick<Storage, "getItem"> = () => localStorage,
  idb: Pick<IDBFactory, "databases"> = indexedDB,
): Promise<ThisBrowser | null> {
  const prefix = storeDatabaseName("" as Id);
  // Null where the browser can't list them: the note alone counts.
  const names = await listed(idb).catch(() => null);
  try {
    const { pocketId, deviceId } = JSON.parse(items().getItem(ITEM) ?? "null");
    if (
      typeof pocketId === "string" &&
      typeof deviceId === "string" &&
      // A note that outlived its copy (signed out since) names nothing.
      (!names || names.includes(storeDatabaseName(pocketId as Id)))
    ) {
      return { pocketId: pocketId as Id, deviceId: deviceId as Id };
    }
  } catch {}
  const stores = (names ?? []).flatMap((name) =>
    name.startsWith(prefix) ? [name.slice(prefix.length)] : [],
  );
  const only = stores.length === 1 ? stores[0] : undefined;
  return only ? { pocketId: only as Id, deviceId: null } : null;
}
