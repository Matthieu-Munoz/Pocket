// What the sync status says once the phone syncs through the relay
// (local-first Task MS2; sync.md § Status sheet; patterns § Sync status;
// 09-content § Offline and sync), pure. The range line's segment keeps its
// words (`rangeSyncText`): _hors ligne · 3 en attente_, _envoi…_, _3 non
// envoyées_; counts are the outbox's records. The sheet _Pas encore
// envoyées_ says how many are waiting and, when records came from a newer
// Pocket, the quarantine line with `update` above _Réessayer_. The settings
// footer's _Synchronisé à [heure]_ is the last complete pull.
//
// Sync off elsewhere (`syncOff`), the data home (`local`) and an expired
// session (`expired`) say nothing here: local-only's screens and Home's
// banner _Reconnecte-toi pour synchroniser_ speak for them.
import { rangeSyncText } from "@pocket/shared";
import type { RelaySyncStatus } from "@/data/local-store/sync-runner";
import { syncedAtText } from "../settings/settings-model";
import {
  couldNotSend,
  notSentYet,
  type RangeSyncView,
  SYNC_COPY,
} from "./sync-status";

/** 09-content § Offline and sync: records a newer Pocket wrote (status sheet). */
export function quarantineLine(n: number): string | null {
  if (n <= 0) return null;
  return n === 1
    ? "1 élément attend une mise à jour de Pocket."
    : `${n} éléments attendent une mise à jour de Pocket.`;
}

/** _Synchronisé à 14:32_ (Paris), or null before the first complete pull. */
export function syncedAtLine(lastSyncedAt: string | null): string | null {
  return lastSyncedAt === null ? null : syncedAtText(lastSyncedAt);
}

/** The range line's segment, or null when there is nothing to say. */
export function relayRangeView(s: RelaySyncStatus): RangeSyncView | null {
  const quarantined = s.quarantine > 0;
  switch (s.state) {
    case "offline":
      return {
        icon: "cloud_off",
        text: rangeSyncText({ state: "offline", queued: s.outbox }),
        error: false,
        opensSheet: s.outbox > 0 || quarantined,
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
        opensSheet: true,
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

export type RelaySheetLine = {
  icon: "sync" | "sync_problem" | "update";
  text: string;
};

export type RelaySheetView = {
  title: string;
  lines: RelaySheetLine[];
  /** _Réessayer_: when the relay refused (failed). */
  retry: boolean;
};

/** _Pas encore envoyées_: the outbox's count, then the quarantine line. */
export function relaySheetView(s: RelaySyncStatus): RelaySheetView {
  const failed = s.state === "failed";
  const lines: RelaySheetLine[] = [];
  if (s.outbox > 0) {
    lines.push(
      failed
        ? { icon: "sync_problem", text: couldNotSend(s.outbox) }
        : { icon: "sync", text: notSentYet(s.outbox) },
    );
  }
  const quarantine = quarantineLine(s.quarantine);
  if (quarantine) lines.push({ icon: "update", text: quarantine });
  return { title: SYNC_COPY.sheetTitle, lines, retry: failed };
}
