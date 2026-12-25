// Sign-out and deletion (design §8.5): this browser's copy of a Pocket goes,
// its encrypted store and its remembered key, and with them what else the
// browser kept of it: the 12 words made here (with them and the Google
// account, the budget opens), an unfinished rotation's key and step, the
// pending envelope and the turned-off mark. Whether the browser remembers
// anything stays: one that keeps nothing still keeps nothing. The other tabs
// were told first and closed theirs (`TabStore.signOut`). Before a
// sign-out, `unsentInBrowser` counts what this browser's outbox holds (no
// relay has it yet).
import type { Id, StoreMeta } from "@pocket/shared";
import { rotationKeyId, rotationStateItem } from "@/keys/rotation-key";
import {
  forgetHere,
  noteThisBrowser,
  type ThisBrowser,
  thisBrowser,
} from "@/keys/this-browser";
import { PhraseVault, phraseVault } from "@/keys/vault";
import { isPocketAnswer } from "@/lib/pocket-answer";
import { requireKept, turnedOffKey } from "@/sync-mode/kept-mark";
import { pendingEnvelopeItem } from "./first-envelope";
import {
  defaultIndexedDb,
  deleteDatabase,
  LET_GO_MS,
  openExisting,
  requestResult,
} from "./idb";
import { KeyStore } from "./key";
import { asideIn, storeDatabaseName, unsentIn } from "./store-info";
import {
  browserItems,
  leavingLock,
  note,
  onceAsked,
  unmark,
  type Wiping,
  wiping,
} from "./wipe-mark";
import { noteWipeFailed } from "./wipe-note";

/** Highest outbox write covered by the typed confirmation, or zero. */
export type SignOutGuard = {
  through: number;
  /** The outbox's revision when the sign-out was asked for: a store written since stays. */
  seen?: number;
};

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
  const failures = await forgetRest(pocketId, idb, items);
  // A later edit may be the only copy. Even then the signed-out
  // browser must forget the key and recovery words above.
  try {
    if (guard) await deleteIfConfirmed(factory, pocketId, guard);
    else await deleteDatabase(factory, storeDatabaseName(pocketId));
  } catch (error) {
    failures.push(error);
  }
  if (failures.length > 0) throw failures[0];
}

/** What isn't the store: the key, the words and the Pocket's marks. What failed. */
async function forgetRest(
  pocketId: Id,
  idb?: IDBFactory,
  items: Items | null = browserItems(),
): Promise<unknown[]> {
  const failures: unknown[] = [];
  const part = async (work: () => Promise<void> | void) => {
    try {
      await work();
    } catch (error) {
      failures.push(error);
    }
  };
  const keys = new KeyStore({ indexedDB: idb ?? defaultIndexedDb() });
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
  return failures;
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

/**
 * The marked wipe a closed tab left. Never fails: what stays is said, and
 * opened by the next sign-in. A sign-out only asked for counts once its tab
 * is done with it, its session is over, and nothing used the budget since.
 */
export async function finishMarked(pocketId: Id): Promise<void> {
  const left = wiping();
  // Before the wipe's turn is taken: a tab that empties the browser itself
  // never waits for this answer.
  if (
    left?.asked &&
    (!(await onceAsked(pocketId).catch(() => false)) ||
      !(await askedEnded(left)))
  )
    return;
  let mark: Wiping | null = null;
  await alone(pocketId, async () => {
    // Finished, or the budget used, meanwhile.
    mark = wiping();
    if (!mark || (mark.asked && !left?.asked)) return;
    await emptyWhole(mark).finally(unmark);
  }).catch((error: unknown) =>
    // A tab that began the wipe itself may have deleted some of it.
    noteWipeFailed(
      error instanceof StoreKeptError && mark?.asked ? "kept" : "part",
    ),
  );
}

/**
 * The sign-out asked for (`logout`), noted first, so a tab closed before the
 * answer leaves the next page to find out. Resolves once the session is over,
 * its answer lost or not; else it fails as `logout` did.
 */
export async function askSignOut(
  pocketId: Id,
  through: number,
  logout: () => Promise<unknown>,
): Promise<void> {
  const ask = async () => {
    const [seen, meta] = await Promise.all([
      revisionIn(pocketId).catch(() => -1),
      inState<StoreMeta>(pocketId, "meta").catch(() => undefined),
    ]);
    const pulled = Date.parse(meta?.lastPulledAt ?? "") || Infinity;
    const at = Math.min(Date.now(), pulled);
    note({ pocketId, through, confirmed: false, asked: { seen, at } });
    try {
      await logout();
    } catch (error) {
      const over = isPocketAnswer(error) && error.status === 401;
      if (!over && !(await askedEnded(wiping()))) throw error;
    }
  };
  const locks = globalThis.navigator?.locks;
  await (locks
    ? locks.request(leavingLock(pocketId), { mode: "shared" }, ask)
    : ask());
}

const ASK_MS = 5_000;

/**
 * A session answers for 30 days after its last renewal, a day apart at most
 * (`server/auth/sessions.ts`). Asked for longer ago than this, one that is
 * over may just have expired.
 */
const SURE_MS = 28 * 86_400_000;

/**
 * Whether the session a sign-out was asked for is over. It isn't, or this
 * browser signed in again since: nothing goes, nor stays noted. Null, nobody
 * can say: the next page asks again.
 */
async function askedEnded(mark: Wiping | null): Promise<boolean | null> {
  if (!mark) return null;
  try {
    const res = await fetch("/api/me", {
      cache: "no-store",
      signal: AbortSignal.timeout(ASK_MS),
    });
    if (!res.ok && res.status !== 401) return null;
    const { pocket, error } = await res.json();
    if (error?.code === "unauthorized") return true;
    if (error?.code !== "device_revoked") {
      if (typeof pocket?.id !== "string") return null;
      if (pocket.id !== mark.pocketId) return true;
    }
  } catch {
    return null;
  }
  unmark();
  return false;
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

/**
 * The wipe nobody is there to answer for: the store first, and the key and
 * the words only once it is gone. One that has to stay (an edit since, a tab
 * that holds it) keeps them all, and the note of whose they are
 * (`StoreKeptError`).
 */
async function emptyWhole({ pocketId, through, confirmed, asked }: Wiping) {
  const idb = defaultIndexedDb();
  let here: ThisBrowser | null = null;
  let kept: Error = new StoreKeptError();
  try {
    if (!confirmed) requireKept(pocketId);
    if (asked) {
      // Looked at first: the other tabs close their store only to have it go.
      const now = await revisionIn(pocketId, idb);
      // Only the key and the words are left to keep.
      if (now === null) kept = new Error("local store: gone already");
      if (now !== asked.seen || Date.now() - asked.at >= SURE_MS) throw kept;
    }
    here = await thisBrowser();
    // As the tab that asked would have: the other ones hear it (`noteChanged`).
    forgetHere();
    if (through === undefined)
      await deleteDatabase(idb, storeDatabaseName(pocketId));
    else
      await deleteIfConfirmed(idb, pocketId, {
        through,
        seen: asked?.seen ?? undefined,
      });
  } catch {
    if (here?.deviceId)
      noteThisBrowser({ pocketId: here.pocketId, deviceId: here.deviceId });
    throw kept;
  }
  // Closed from here on, the rest still goes: its store is no reason to stay.
  note({ pocketId, through, confirmed: true });
  const failures = await forgetRest(pocketId);
  if (failures.length > 0) throw failures[0];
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
export const outboxRevision = async (
  pocketId: Id,
  idb = defaultIndexedDb(),
): Promise<number> => (await revisionIn(pocketId, idb)) ?? 0;

/** The same; null when this browser has no store of that Pocket. */
const revisionIn = async (
  pocketId: Id,
  idb = defaultIndexedDb(),
): Promise<number | null> => {
  const n = await inState<number>(pocketId, "outboxN", idb);
  return n === null ? null : (n ?? 0);
};

async function inState<T>(
  pocketId: Id,
  entry: "outboxN" | "meta",
  idb = defaultIndexedDb(),
): Promise<T | undefined | null> {
  const db = await existingStore(idb, pocketId);
  if (!db) return null;
  try {
    return await requestResult<T | undefined>(
      db.transaction("state").objectStore("state").get(entry),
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
  { through, seen }: SignOutGuard,
) {
  const db = await existingStore(idb, pocketId);
  if (!db) return;
  const { name, version } = db;
  db.close();
  await new Promise<void>((resolve, reject) => {
    const retained = () => reject(new StoreKeptError());
    const request = idb.open(name, version + 1);
    let stopped = false;
    let waiting: ReturnType<typeof setTimeout> | undefined;
    request.onblocked = () => {
      // A tab at work closes its connection a moment later; a suspended one
      // may hold it indefinitely.
      waiting = setTimeout(() => {
        stopped = true;
        retained();
      }, LET_GO_MS);
    };
    request.onsuccess = () => {
      // Another upgrade already ran. Leave that store alone.
      request.result.close();
      retained();
    };
    request.onupgradeneeded = () => {
      clearTimeout(waiting);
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
          (count.result === 0 ||
            (through > 0 && revision.result === through)) &&
          (seen === undefined || (revision.result ?? 0) === seen);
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
