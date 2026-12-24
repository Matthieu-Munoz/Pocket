// What the sync status says of the changes not sent, and when it opens the
// sheet (`sync-sheet.ts`). Apart from it: every page of the web reads these,
// and only the sheet needs the rest.
import { plural } from "../format/words";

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
