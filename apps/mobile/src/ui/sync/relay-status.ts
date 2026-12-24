// What the sync status says once the phone syncs through the relay
// (local-first Task MS2; sync.md § Status sheet; patterns § Sync status;
// 09-content § Offline and sync), pure. The range line's segment keeps its
// words (`rangeSyncText`): _hors ligne · 3 en attente_, _envoi…_, _3 non
// envoyées_; counts are the outbox's records. The sheet _Pas encore
// envoyées_ says how many are waiting and, when records came from a newer
// Pocket or an older key, the shared quarantine line with `info` above
// _Réessayer_ (sync.md § Status sheet). The settings
// footer's _Synchronisé à [heure]_ is the last complete pull.
//
// Sync off elsewhere (`syncOff`), the data home (`local`) and an expired
// session (`expired`) say nothing here: local-only's screens and Home's
// banner _Reconnecte-toi pour synchroniser_ speak for them.
import {
  couldNotSend,
  notSentYet,
  rangeSyncText,
  type SyncSheetView,
  syncSheetOpens,
  syncSheetView,
} from "@pocket/shared";
import type { RelaySyncStatus } from "@/data/local-store/sync-runner";
import { syncedAtText } from "../settings/settings-model";
import { type RangeSyncView, SYNC_COPY } from "./sync-status";

/** _Synchronisé à 14:32_ (Paris), or null before the first complete pull. */
export function syncedAtLine(lastSyncedAt: string | null): string | null {
  return lastSyncedAt === null ? null : syncedAtText(lastSyncedAt);
}

/** The range line's segment, or null when there is nothing to say. */
export function relayRangeView(s: RelaySyncStatus): RangeSyncView | null {
  const opensSheet = relaySheetOpens(s);
  switch (s.state) {
    case "offline":
      return {
        icon: "cloud_off",
        text: rangeSyncText({ state: "offline", queued: s.outbox }),
        error: false,
        opensSheet,
      };
    case "sending":
      return {
        icon: "sync",
        text: rangeSyncText({ state: "sending" }),
        error: false,
        opensSheet: false,
      };
    case "failed":
      return {
        icon: "sync_problem",
        text:
          s.outbox > 0
            ? rangeSyncText({ state: "failed", failed: s.outbox })
            : SYNC_COPY.name,
        error: true,
        opensSheet,
      };
    default:
      return null;
  }
}

/** The full words, announced politely on going offline or failing. */
export function relayStatusWords(s: RelaySyncStatus): string | null {
  switch (s.state) {
    case "offline":
      return s.outbox > 0
        ? `${SYNC_COPY.offline}, ${notSentYet(s.outbox)}`
        : SYNC_COPY.offline;
    case "sending":
      return SYNC_COPY.sending;
    case "failed":
      return s.outbox > 0 ? couldNotSend(s.outbox) : SYNC_COPY.name;
    default:
      return null;
  }
}

const sheetStatus = (s: RelaySyncStatus) => ({
  state: s.state,
  unsent: s.outbox,
  quarantine: s.quarantine,
});

/** Whether _Pas encore envoyées_ has something to show or to try again. */
export const relaySheetOpens = (s: RelaySyncStatus): boolean =>
  syncSheetOpens(sheetStatus(s));

/** _Pas encore envoyées_, as both apps show it (`syncSheetView`). */
export const relaySheetView = (s: RelaySyncStatus): SyncSheetView =>
  syncSheetView(sheetStatus(s));
