// patterns.md § Offline: the first time something is queued while offline,
// the snackbar _Enregistrée sur le téléphone. Envoi dès que possible._
// shows; later saves in the same offline period are silent (the sync status
// shows the count). Pure; Add keeps one for the app session.
//
// The period ends when the phone is seen back online with nothing failed
// (`idle`), when the queue is seen empty (what it queued has been sent, so it
// was online in between, possibly while Add was closed), or when a save goes
// through online.
import type { SyncStatus } from "@/data/sync";

export type OfflineNotice = {
  /** A save went into the queue: true when it's the first of the offline period. */
  saved(queuedOffline: boolean): boolean;
  /** The sync status as Add sees it. */
  status(status: SyncStatus): void;
};

export function createOfflineNotice(): OfflineNotice {
  let noticed = false;
  return {
    saved(queuedOffline) {
      if (!queuedOffline) {
        noticed = false;
        return false;
      }
      if (noticed) return false;
      noticed = true;
      return true;
    },
    status(status) {
      if (status.state === "idle" || status.queued === 0) noticed = false;
    },
  };
}
