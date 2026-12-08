// What the sync status icon shows (pocket-components § Sync status; patterns
// § Sync status; 09-content § Offline and sync), pure. Android only: an icon
// in Home's and Activity's top app bars, present only when there is
// something to say, with a count badge (queued `primary`, failed `error`).
// Queued or failed operations open the sheet _Pas encore envoyées_; offline
// with nothing queued, or sending, a tap shows the plain tooltip.
//
// Singular forms (_1 opération pas encore envoyée_, _1 opération n’a pas pu
// être envoyée._) follow 09-content's plurals; the doc only lists the plural.
import type { Id, Transaction } from "@pocket/shared";
import type { SyncStatus } from "@/data/sync";

export type SyncStatusView = {
  icon: "cloud_off" | "sync" | "sync_problem";
  /** The icon button's label and tooltip. */
  label: string;
  badge: { count: number; tone: "primary" | "error" } | null;
  /** `sync` turns once a second (not under reduced motion). */
  spinning: boolean;
  /** A tap opens _Pas encore envoyées_ (else the tooltip). */
  opensSheet: boolean;
};

export const SYNC_COPY = {
  offline: "Pas de connexion",
  sending: "Synchronisation…",
  sheetTitle: "Pas encore envoyées",
  retry: "Réessayer",
} as const;

const notSentYet = (n: number) =>
  n === 1
    ? "1 opération pas encore envoyée"
    : `${n} opérations pas encore envoyées`;

const couldNotSend = (n: number) =>
  n === 1
    ? "1 opération n’a pas pu être envoyée."
    : `${n} opérations n’ont pas pu être envoyées.`;

export function syncStatusView(s: SyncStatus): SyncStatusView | null {
  switch (s.state) {
    case "idle":
      return null;
    case "offline":
      return s.queued > 0
        ? {
            icon: "cloud_off",
            label: `${SYNC_COPY.offline}, ${notSentYet(s.queued)}`,
            badge: { count: s.queued, tone: "primary" },
            spinning: false,
            opensSheet: true,
          }
        : {
            icon: "cloud_off",
            label: SYNC_COPY.offline,
            badge: null,
            spinning: false,
            opensSheet: false,
          };
    case "sending":
      return {
        icon: "sync",
        label: SYNC_COPY.sending,
        badge: null,
        spinning: true,
        opensSheet: false,
      };
    case "failed":
      return {
        icon: "sync_problem",
        label: couldNotSend(s.failed),
        badge: { count: s.failed, tone: "error" },
        spinning: false,
        opensSheet: true,
      };
  }
}

const newestFirst = (a: Transaction, b: Transaction) =>
  a.date !== b.date
    ? b.date.localeCompare(a.date)
    : b.createdAt.localeCompare(a.createdAt);

/** The sheet's rows: failed ones first, then the queued, newest first in each. */
export function pendingTransactions(
  txs: readonly Transaction[],
  delivery: Record<Id, "sent" | "queued" | "failed">,
): Transaction[] {
  const failed = txs.filter((t) => delivery[t.id] === "failed");
  const queued = txs.filter((t) => delivery[t.id] === "queued");
  return [...failed.sort(newestFirst), ...queued.sort(newestFirst)];
}
