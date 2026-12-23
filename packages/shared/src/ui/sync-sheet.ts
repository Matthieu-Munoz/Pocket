// The sheet _Pas encore envoyées_ and when the sync status opens it (patterns
// § Sync status; 09-content § Offline and sync), for both apps: how many
// changes wait, the records kept aside, and _Réessayer_ once a sync failed.
import { plural } from "../format/words";
import { quarantineLine } from "../keys/copy";

export const SYNC_SHEET_COPY = {
  /** The component's name. */
  name: "Synchronisation",
  title: "Pas encore envoyées",
  /** Failed with nothing to count: the web item's own words. */
  failed: "Synchronisation, en échec",
  retry: "Réessayer",
} as const;

/** _2 modifications pas encore envoyées_. */
export const notSentYet = (n: number): string =>
  `${n} ${plural(n, "modification")} pas encore ${plural(n, "envoyée")}`;

/** _3 modifications n’ont pas pu être envoyées._ */
export const couldNotSend = (n: number): string =>
  `${n} ${plural(n, "modification")} ${plural(n, "n’a", "n’ont")} pas pu être ${plural(n, "envoyée")}.`;

export type SyncSheetStatus = {
  /** The store's sync state, `offline` when the device itself is. */
  state: string | null;
  /** The changes not sent. */
  unsent: number;
  /** The records this device can't read, kept aside. */
  quarantine: number;
};

/** Whether a press on the status opens the sheet; otherwise it is text. */
export function syncSheetOpens(s: SyncSheetStatus): boolean {
  if (s.state === "failed") return true;
  return s.state === "offline" && (s.unsent > 0 || s.quarantine > 0);
}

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
