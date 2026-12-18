// The sync status's words (pocket-components § Sync status; patterns § Sync
// status; 09-content § Offline and sync; bars spec § Sync status in the
// range line), shared by the relay's status (relay-status.ts) and the
// header's range line. Android only: a segment at the end of the header's
// range line, present only when there is something to say.
//
// Singular forms (_1 modification pas encore envoyée_, _1 modification n’a pas pu
// être envoyée._) follow 09-content's plurals; the doc only lists the plural.

export const SYNC_COPY = {
  /** 09-content: the component's name (web sidebar item). */
  name: "Synchronisation",
  offline: "Hors ligne",
  sending: "Synchronisation…",
  sheetTitle: "Pas encore envoyées",
  retry: "Réessayer",
} as const;

export const notSentYet = (n: number) =>
  n === 1
    ? "1 modification pas encore envoyée"
    : `${n} modifications pas encore envoyées`;

export const couldNotSend = (n: number) =>
  n === 1
    ? "1 modification n’a pas pu être envoyée."
    : `${n} modifications n’ont pas pu être envoyées.`;

export type RangeSyncView = {
  icon: "cloud_off" | "sync" | "sync_problem";
  /** The words after the range's ` · ` (`rangeSyncText`). */
  text: string;
  /** Failed: the icon in `error`. */
  error: boolean;
  /** A tap opens _Pas encore envoyées_. */
  opensSheet: boolean;
};
