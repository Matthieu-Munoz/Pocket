// The sheet _Pas encore envoyées_ and when the sync status opens it (patterns
// § Sync status; 09-content § Offline and sync), for both apps: how many
// changes wait, the records kept aside, and _Réessayer_ once a sync failed.
import { quarantineLine } from "../keys/copy";
import { couldNotSend, notSentYet, type SyncSheetStatus } from "./sync-waits";

export const SYNC_SHEET_COPY = {
  /** The component's name. */
  name: "Synchronisation",
  title: "Pas encore envoyées",
  /** Failed with nothing to count: the web item's own words. */
  failed: "Synchronisation, en échec",
  retry: "Réessayer",
} as const;

export type SyncSheetLine = {
  icon: "sync" | "sync_problem" | "info";
  text: string;
};

export type SyncSheetView = {
  title: string;
  lines: SyncSheetLine[];
  /** _Réessayer_: when the relay refused (failed). */
  retry: boolean;
};

export function syncSheetView(s: SyncSheetStatus): SyncSheetView {
  const failed = s.state === "failed";
  const lines: SyncSheetLine[] = [];
  if (s.unsent > 0)
    lines.push(
      failed
        ? { icon: "sync_problem", text: couldNotSend(s.unsent) }
        : { icon: "sync", text: notSentYet(s.unsent) },
    );
  else if (failed)
    lines.push({ icon: "sync_problem", text: SYNC_SHEET_COPY.failed });
  if (s.quarantine > 0)
    lines.push({ icon: "info", text: quarantineLine(s.quarantine) });
  return {
    title:
      failed && s.unsent === 0 ? SYNC_SHEET_COPY.name : SYNC_SHEET_COPY.title,
    lines,
    retry: failed,
  };
}
