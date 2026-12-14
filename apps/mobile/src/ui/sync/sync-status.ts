// What the sync status says (pocket-components § Sync status; patterns
// § Sync status; 09-content § Offline and sync; bars spec § Sync status in
// the range line), pure. Android only: a segment at the end of the header's
// range line (`rangeSyncView`), present only when there is something to
// say; `syncStatusView` keeps the full spoken words and the counts.
// Queued or failed operations open the sheet _Pas encore envoyées_; offline
// with nothing queued, or sending, a tap shows the plain tooltip.
//
// Singular forms (_1 opération pas encore envoyée_, _1 opération n’a pas pu
// être envoyée._) follow 09-content's plurals; the doc only lists the plural.
import {
  DEVICE_MESSAGES,
  type Id,
  rangeSyncText,
  type Transaction,
} from "@pocket/shared";
import type { SyncStatus } from "@/data/sync";
import {
  type MetaPart,
  type RowContext,
  type RowText,
  rowText,
} from "../activity/days";
import { deletedMessage } from "../activity/detail";
import { type Report, settle } from "../settle";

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

export const notSentYet = (n: number) =>
  n === 1
    ? "1 opération pas encore envoyée"
    : `${n} opérations pas encore envoyées`;

export const couldNotSend = (n: number) =>
  n === 1
    ? "1 opération n’a pas pu être envoyée."
    : `${n} opérations n’ont pas pu être envoyées.`;

export function syncStatusView(s: SyncStatus): SyncStatusView | null {
  // The phone's storage in trouble comes first, offline included: the sheet
  // must stay reachable for _Réessayer_ (`retryStorage`).
  if (s.storageTrouble && s.state !== "sending")
    return {
      icon: "sync_problem",
      label: DEVICE_MESSAGES.storage,
      badge: s.failed > 0 ? { count: s.failed, tone: "error" } : null,
      spinning: false,
      opensSheet: true,
    };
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
      // A failed status with no count (the storage case is above) falls
      // back to the component's name. The sheet offers _Réessayer_.
      return {
        icon: "sync_problem",
        label: s.failed > 0 ? couldNotSend(s.failed) : SYNC_COPY.name,
        badge: s.failed > 0 ? { count: s.failed, tone: "error" } : null,
        spinning: false,
        opensSheet: true,
      };
  }
}

export type RangeSyncView = {
  icon: "cloud_off" | "sync" | "sync_problem";
  /** The words after the range's ` · ` (`rangeSyncText`). */
  text: string;
  /** Failed: the icon in `error`. */
  error: boolean;
  /** A tap opens _Pas encore envoyées_. */
  opensSheet: boolean;
};

/**
 * The range line's sync segment (bars spec § Sync status in the range
 * line), which replaces the app-bar icon: none online with nothing
 * pending; _hors ligne_ (_· 2 en attente_, which opens the sheet); _envoi…_
 * after 300 ms of sending; _3 non envoyées_ in error, which opens the sheet.
 * With nothing to count (the phone's storage failing before anything was
 * queued) the failed segment says the component's name, never _0_.
 */
export function rangeSyncView(s: SyncStatus): RangeSyncView | null {
  const failed = (): RangeSyncView => ({
    icon: "sync_problem",
    text:
      s.failed > 0
        ? rangeSyncText({ state: "failed", failed: s.failed })
        : SYNC_COPY.name,
    error: true,
    opensSheet: true,
  });
  if (s.storageTrouble && s.state !== "sending") return failed();
  switch (s.state) {
    case "idle":
      return null;
    case "offline":
      return {
        icon: "cloud_off",
        text: rangeSyncText({ state: "offline", queued: s.queued }),
        error: false,
        opensSheet: s.queued > 0,
      };
    case "sending":
      return {
        icon: "sync",
        text: rangeSyncText({ state: "sending" }),
        error: false,
        opensSheet: false,
      };
    case "failed":
      return failed();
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

/**
 * A row's text in the sheet. A deletion takes two lines so all of it can be
 * read: the name's line, then the deletion and its delivery marker.
 */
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
  const isMarker = (p: MetaPart) =>
    p.icon === "sync" || p.icon === "sync_problem";
  const at = text.lines.findIndex((line) => line.some(isMarker));
  const markers = at === -1 ? [] : (text.lines[at]?.filter(isMarker) ?? []);
  const lines = text.lines
    .map((line) => line.filter((p) => !isMarker(p)))
    .filter((line) => line.length > 0);
  const spoken = text.spoken.replace(
    /, (pas encore envoyée|pas envoyée)\.$/,
    `, ${lowerFirst(words)}, $1.`,
  );
  return { ...text, lines: [...lines, [mark, ...markers]], spoken };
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
  return (
    open &&
    (rows > 0 || status.state === "failed" || status.storageTrouble === true)
  );
}

/**
 * _Réessayer_: shown when a row failed, the status is failed, or the phone's
 * storage is in trouble. It sends the failed rows again (`failedIds`), retries
 * the storage when it is in trouble (`storage`: `retryStorage()`, which works
 * offline too), then triggers a sync (which does nothing offline).
 */
export function sheetRetry(
  status: SyncStatus,
  rows: readonly PendingRow[],
): { shown: boolean; failedIds: Id[]; storage: boolean } {
  const failedIds = rows
    .filter((r) => r.delivery === "failed")
    .map((r) => r.tx.id);
  const storage = status.storageTrouble === true;
  return {
    shown: failedIds.length > 0 || status.state === "failed" || storage,
    failedIds,
    storage,
  };
}

/** What a _Réessayer_ retries: `sheetRetry`'s, or step 2's of a close. */
export type PendingRetry = { storage: boolean; failedIds: readonly Id[] };

export type RetryDeps = {
  retryStorage: () => Promise<unknown>;
  retryFailed: (id: Id) => Promise<unknown>;
  retrySync: () => Promise<unknown>;
};

/**
 * The one _Réessayer_ (the sync sheet's, and step 2's of a close): the
 * storage first when in trouble (it works offline), then each failed row,
 * then a sync (which does nothing offline), so failed ops with no row (a
 * skip) go too.
 */
export async function retryPending(
  action: PendingRetry,
  deps: RetryDeps,
): Promise<void> {
  if (action.storage) await deps.retryStorage();
  await Promise.all(action.failedIds.map((id) => deps.retryFailed(id)));
  await deps.retrySync();
}

/**
 * A _Réessayer_ button's tap: busy (`setBusy(true)`, the button's loading
 * state) until the retry settles; a tap while one runs does nothing. A
 * failure is reported (`settle`) and frees the button.
 */
export function retryRunner(
  run: (action: PendingRetry) => Promise<unknown>,
  setBusy: (busy: boolean) => void,
  report?: Report,
): (action: PendingRetry) => void {
  let busy = false;
  return (action) => {
    if (busy) return;
    busy = true;
    setBusy(true);
    settle(
      run(action),
      {
        always: () => {
          busy = false;
          setBusy(false);
        },
      },
      report,
    );
  };
}

/**
 * A sheet row opens its transaction, except a queued deletion (nothing left
 * to see). A failed deletion opens, so its note offers _Réessayer_ and
 * _Supprimer_ (patterns § Offline).
 */
export function sheetRowOpens(row: PendingRow): boolean {
  return !row.deleted || row.delivery === "failed";
}

/**
 * The status with its counts in transactions, as the sheet's rows and
 * 09-content's _opération_ (a transaction) count them: an upsert then a
 * delete of one row is 1. Ops with no transaction behind them (none on the
 * phone so far) keep the status's own count.
 */
export function syncCounts(
  status: SyncStatus,
  delivery: Record<Id, "sent" | "queued" | "failed">,
): SyncStatus {
  let queued = 0;
  let failed = 0;
  for (const state of Object.values(delivery)) {
    if (state === "queued") queued++;
    else if (state === "failed") failed++;
  }
  return {
    ...status,
    queued: queued > 0 ? queued : status.queued,
    failed: failed > 0 ? failed : status.failed,
  };
}
