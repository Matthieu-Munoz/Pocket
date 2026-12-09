// What the sync status icon shows (pocket-components § Sync status; patterns
// § Sync status; 09-content § Offline and sync), pure. Android only: an icon
// in Home's and Activity's top app bars, present only when there is
// something to say, with a count badge (queued `primary`, failed `error`).
// Queued or failed operations open the sheet _Pas encore envoyées_; offline
// with nothing queued, or sending, a tap shows the plain tooltip.
//
// Singular forms (_1 opération pas encore envoyée_, _1 opération n’a pas pu
// être envoyée._) follow 09-content's plurals; the doc only lists the plural.
import { DEVICE_MESSAGES, type Id, type Transaction } from "@pocket/shared";
import type { SyncStatus } from "@/data/sync";
import {
  type MetaPart,
  type RowContext,
  type RowText,
  rowText,
} from "../activity/days";
import { deletedMessage } from "../activity/detail";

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
  /** 09-content: the component's name (web sidebar item). */
  name: "Synchronisation",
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
      // The phone's storage failing (`storageTrouble`) says so in its own
      // words (09-content § Errors), the badge counting what failed with it;
      // the stored queue still unread, there may be nothing to count. A
      // failed status with no count otherwise falls back to the component's
      // name. The sheet offers _Réessayer_ either way.
      return {
        icon: "sync_problem",
        label: s.storageTrouble
          ? DEVICE_MESSAGES.storage
          : s.failed > 0
            ? couldNotSend(s.failed)
            : SYNC_COPY.name,
        badge: s.failed > 0 ? { count: s.failed, tone: "error" } : null,
        spinning: false,
        opensSheet: true,
      };
  }
}

const newestFirst = (a: Transaction, b: Transaction) =>
  a.date !== b.date
    ? b.date.localeCompare(a.date)
    : b.createdAt.localeCompare(a.createdAt);

export type PendingRow = {
  tx: Transaction;
  delivery: "queued" | "failed";
  /** A queued (or failed) delete: listed as _Dépense supprimée_ / _Opération supprimée_. */
  deleted: boolean;
};

/**
 * The sheet's rows, one per transaction with an operation still on the
 * phone: failed ones first, then the queued, newest first in each. A delete
 * is listed as a deletion, for a cached row (`deletedAt`) and for a row
 * fetched from an older month alike (`lookup`, deleted when `hidden`). A
 * transaction the phone can't name (a fetched row from an earlier session)
 * is left out.
 */
export function pendingRows(
  txs: readonly Transaction[],
  delivery: Record<Id, "sent" | "queued" | "failed">,
  lookup: (id: Id) => Transaction | undefined,
  hidden: ReadonlySet<Id>,
): PendingRow[] {
  const cached = new Map(txs.map((t) => [t.id, t]));
  const rows: PendingRow[] = [];
  for (const [id, state] of Object.entries(delivery) as [
    Id,
    "sent" | "queued" | "failed",
  ][]) {
    if (state === "sent") continue;
    const own = cached.get(id);
    const tx = own ?? lookup(id);
    if (!tx) continue;
    const deleted = own ? own.deletedAt !== null : hidden.has(id);
    rows.push({ tx, delivery: state, deleted });
  }
  const failed = rows.filter((r) => r.delivery === "failed");
  const queued = rows.filter((r) => r.delivery === "queued");
  const order = (a: PendingRow, b: PendingRow) => newestFirst(a.tx, b.tx);
  return [...failed.sort(order), ...queued.sort(order)];
}

const lowerFirst = (text: string) =>
  text.charAt(0).toLocaleLowerCase("fr-FR") + text.slice(1);

/** A row's text in the sheet; a deletion says so before its delivery marker. */
export function syncRowText(row: PendingRow, ctx: RowContext): RowText {
  const text = rowText(row.tx, ctx, row.delivery);
  if (!row.deleted) return text;
  const words = deletedMessage(row.tx);
  const mark: MetaPart = {
    text: lowerFirst(words),
    icon: null,
    iconFirst: false,
    tone: "default",
  };
  const last = text.lines.at(-1) ?? [];
  const marker = last.findIndex(
    (p) => p.icon === "sync" || p.icon === "sync_problem",
  );
  const at = marker === -1 ? last.length : marker;
  const lines = [
    ...text.lines.slice(0, -1),
    [...last.slice(0, at), mark, ...last.slice(at)],
  ];
  const spoken = text.spoken.replace(
    /, (pas encore envoyée|pas envoyée)\.$/,
    `, ${lowerFirst(words)}, $1.`,
  );
  return { ...text, lines, spoken };
}

/**
 * The line under the sheet's title: the storage message while the phone
 * can't read or store its queue (09-content § Errors: sync sheet rows and
 * badge), else none. Rows set aside as unreadable (`unreadable`) have no
 * copy of their own and say nothing more.
 */
export function sheetNotice(status: SyncStatus): string | null {
  return status.storageTrouble ? DEVICE_MESSAGES.storage : null;
}

/**
 * The sheet stays open while its rows are there, a retry's send included
 * (the icon is `sync` then, which opens no sheet), and while the status is
 * failed (to offer _Réessayer_); it closes once nothing is left.
 */
export function syncSheetOpen(
  open: boolean,
  rows: number,
  status: SyncStatus,
): boolean {
  return open && (rows > 0 || status.state === "failed");
}

/**
 * _Réessayer_: shown when a row failed or the status is failed (the phone's
 * storage failing leaves rows queued under a failed status). It sends the
 * failed rows again (`failedIds`), then triggers a sync, which retries the
 * storage too.
 */
export function sheetRetry(
  status: SyncStatus,
  rows: readonly PendingRow[],
): { shown: boolean; failedIds: Id[] } {
  const failedIds = rows
    .filter((r) => r.delivery === "failed")
    .map((r) => r.tx.id);
  return {
    shown: failedIds.length > 0 || status.state === "failed",
    failedIds,
  };
}
