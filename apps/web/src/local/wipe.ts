// Sign-out and deletion (design §8.5): this browser's copy of a Pocket goes,
// its encrypted store and its remembered key, and with them what else the
// browser kept of it: the 12 words made here (with them and the Google
// account, the budget opens), an unfinished rotation's key and step, the
// pending envelope and the turned-off mark. Whether the browser remembers
// anything stays: one that keeps nothing still keeps nothing. The other tabs
// were told first and closed theirs (`TabStore.signOut`). Before a
// sign-out, `unsentInBrowser` counts what this browser's outbox holds (no
// relay has it yet).
import type { Id } from "@pocket/shared";
import { rotationKeyId, rotationStateItem } from "@/keys/rotation-key";
import { forgetHere, thisBrowser } from "@/keys/this-browser";
import { PhraseVault, phraseVault } from "@/keys/vault";
import { requireKept, turnedOffKey } from "@/sync-mode/kept-mark";
import { pendingEnvelopeItem } from "./first-envelope";
import {
  defaultIndexedDb,
  deleteDatabase,
  openExisting,
  requestResult,
} from "./idb";
import { KeyStore } from "./key";
import { asideIn, storeDatabaseName, unsentIn } from "./store-info";
import { browserItems, note, unmark, type Wiping, wiping } from "./wipe-mark";
import { noteWipeFailed } from "./wipe-note";

/** Highest outbox write covered by the typed confirmation, or zero. */
export type SignOutGuard = { through: number };

type Items = Pick<Storage, "removeItem">;

export { unsentAfterPush } from "./leave";

/** The store stayed: it holds an edit made after the confirmation, or a tab that sleeps still holds it. */
export class StoreKeptError extends Error {
  constructor() {
    super("local store: kept at the sign-out");
    this.name = "StoreKeptError";
  }
}

/**
 * `idb` and `items` for tests; the page's IndexedDB, vault and localStorage
 * otherwise. The key and the words go first, each with one more sign-out
 * counted in the same transaction (`browser-session.ts`): from there no tab
 * already open keeps either again. Every part is tried, whatever another one
 * does; rejects when one of them is still there.
 */
export async function wipeBrowserStore(
  pocketId: Id,
  idb?: IDBFactory,
  items: Items | null = browserItems(),
  guard?: SignOutGuard,
): Promise<void> {
  const factory = idb ?? defaultIndexedDb();
  const failures: unknown[] = [];
  const part = async (work: () => Promise<void> | void) => {
    try {
      await work();
    } catch (error) {
      failures.push(error);
    }
  };
  const keys = new KeyStore({ indexedDB: factory });
  await part(() => keys.signOut(pocketId, [rotationKeyId(pocketId)]));
  keys.close();
  // The page's own vault also holds words kept for the tab only.
  await part(() =>
    (idb ? new PhraseVault({ indexedDB: idb }) : phraseVault()).signOut(
      pocketId,
    ),
  );
  for (const item of [
    rotationStateItem(pocketId),
    pendingEnvelopeItem(pocketId),
    turnedOffKey(pocketId),
  ])
    await part(() => items?.removeItem(item));
  // A later edit may be the only copy. Even then the signed-out
  // browser must forget the key and recovery words above.
  await part(() =>
    guard
      ? deleteIfConfirmed(factory, pocketId, guard)
      : deleteDatabase(factory, storeDatabaseName(pocketId)),
  );
  if (failures.length > 0) throw failures[0];
}

/** The wipe `wiping` marks (wipe-mark.ts), in this tab: ends with the mark gone, done or not. */
export function wipeMarked(
  mark: Wiping,
  /** This tab closing its own store first. */
  before: () => Promise<void>,
): Promise<void> {
  return alone(mark.pocketId, async () => {
    try {
      await before();
      await wipeNow(mark);
    } finally {
      unmark();
    }
  });
}

/** The marked wipe a closed tab left. Never fails: what stays is said, and opened by the next sign-in. */
export async function finishMarked(pocketId: Id): Promise<void> {
  await alone(pocketId, async () => {
    // The tab that was at it finished meanwhile.
    const now = wiping();
    if (!now || (now.asked !== undefined && !(await askedEnded(now)))) return;
    await wipeNow(now).finally(unmark);
  }).catch(() => noteWipeFailed());
}

/**
 * The sign-out is about to be asked for: noted first, so a tab closed before
 * the answer leaves the next page to find out (`askedEnded`).
 */
export async function markAsked(pocketId: Id, through: number): Promise<void> {
  const here = await thisBrowser();
  const asked = here?.pocketId === pocketId ? here.deviceId : null;
  note({ pocketId, through, confirmed: false, asked });
}

const ASK_MS = 5_000;

/**
 * Whether the session a sign-out was asked for has ended. It hasn't: nothing
 * goes, nor stays noted. Null, nobody can say: the next page asks again.
 */
export async function askedEnded(
  mark: Pick<Wiping, "pocketId" | "asked"> | null = wiping(),
): Promise<boolean | null> {
  if (!mark) return null;
  let ended: boolean;
  try {
    const res = await fetch("/api/auth/session", {
      cache: "no-store",
      signal: AbortSignal.timeout(ASK_MS),
    });
    if (!res.ok && res.status !== 401) return null;
    // Signed in again since, this browser is another device.
    ended =
      res.status === 401 ||
      (mark.asked != null && (await res.json()).deviceId !== mark.asked);
  } catch {
    return null;
  }
  if (!ended) unmark();
  // As the tab that asked would have: the other ones hear it (`noteChanged`).
  else forgetHere();
  return ended;
}

async function wipeNow({ pocketId, through, confirmed }: Wiping) {
  // A turn-off still being checked keeps the copy.
  if (!confirmed) requireKept(pocketId);
  await wipeBrowserStore(
    pocketId,
    undefined,
    undefined,
    through === undefined ? undefined : { through },
  );
}

/** One tab at a time: the lock of a closed one is free. */
function alone(pocketId: Id, work: () => Promise<void>): Promise<void> {
  const locks = globalThis.navigator?.locks;
  return locks ? locks.request(`pocket-wipe-${pocketId}`, work) : work();
}

/**
 * What this browser's store of `pocketId` alone has (`unsentIn`): its unsent
 * changes, and the rows of an older key kept aside. Read from IndexedDB (the
 * leader keeps it written), whichever tab leads. 0 when this browser never
 * opened that Pocket's store (none is made).
 */
export const unsentInBrowser = (pocketId: Id, idb = defaultIndexedDb()) =>
  countIn(pocketId, idb, unsentIn);

/** Of those, the rows kept aside: no sync will ever send them. */
export const asideInBrowser = (pocketId: Id, idb = defaultIndexedDb()) =>
  countIn(pocketId, idb, asideIn);

async function countIn(
  pocketId: Id,
  idb: IDBFactory,
  count: (tx: IDBTransaction) => Promise<number>,
): Promise<number> {
  const db = await existingStore(idb, pocketId);
  if (!db) return 0;
  try {
    const names = db.objectStoreNames;
    if (!names.contains("outbox")) return 0;
    return await count(db.transaction([...names], "readonly"));
  } finally {
    db.close();
  }
}

const existingStore = (idb: IDBFactory, pocketId: Id) =>
  openExisting(idb, storeDatabaseName(pocketId));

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
 * always abort the upgrade. A retained store keeps its original version, and
 * that is said (`StoreKeptError`).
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
    const retained = () => reject(new StoreKeptError());
    const request = idb.open(name, version + 1);
    let stopped = false;
    request.onblocked = () => {
      // A suspended tab may hold its connection indefinitely.
      stopped = true;
      retained();
    };
    request.onsuccess = () => {
      // Another upgrade already ran. Leave that store alone.
      request.result.close();
      retained();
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
      if (!stopped) retained(); // including any failed inspection
    };
  });
}
