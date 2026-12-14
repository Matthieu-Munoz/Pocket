// _Restaurer_ (backup.md § Restoring): the file opened with the 12 words
// gives the Pocket, its epoch and its data key. Then, as key work (the launch
// hook waits):
//
// - a store already open on that Pocket and epoch takes the file's records
//   in (the newer version of each record wins, as on a pull: nothing it
//   holds is lost);
// - otherwise the phone is this account's device (registered if it isn't),
//   the key is saved and the store opens with it (a store moved aside under
//   the same key comes back first, the controller's rule), then takes the
//   records. The Pocket stays on this phone only when the account's sync is
//   off (`GET me`): with sync on, the phone syncs as before, and the outbox of
//   an aside brought back goes up.
//
// The records go in as pulled pages, so each is checked as the relay's are
// (schema, version, quarantine). Nothing is saved before the words open the
// file and the Pocket is this account's.
import type {
  CryptoProvider,
  Id,
  LocalStore,
  SealedRow,
  SyncMode,
} from "@pocket/shared";
import type { LocalPhase } from "@/data/local-store/controller";
import type { DataKeyEntry } from "@/data/local-store/key-store";
import { BackupError, openBackup } from "./backup-file";

/** Rows per page given to the store: the progress moves at each. */
export const RESTORE_PAGE = 200;

export type RestoreDeps = {
  provider: CryptoProvider;
  /** The store's phase once opened (the controller's `open`). */
  open: () => Promise<LocalPhase>;
  /** The data key saved on this phone, if any. */
  key: () => Promise<DataKeyEntry | null>;
  /**
   * This account's Pocket, its sync mode and this phone's device id
   * (registered if needed; online): `GET me`.
   */
  device: () => Promise<{ pocketId: Id; deviceId: Id; syncMode: SyncMode }>;
  startWithKey: (entry: DataKeyEntry) => Promise<LocalStore>;
  /**
   * Keeps the Pocket on this phone, when the account's sync is off: a backup
   * is the sync-off way back (backup.md). With sync on it isn't called.
   */
  keepOnPhone: () => Promise<void>;
  /** Runs the restore as key work (`keyWork.run`). */
  work: <T>(fn: () => Promise<T>) => Promise<T>;
};

async function takeRows(
  store: LocalStore,
  rows: readonly SealedRow[],
  onProgress: (fraction: number) => void,
): Promise<void> {
  for (let at = 0; at < rows.length; at += RESTORE_PAGE) {
    const page = rows.slice(at, at + RESTORE_PAGE);
    // The relay's cursor stays where it is: these rows aren't the relay's.
    await store.applyPulled(page, store.cursor);
    onProgress(Math.min(1, (at + page.length) / rows.length));
  }
}

/**
 * Restores `file` with `words`. Throws `BackupError` (`notBackup`,
 * `wrongWords`, `otherPocket`), or the relay's error when this phone must be
 * registered and can't be (offline).
 */
export async function restoreBackup(
  d: RestoreDeps,
  file: Uint8Array,
  words: readonly string[],
  onProgress: (fraction: number) => void,
): Promise<void> {
  const opened = await openBackup(d.provider, words, file);
  onProgress(0);
  await d.work(async () => {
    const phase = await d.open();
    let store: LocalStore;
    if (phase.phase === "ready") {
      const meta = phase.store.meta;
      if (meta.pocketId !== opened.pocketId) {
        throw new BackupError("otherPocket");
      }
      if (meta.epoch !== opened.epoch) {
        // Another epoch's key: its records would only go to quarantine.
        throw new BackupError("wrongWords", "backup: another epoch");
      }
      store = phase.store;
    } else {
      const kept = await d.key();
      // A key kept for this Pocket: its sync mode is already this phone's.
      const device =
        kept && kept.pocketId === opened.pocketId
          ? { pocketId: kept.pocketId, deviceId: kept.deviceId, syncMode: null }
          : await d.device();
      if (device.pocketId !== opened.pocketId) {
        throw new BackupError("otherPocket");
      }
      store = await d.startWithKey({
        pocketId: opened.pocketId,
        deviceId: device.deviceId,
        epoch: opened.epoch,
        dataKey: opened.dataKey,
      });
      // Sync off: before any row, so nothing restored is ever pushed.
      if (device.syncMode === "local") await d.keepOnPhone();
    }
    await takeRows(store, opened.rows, onProgress);
  });
  onProgress(1);
}
