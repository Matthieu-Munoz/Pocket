// Opening the phone's store at launch (local-first Task MS1; design §6.2,
// §8.6): the data key from SecureStore, then the sealed store.
//
// - No key and no store: nothing here yet (`noKey`): the first run, pairing
//   or the migration makes the key (keys-ux, legacy-bridge).
// - Store present, key missing (a phone transfer that copied the app's
//   files but not its Keystore key): the store is moved aside, never
//   deleted, and the app goes to the restore screen (`keyMissing`), on this
//   launch and every later one until a key opens a store.
// - A key that opens an empty store while an aside of its Pocket waits (the
//   restore with the 12 words gives the same key back): the aside becomes
//   the store again, so its unsent outbox goes to the relay. Every waiting
//   aside is then settled (no more restore screen); an aside of another
//   Pocket stays, listed with its unsent count (`asides()`). So does one
//   this key opens nothing of (the Pocket went to another key since): put
//   back, it would show an empty budget over rows nobody reads.
// - A key that can't be read right now (the Keystore busy) throws: the
//   store is left as it is and the next launch tries again.
// - The key of another Pocket than the store's: the store is moved aside
//   and this key's store opens empty (the relay refills it).
// - A stopped copy's aside (local-only: sync went off with another home) is
//   never resumed: the key's store opens empty, a new copy. Neither is a
//   copy set aside as `stopped` when the phone paired anew (`setAside`).
import {
  type BootClock,
  type CryptoProvider,
  deriveKeys,
  type Id,
  type IsoDate,
  LocalStore,
  openRecord,
} from "@pocket/shared";
import type { DataKeyEntry, KeyStore } from "./key-store";
import {
  REMOVED_PREF,
  type SqliteAdapter,
  SWITCH_PREF,
} from "./sqlite-adapter";

export type OpenDeps = {
  adapter: SqliteAdapter;
  keys: KeyStore;
  provider: CryptoProvider;
  /** The device's wall clock, in ms (the store corrects it by its offset). */
  wallMs: () => number;
  /** The phone's since-boot clock (`StoreContext.bootClock`, G-5). */
  bootClock?: () => BootClock | null;
  relayNow?: () => number | null;
  /** Today in Paris at the store's corrected clock (`StoreContext.today`, R4). */
  today: (correctedWallMs: number) => IsoDate;
  newId: () => Id;
  /** A monotonic clock for the cold start's timing (`performance.now`). */
  perfNow?: () => number;
  /**
   * When the launch began on `perfNow`'s clock (before the database opened):
   * the cold start counts from there. Defaults to the key's read.
   */
  startedAt?: number;
  /**
   * The key's read, when the launch started it before the database's open
   * (the two overlap); read here otherwise.
   */
  keyRead?: Promise<DataKeyEntry | null>;
  /**
   * A Pocket whose copy was stopped (sync turned off with another home;
   * local-only's mark): its aside is never resumed. The phone pairs anew,
   * as design §8.2 has it; the aside stays, its unsent changes counted.
   */
  stopped?: (pocketId: Id) => Promise<boolean>;
};

export type LocalOpen =
  | {
      status: "ready";
      store: LocalStore;
      entry: DataKeyEntry;
      /**
       * Launch to state ready, ms (the database, the key, the meta, the
       * derived keys and the store's load): logged as `POCKET_COLD {ms}`.
       */
      coldMs: number;
      /** Set when another Pocket's store was moved aside first. */
      aside?: string;
      /** Set when an aside of this Pocket became the store again. */
      restored?: string;
      /** Set when the store started empty (nothing restored): a new copy. */
      fresh?: true;
    }
  | { status: "noKey" }
  | { status: "keyMissing"; aside?: string };

export const switchTarget = (entry: DataKeyEntry) =>
  `${entry.pocketId}:${entry.epoch}`;

const isTarget = (pending: string, entry: DataKeyEntry) =>
  pending === switchTarget(entry) ||
  pending === `confirm:${switchTarget(entry)}`;

/** An explicit owner-authorized retry can complete even a same-epoch
 * replacement (the refused first envelope), where the saved epoch alone
 * cannot distinguish the two copies. */
export async function checkSwitchTarget(a: SqliteAdapter, entry: DataKeyEntry) {
  const pending = await a.readPref(SWITCH_PREF);
  if (pending && !isTarget(pending, entry))
    throw new Error("rotation: another switch is pending");
  return pending;
}

/** Opens the store with the key it was sealed with; see the file's head for each case. */
export async function openLocal(deps: OpenDeps): Promise<LocalOpen> {
  const startedAt = deps.startedAt ?? (deps.perfNow ?? Date.now)();
  let entry = await (deps.keyRead ?? deps.keys.read());
  const pending = await deps.adapter.readPref(SWITCH_PREF);
  let moved = false;
  if (entry && (await deps.adapter.readPref(REMOVED_PREF))) {
    // The budget was removed, the app closed before its key went: it goes
    // now. Never the key of a store that holds something.
    if (!(await deps.adapter.hasData())) {
      await deps.keys.remove();
      entry = null;
    }
    await deps.adapter.removePref(REMOVED_PREF);
  }
  if (pending && (!entry || pending !== switchTarget(entry))) {
    // The store already moved to its next key, the app closed before that
    // key was kept: kept now.
    const next = await deps.keys.staged();
    if (!next || !isTarget(pending, next)) return { status: "keyMissing" };
    await deps.keys.save(next);
    entry = next;
    moved = true;
  }
  if (entry === null) {
    if (await deps.adapter.hasData()) {
      const aside = await deps.adapter.moveAside("key_missing");
      return { status: "keyMissing", aside };
    }
    const waiting = (await deps.adapter.asides()).find(
      (a) => a.reason === "key_missing" && a.settledAt === null,
    );
    return waiting
      ? { status: "keyMissing", aside: waiting.name }
      : { status: "noKey" };
  }
  const opened = await openWithKey({ ...deps, startedAt }, entry, pending);
  if (moved) await deps.keys.unstage().catch(() => {});
  return opened;
}

/** Whether `entry`'s key opens something of an aside; true when it holds nothing. */
export async function opensAside(
  d: Pick<OpenDeps, "adapter" | "provider">,
  entry: DataKeyEntry,
  name: string,
): Promise<boolean> {
  const rows = await d.adapter.sampleAside(name, entry.epoch);
  if (rows.length === 0) return true;
  const keys = await deriveKeys(d.provider, entry.dataKey, entry.epoch);
  for (const { slot, hlc, blob, epoch } of rows) {
    if (epoch !== entry.epoch) continue;
    try {
      const ctx = { pocketId: entry.pocketId, slot, hlc };
      await openRecord(d.provider, keys, ctx, blob);
      return true;
    } catch {
      // Another key's row, or a damaged one: the next tells.
    }
  }
  return false;
}

/** Opens (or starts) the store of `entry`'s Pocket; another Pocket's store is moved aside first. */
export async function openWithKey(
  deps: OpenDeps,
  entry: DataKeyEntry,
  pendingSwitch?: string | null,
): Promise<LocalOpen & { status: "ready" }> {
  const perfNow = deps.perfNow ?? (() => Date.now());
  const started = deps.startedAt ?? perfNow();
  let aside: string | undefined;
  let restored: string | undefined;
  // The derived keys don't depend on the store: derived while it's read.
  const derived = deriveKeys(deps.provider, entry.dataKey, entry.epoch);
  derived.catch(() => {}); // Awaited below; its failure is the open's.
  const pending =
    pendingSwitch === undefined
      ? await checkSwitchTarget(deps.adapter, entry)
      : pendingSwitch;
  let meta = await deps.adapter.readMeta();
  let fresh = false;
  if (meta !== null && meta.pocketId !== entry.pocketId) {
    aside = await deps.adapter.moveAside("other_pocket");
    meta = null;
  }
  if (meta === null) {
    // An empty store: the rare path (first run, restore, another Pocket).
    fresh = true;
    const asides = await deps.adapter.asides();
    let mine: (typeof asides)[number] | undefined;
    for (const a of asides)
      if (
        !mine &&
        a.restoredAt === null &&
        a.reason !== "stopped" &&
        a.name !== aside &&
        a.pocketId === entry.pocketId &&
        (await opensAside(deps, entry, a.name))
      )
        mine = a;
    if (!pending && mine && !(await deps.stopped?.(entry.pocketId))) {
      await deps.adapter.restoreAside(mine.name);
      restored = mine.name;
      fresh = false;
    }
    if (asides.some((a) => a.settledAt === null)) {
      await deps.adapter.settleAsides();
    }
  }
  const keys = await derived;
  const store = await LocalStore.open(deps.adapter, deps.provider, keys, {
    pocketId: entry.pocketId,
    deviceId: entry.deviceId,
    wallMs: deps.wallMs,
    bootClock: deps.bootClock,
    relayNow: deps.relayNow,
    today: deps.today,
    newId: deps.newId,
  });
  // LocalStore.open has now committed the new store's own meta. From here
  // a restart can distinguish it from an empty store waiting for restore.
  if (pending) {
    await deps.adapter.writePref(SWITCH_PREF, "").catch((error) => {
      store.close();
      throw error;
    });
  }
  const coldMs = Math.max(0, Math.round(perfNow() - started));
  return {
    status: "ready",
    store,
    entry,
    coldMs,
    ...(aside === undefined ? {} : { aside }),
    ...(restored === undefined ? {} : { restored }),
    ...(fresh ? { fresh: true as const } : {}),
  };
}
