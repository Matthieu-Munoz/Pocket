// The web sidebar's _Synchronisation_ item and the rail's status icon
// (patterns § Sync status, Decision 14; pocket-components § Sync status):
// the range line's states, from the browser's store. Offline (the browser
// or the relay), sending (shown once a sync has run 300 ms) and failed;
// nothing online with everything sent. The visible label stays
// _Synchronisation_ (no count on the web item); the accessible name says
// the state in the sync status's spoken words (09-content § Offline and
// sync). Sync off and an expired session say nothing here: the data-home
// screen and the sign-in redirect speak for them.

import { plural } from "@pocket/shared";

/** pocket-components § Sync status: _Sending (over 300ms)_. */
export const SENDING_SHOWN_AFTER_MS = 300;

const NAME = "Synchronisation";

export type NavSyncView = {
  icon: "cloud_off" | "sync" | "sync_problem";
  /** The accessible name (and the rail's tooltip). */
  label: string;
  /** Failed: the icon in `error`; the words stay `onSurfaceVariant`. */
  error: boolean;
  /** Sending: `sync` turns, one turn a second (reduced motion: still). */
  turning: boolean;
};

const notSentYet = (n: number) =>
  `${n} ${plural(n, "opération")} pas encore ${plural(n, "envoyée")}`;

const couldNotSend = (n: number) =>
  `${n} ${plural(n, "opération")} ${plural(n, "n’a", "n’ont")} pas pu être ${plural(n, "envoyée")}.`;

/**
 * What the item shows. `online` is `useOnline()`; `sync` the store's sync
 * status (null without a store); `sending` whether the running sync has
 * lasted `SENDING_SHOWN_AFTER_MS`.
 */
export function navSyncView({
  online,
  sync,
  sending = false,
}: {
  online: boolean;
  sync: { state: string; unsent: number } | null;
  sending?: boolean;
}): NavSyncView | null {
  const state = sync?.state ?? null;
  if (state === "off" || state === "signedOut") return null;
  const unsent = sync?.unsent ?? 0;
  if (!online || state === "offline") {
    return {
      icon: "cloud_off",
      label:
        unsent > 0
          ? `${NAME}, pas de connexion, ${notSentYet(unsent)}`
          : `${NAME}, pas de connexion`,
      error: false,
      turning: false,
    };
  }
  if (state === "failed") {
    return {
      icon: "sync_problem",
      label:
        unsent > 0 ? `${NAME}, ${couldNotSend(unsent)}` : `${NAME}, en échec`,
      error: true,
      turning: false,
    };
  }
  if (state === "syncing" && sending) {
    return { icon: "sync", label: `${NAME}…`, error: false, turning: true };
  }
  return null;
}
