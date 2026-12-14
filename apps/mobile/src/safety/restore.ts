// _Restaurer_ (backup.md § Restoring): the file opened with the 12 words
// gives the Pocket, its epoch and its data key. Then, as key work (the launch
// hook waits):
//
// - a store already open on that Pocket takes the file's records in (the
//   newer version of each record wins, as on a pull: nothing it holds is
//   lost);
// - otherwise, with this Pocket's key kept on the phone, the store opens
//   with that key; with none, the phone is this account's device (registered
//   if it isn't), the file's key is saved and the store opens with it (a
//   store moved aside under the same key comes back first, the controller's
//   rule); then it takes the records. With the account's sync off (`GET
//   me`), this phone becomes the Pocket's home first and keeps it; with sync
//   on, the phone syncs as before, and the outbox of an aside brought back
//   goes up.
//
// A file of another epoch than the phone's key (old words still open the
// backups made before they changed, backup.md § States) has its rows sealed
// again under the phone's key first: the store reads only its own epoch.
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
import { BackupError, openBackup, resealRows } from "./backup-file";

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
   * This phone becomes the Pocket's home (`POST pocket/home`), when the
   * account's sync is off: the phone it was on is gone (sync.md, _Je n’ai
   * plus ce téléphone_), and a phone that isn't the home is told so at
   * launch. With sync on it isn't called.
   */
  makeHome: () => Promise<void>;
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
      store = phase.store;
      if (meta.epoch !== opened.epoch) {
        const own = await d.key();
        if (own?.pocketId !== meta.pocketId || own.epoch !== meta.epoch) {
          throw new Error("restore: the open store's key isn't on this phone");
        }
        await takeRows(
          store,
          await resealRows(d.provider, opened, own, opened.rows),
          onProgress,
        );
        return;
      }
    } else {
      const kept = await d.key();
      if (kept && kept.pocketId === opened.pocketId) {
        // This Pocket's key, kept: its sync mode is already this phone's,
        // and its epoch the phone's, whatever the file's.
        store = await d.startWithKey(kept);
        await takeRows(
          store,
          await resealRows(d.provider, opened, kept, opened.rows),
          onProgress,
        );
        return;
      }
      const device = await d.device();
      if (device.pocketId !== opened.pocketId) {
        throw new BackupError("otherPocket");
      }
      // Sync off: the home first, before anything is saved here, as
      // _Recommencer à zéro_ does (a retry finds no key kept, so asks again).
      if (device.syncMode === "local") await d.makeHome();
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
