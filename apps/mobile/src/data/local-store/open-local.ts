// Opening the phone's store at launch (local-first Task MS1; design §6.2,
// §8.6): the data key from SecureStore, then the sealed store.
//
// - No key and no store: nothing here yet (`noKey`): the first run, pairing
//   or the migration makes the key (keys-ux, legacy-bridge).
// - Store present, key missing (a phone transfer that copied the app's
//   files but not its Keystore key): the store is moved aside, never
//   deleted, and the app goes to the restore screen (`keyMissing`).
// - A key that can't be read right now (the Keystore busy) throws: the
//   store is left as it is and the next launch tries again.
// - The key of another Pocket than the store's: the store is moved aside
//   and this key's store opens empty (the relay refills it).
import {
  type CryptoProvider,
  deriveKeys,
  type Id,
  type IsoDate,
  LocalStore,
} from "@pocket/shared";
import type { DataKeyEntry, KeyStore } from "./key-store";
import type { SqliteAdapter } from "./sqlite-adapter";

export type OpenDeps = {
  adapter: SqliteAdapter;
  keys: KeyStore;
  provider: CryptoProvider;
  /** The device's wall clock, in ms (the store corrects it by its offset). */
  wallMs: () => number;
  today: () => IsoDate;
  newId: () => Id;
  /** A monotonic clock for the cold start's timing (`performance.now`). */
  perfNow?: () => number;
};

export type LocalOpen =
  | {
      status: "ready";
      store: LocalStore;
      entry: DataKeyEntry;
      /** Adapter open to state ready, ms: logged as `POCKET_COLD {ms}`. */
      coldMs: number;
      /** Set when another Pocket's store was moved aside first. */
      aside?: string;
    }
  | { status: "noKey" }
  | { status: "keyMissing"; aside: string };

/** Opens the store with the key it was sealed with; see the file's head for each case. */
export async function openLocal(deps: OpenDeps): Promise<LocalOpen> {
  const entry = await deps.keys.read();
  if (entry === null) {
    if (!(await deps.adapter.hasData())) return { status: "noKey" };
    const aside = await deps.adapter.moveAside("key_missing");
    return { status: "keyMissing", aside };
  }
  return openWithKey(deps, entry);
}

/** Opens (or starts) the store of `entry`'s Pocket; another Pocket's store is moved aside first. */
export async function openWithKey(
  deps: OpenDeps,
  entry: DataKeyEntry,
): Promise<LocalOpen & { status: "ready" }> {
  const perfNow = deps.perfNow ?? (() => Date.now());
  let aside: string | undefined;
  const meta = await deps.adapter.readMeta();
  if (meta !== null && meta.pocketId !== entry.pocketId) {
    aside = await deps.adapter.moveAside("other_pocket");
  }
  const keys = await deriveKeys(deps.provider, entry.dataKey, entry.epoch);
  const started = perfNow();
  const store = await LocalStore.open(deps.adapter, deps.provider, keys, {
    pocketId: entry.pocketId,
    deviceId: entry.deviceId,
    wallMs: deps.wallMs,
    today: deps.today,
    newId: deps.newId,
  });
  const coldMs = Math.max(0, Math.round(perfNow() - started));
  return aside === undefined
    ? { status: "ready", store, entry, coldMs }
    : { status: "ready", store, entry, coldMs, aside };
}
