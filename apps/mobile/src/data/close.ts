// Close data on the phone (Phase 5 plan, Decisions: What the close writes,
// Reopen, Late changes, Offline, Projections). Pure.
//
// - Closing and reopening are online only (store.ts): the answer is written
//   into the cache at once (`withClose`, `withReopen`), then a bootstrap
//   brings the rest.
// - An op queued into a closed month shows its late change optimistically:
//   the month's left to spend recomputed with the queue minus without it
//   (`lateChange` on both sides, so the stored snapshot and the older history
//   cancel out) moves the one `lateChange` entry from that month into the
//   open month, as the server's `carryLateChanges` will. Once the server has
//   the op and its carry, the cache has both and the difference is 0: no
//   double count.
// - The projections take today's month input (`comingMonthsInput`); each
//   loan starts from the phone's remaining, which counts payments older than
//   the cache.
import {
  type Account,
  type AheadResponse,
  addMonths,
  type BootstrapResponse,
  budgetMonthOf,
  type CarriedEntry,
  type Cents,
  type CloseResponse,
  closePreview,
  comingMonths,
  type Id,
  type IsoDate,
  lateChange,
  liveClose,
  loanRemaining,
  type MonthClose,
  type MonthInput,
  type MonthKey,
  milestones,
  monthToClose,
  type PendingTransfer,
  type Transaction,
} from "@pocket/shared";
import { monthInputFor } from "./month-input";
import type { LocalData } from "./view";

/** Upsert by id. */
function upsert<T extends { id: Id }>(rows: T[], next: T[]): T[] {
  const byId = new Map(next.map((r) => [r.id, r]));
  const kept = rows.map((r) => byId.get(r.id) ?? r);
  const known = new Set(rows.map((r) => r.id));
  return [...kept, ...next.filter((r) => !known.has(r.id))];
}

/**
 * The id of the phone's skip override for this line and month (a UUID, so a
 * stored cache still parses): one per line and month, apart from the
 * server's (the next bootstrap brings those).
 */
function skipId(month: MonthKey, lineId: Id): Id {
  return `${month.replace("-", "")}00-0000-7000-8001-${lineId.slice(-12)}` as Id;
}

/**
 * Close and reopen refused while ops are still unsent after the sync (a 5xx,
 * a rejected op): _[n] opérations pas encore envoyées seront comptées à
 * l’envoi._ (09-content § Month close; the singular follows its plurals).
 */
export function queuedAtCloseText(n: number): string {
  return n === 1
    ? "1 opération pas encore envoyée sera comptée à l’envoi."
    : `${n} opérations pas encore envoyées seront comptées à l’envoi.`;
}

/**
 * The reopen's refusal for the same reason: _[n] opérations pas encore
 * envoyées : envoie-les avant de rouvrir._ (09-content § Month close),
 * offered with _Réessayer_.
 */
export function queuedAtReopenText(n: number): string {
  return n === 1
    ? "1 opération pas encore envoyée : envoie-la avant de rouvrir."
    : `${n} opérations pas encore envoyées : envoie-les avant de rouvrir.`;
}

/** The `ApiError` code of either refusal. */
export const QUEUED_AT_CLOSE = "queued";

/**
 * `POST close`'s answer in the cache: the close, its carried entries, and
 * what its effects wrote (an override 0 for each unresolved due item, the
 * archived lines and accounts). The pending transfer is the caller's (the
 * store moves the pot's owed back with it).
 */
export function withClose(
  cache: BootstrapResponse,
  answer: CloseResponse,
): BootstrapResponse {
  const { close, carried } = answer;
  const { month, closedAt } = close;
  const skipped = new Set(close.effects.skippedLineIds);
  const kept = cache.overrides.filter(
    (o) => !(o.month === month && skipped.has(o.lineId)),
  );
  const overrides = [
    ...kept,
    ...[...skipped].map((lineId) => {
      const before = cache.overrides.find(
        (o) => o.month === month && o.lineId === lineId,
      );
      return {
        id: before?.id ?? skipId(month, lineId),
        createdAt: before?.createdAt ?? closedAt,
        updatedAt: closedAt,
        lineId,
        month,
        amount: 0,
      };
    }),
  ];
  const archivedLines = new Set(close.effects.archivedLineIds);
  const archivedAccounts = new Set(close.effects.archivedAccountIds);
  return {
    ...cache,
    closes: upsert(cache.closes, [close]),
    carried: upsert(cache.carried, carried),
    overrides,
    lines: cache.lines.map((l) =>
      archivedLines.has(l.id) && l.archivedAt === null
        ? { ...l, archivedAt: closedAt }
        : l,
    ),
    accounts: cache.accounts.map((a) =>
      archivedAccounts.has(a.id) && a.archivedAt === null
        ? { ...a, archivedAt: closedAt }
        : a,
    ),
  };
}

/** The undone leftover transfers a reopen soft-deletes (a done one stays). */
export function reopenedTransfers(
  cache: BootstrapResponse,
  close: MonthClose,
): PendingTransfer[] {
  const at = close.reopenedAt ?? close.updatedAt;
  return cache.pendingTransfers
    .filter(
      (p) =>
        (p.kind === "leftoverToPot" || p.kind === "coverFromPot") &&
        p.sourceMonth === close.month &&
        p.doneAt === null &&
        p.deletedAt === null,
    )
    .map((p) => ({ ...p, deletedAt: at, updatedAt: at }));
}

/**
 * `POST reopen`'s answer in the cache: the close reopened; its carries and
 * every late change from the month gone; what its effects wrote undone (the
 * skips' overrides deleted, the archived unarchived). The transfers
 * (`reopenedTransfers`) are the caller's.
 */
export function withReopen(
  cache: BootstrapResponse,
  close: MonthClose,
): BootstrapResponse {
  const { month } = close;
  const before = cache.closes.find(
    (c) => c.id === close.id || (c.month === month && c.reopenedAt === null),
  );
  const effects = [close.effects, before?.effects].filter(
    (e) => e !== undefined,
  );
  const skipped = new Set(effects.flatMap((e) => e.skippedLineIds));
  const lines = new Set(effects.flatMap((e) => e.archivedLineIds));
  const accounts = new Set(effects.flatMap((e) => e.archivedAccountIds));
  return {
    ...cache,
    closes: upsert(cache.closes, [close]),
    carried: cache.carried.filter((c) => c.fromMonth !== month),
    overrides: cache.overrides.filter(
      (o) => !(o.month === month && skipped.has(o.lineId)),
    ),
    lines: cache.lines.map((l) =>
      lines.has(l.id) ? { ...l, archivedAt: null } : l,
    ),
    accounts: cache.accounts.map((a) =>
      accounts.has(a.id) ? { ...a, archivedAt: null } : a,
    ),
  };
}

// ---- late changes ----

/** The id of the phone's late-change entry from `from` into `into` (a UUID, so a stored cache still parses). */
function lateChangeId(from: MonthKey, into: MonthKey): Id {
  return `00000000-0000-7000-8000-${from.replace("-", "")}${into.replace("-", "")}` as Id;
}

/** The budget month a row counts for (as the engine reads it). */
function countedMonth(tx: Transaction, rules: BootstrapResponse["rules"]) {
  return tx.countsFor ?? budgetMonthOf(tx.date, rules);
}

/**
 * The rows a queued edit moved to another budget month (a date or a
 * _Compte pour_ changed), by id: the month their cached (server) version
 * counts for. Activity's _Ajoutée après clôture_ lists a row moved out of a
 * closed month after its close (it still changed that month). Once the edit
 * is sent the server's row only knows its new month, so the entry goes.
 */
export function countedBefore(
  cached: BootstrapResponse,
  local: Pick<LocalData, "transactions">,
): Record<Id, MonthKey> {
  const { rules } = cached;
  const out: Record<Id, MonthKey> = {};
  if (rules.length === 0) return out;
  const before = new Map(cached.transactions.map((t) => [t.id, t]));
  for (const tx of local.transactions) {
    const was = before.get(tx.id);
    if (!was || was === tx) continue;
    const from = countedMonth(was, rules);
    if (from !== countedMonth(tx, rules)) out[tx.id] = from;
  }
  return out;
}

/**
 * The carried entries with the late changes of the queued ops: for each
 * closed month whose rows the queue changes, `lateChange` with the queue
 * minus without it, added to the month's one `lateChange` entry into the
 * open month (`today`'s); an entry that comes to 0 goes. `local` is the cache
 * with the queue applied, cached the cache alone.
 */
export function withLateChanges(
  cached: BootstrapResponse,
  local: LocalData,
  today: IsoDate,
): CarriedEntry[] {
  const { rules } = cached;
  if (rules.length === 0) return local.carried;
  const open = budgetMonthOf(today, rules);
  const before = new Map(cached.transactions.map((t) => [t.id, t]));
  const touched = new Set<MonthKey>();
  for (const tx of local.transactions) {
    const was = before.get(tx.id);
    if (was === tx) continue;
    touched.add(countedMonth(tx, rules));
    if (was) touched.add(countedMonth(was, rules));
  }

  let carried = local.carried;
  for (const month of [...touched].sort()) {
    if (month >= open) continue;
    const close = liveClose(local.closes, month);
    if (!close) continue;
    const now = monthInputFor(local, month, today);
    if (!now) continue;
    const without: MonthInput = {
      ...now,
      transactions: cached.transactions,
      pendingTransfers: cached.pendingTransfers,
      pots: cached.pots,
    };
    const delta =
      lateChange(close.snapshot, closePreview(now, [])) -
      lateChange(close.snapshot, closePreview(without, []));
    if (delta === 0) continue;
    const entry = carried.find(
      (c) =>
        c.reason === "lateChange" &&
        c.fromMonth === month &&
        c.intoMonth === open,
    );
    const amount = (entry?.amount ?? 0) + delta;
    const rest = carried.filter((c) => c !== entry);
    carried =
      amount === 0
        ? rest
        : [
            ...rest,
            {
              id: entry?.id ?? lateChangeId(month, open),
              createdAt: entry?.createdAt ?? cached.serverTime,
              updatedAt: cached.serverTime,
              intoMonth: open,
              amount,
              reason: "lateChange",
              fromMonth: month,
              lineId: null,
            },
          ];
  }
  return carried;
}

/** _Modifié après clôture : [montant]_: Σ the month's late-change entries; null with none. */
export function lateChangeOf(
  data: Pick<BootstrapResponse, "carried">,
  month: MonthKey,
): Cents | null {
  const entries = data.carried.filter(
    (c) => c.reason === "lateChange" && c.fromMonth === month,
  );
  return entries.length === 0
    ? null
    : entries.reduce((sum, c) => sum + c.amount, 0);
}

/** The banner's `monthToClose`: the earliest past month without a live close. */
export function monthToCloseFor(
  data: Pick<BootstrapResponse, "closes" | "rules">,
  today: IsoDate,
): MonthKey | null {
  return monthToClose(data.closes, data.rules, today);
}

// ---- projections ----

/**
 * The projections' input (`comingMonths`, `milestones`): today's month input
 * from the phone's data, every cached row included. A loan's starting
 * remaining is moved so that `loanRemaining` over the cached rows gives the
 * phone's remaining (the server's over every row, moved by the queue).
 * Null before setup.
 */
export function comingMonthsInput(
  data: LocalData,
  today: IsoDate,
): MonthInput | null {
  if (data.rules.length === 0) return null;
  const input = monthInputFor(data, budgetMonthOf(today, data.rules), today);
  if (!input) return null;
  const remaining = new Map(
    data.accounts
      .filter((a) => a.kind === "loan")
      .map((a) => [a.id, a.balance]),
  );
  const accounts = input.accounts.map((account): Account => {
    const phone = remaining.get(account.id);
    if (phone === undefined) return account;
    const gap = phone - loanRemaining(account, data.transactions, data.lines);
    return gap === 0
      ? account
      : { ...account, startingBalance: account.startingBalance + gap };
  });
  return { ...input, accounts };
}

/**
 * Les mois à venir from the cache, offline as online: `count` months from
 * `from` (default: the month after today's), as `GET ahead` answers. Null
 * before setup, or for a `from` before today's month (the route's 400).
 */
export function aheadFor(
  data: LocalData,
  today: IsoDate,
  from?: MonthKey,
  count = 12,
): AheadResponse | null {
  const input = comingMonthsInput(data, today);
  if (!input) return null;
  const start = from ?? addMonths(input.month, 1);
  if (start < input.month) return null;
  return {
    months: comingMonths(input, start, count),
    milestones: milestones(input, start, count),
  };
}
