// Activity's search and filters on the phone's cached months, in memory
// (patterns § Search and filter; activity.md § Search and filters). Pure.
//
// - The query: every word must be found in the description, the line, its
//   group, a tag, the account(s) or the pot(s), case and accents ignored
//   (`searchKey`, the same folding as the server); or the query reads as an
//   amount (`amountQuery`: `12,40` exactly, `12` from 12,00 € to 12,99 €).
// - Filters combine with AND across chips and OR within one. _Hors plan_ is
//   an expense or refund without a line; _Avant Pocket_ is its own type.
// - _Période_ scopes by the month an operation counts for; unset is _Tout_.
// - _Ajoutée après clôture_ (wave 5d, decision 1): a closed month's
//   operations created or edited after its close (`updatedAt` after
//   `closedAt`). A deleted one can't be listed; the late change still counts
//   it. It has no picker: the closed summary's _Modifié après clôture_ sets
//   it, and its chip's `close` clears it.
import {
  activityHighlights,
  addMonths,
  amountQuery,
  budgetMonthOf,
  countedMonthOf,
  type Id,
  type MonthClose,
  type MonthKey,
  type ReportBar,
  searchKey,
  type Tag,
  type Transaction,
} from "@pocket/shared";
import { type RowContext, rowContext } from "./days";

export type Period = "thisMonth" | "lastMonth" | "thisYear" | "all";
export type TypeFilter =
  | "expense"
  | "income"
  | "refund"
  | "transfer"
  | "adjustment"
  | "beforePocket";

/** The _Ligne_ chip's _Hors plan_ choice. */
export const UNPLANNED = "unplanned" as const;
export type LineChoice = Id | typeof UNPLANNED;

export type ActivityFilters = {
  report?: { bar: ReportBar; month: MonthKey | null };
  /** Rapports over every month it shows: nothing counted before the first. */
  since?: MonthKey;
  query: string;
  /** Null: not set (_Tout_ while searching). */
  period: Period | null;
  lines: LineChoice[];
  tags: Id[];
  /** _Compte_: accounts and pots. */
  accounts: Id[];
  pots: Id[];
  types: TypeFilter[];
  /** _Ajoutée après clôture_: the closed month and when it was closed. */
  afterClose: { month: MonthKey; since: string } | null;
};

export const NO_FILTERS: ActivityFilters = {
  query: "",
  period: null,
  lines: [],
  tags: [],
  accounts: [],
  pots: [],
  types: [],
  afterClose: null,
};

/** Activity on a closed month's operations added or edited after its close. */
export function afterCloseFilters(
  close: Pick<MonthClose, "month" | "closedAt">,
): ActivityFilters {
  return {
    ...NO_FILTERS,
    afterClose: { month: close.month, since: close.closedAt },
  };
}

/**
 * The _Ajoutée après clôture_ filter for a month, from its standing close;
 * null when the month has none (never closed, or reopened since).
 */
export function afterCloseFiltersFor(
  closes: readonly Pick<MonthClose, "month" | "closedAt" | "reopenedAt">[],
  month: MonthKey,
): ActivityFilters | null {
  const close = closes.find((c) => c.month === month && c.reopenedAt === null);
  return close ? afterCloseFilters(close) : null;
}

/** Number of fixed constraints supplied by a history route. */
export function setFilterCount(f: ActivityFilters): number {
  return [
    f.period !== null,
    !!f.report || f.lines.length > 0,
    f.tags.length > 0,
    f.accounts.length + f.pots.length > 0,
    f.types.length > 0,
    f.afterClose !== null,
  ].filter(Boolean).length;
}

/** A query or any filter: search mode (the month switcher hides). */
export function isSearching(f: ActivityFilters): boolean {
  return f.query.trim() !== "" || setFilterCount(f) > 0;
}

export type SearchContext = RowContext & {
  tags: Map<Id, Tag>;
  /** Rows a queued edit moved to another month: where they counted before (LocalData.countedBefore). */
  countedBefore: Record<Id, MonthKey>;
  /** Rows moved out of closed months after their close, by the server's log (LocalData.movedOut). */
  movedOut: Record<Id, MonthKey[]>;
};

export function searchContext(
  data: Parameters<typeof rowContext>[0] & {
    tags: Tag[];
    countedBefore?: Record<Id, MonthKey>;
    movedOut?: Record<Id, MonthKey[]>;
  },
  today = data.today,
): SearchContext {
  return {
    ...rowContext(data, today),
    tags: new Map(data.tags.map((t) => [t.id, t])),
    countedBefore: data.countedBefore ?? {},
    movedOut: data.movedOut ?? {},
  };
}

/** Everything a query's words can be found in, folded. */
function haystack(tx: Transaction, ctx: SearchContext): string {
  const line = tx.lineId ? ctx.lines.get(tx.lineId) : undefined;
  const group = line ? ctx.groups.get(line.groupId) : undefined;
  const names = [
    tx.description,
    // An expense's own name (owner round, item 4); a cache from before has none.
    tx.name ?? null,
    line?.name,
    group?.name,
    ...tx.tags,
    ...[tx.accountId, tx.toAccountId].map((id) =>
      id ? ctx.accounts.get(id)?.name : undefined,
    ),
    ...[tx.potId, tx.toPotId, tx.paidFromPotId].map((id) =>
      id ? ctx.pots.get(id)?.name : undefined,
    ),
  ];
  return searchKey(names.filter(Boolean).join("\n"));
}

const words = (query: string) =>
  searchKey(query)
    .split(/\s+/)
    .filter((w) => w !== "");

function inPeriod(
  tx: Transaction,
  period: Period | null,
  ctx: SearchContext,
): boolean {
  if (period === null || period === "all") return true;
  const current = budgetMonthOf(ctx.today, ctx.rules);
  const month = countedMonthOf(tx, ctx.counted);
  if (period === "thisMonth") return month === current;
  if (period === "lastMonth") return month === addMonths(current, -1);
  return month.slice(0, 4) === current.slice(0, 4);
}

function matchesChips(
  tx: Transaction,
  f: ActivityFilters,
  ctx: SearchContext,
): boolean {
  if (f.report?.month && countedMonthOf(tx, ctx.counted) !== f.report.month)
    return false;
  if (f.since && countedMonthOf(tx, ctx.counted) < f.since) return false;
  // A report bar with no lines has no operations, never the whole ledger.
  if (f.report || f.lines.length > 0) {
    const unplanned =
      tx.lineId === null && (tx.type === "expense" || tx.type === "refund");
    const hit =
      (tx.lineId !== null && f.lines.includes(tx.lineId)) ||
      (unplanned && f.lines.includes(UNPLANNED));
    if (!hit) return false;
  }
  if (f.tags.length > 0) {
    const names = new Set(
      f.tags.map((id) => searchKey(ctx.tags.get(id)?.name ?? "")),
    );
    if (!tx.tags.some((t) => names.has(searchKey(t)))) return false;
  }
  if (f.accounts.length + f.pots.length > 0) {
    const account = [tx.accountId, tx.toAccountId].some(
      (id) => id !== null && f.accounts.includes(id),
    );
    const pot = [tx.potId, tx.toPotId, tx.paidFromPotId].some(
      (id) => id !== null && f.pots.includes(id),
    );
    if (!account && !pot) return false;
  }
  if (f.types.length > 0) {
    if (!f.types.includes(tx.beforePocket ? "beforePocket" : tx.type))
      return false;
  }
  if (f.afterClose) {
    // Counted for the closed month, or moved out of it after the close (it
    // still changed that month): while the edit is queued, the cache says
    // where it counted; once sent, the server's closed-month log does.
    const { month } = f.afterClose;
    const moved =
      ctx.countedBefore[tx.id] === month ||
      (ctx.movedOut[tx.id]?.includes(month) ?? false);
    if (countedMonthOf(tx, ctx.counted) !== month && !moved) return false;
    if (Date.parse(tx.updatedAt) <= Date.parse(f.afterClose.since))
      return false;
  }
  return inPeriod(tx, f.period, ctx);
}

export type SearchResults = {
  /** Live matches, in the order given. */
  results: Transaction[];
  /** Those found by their amount (the whole amount is highlighted). */
  amountMatches: Set<Id>;
};

export function filterTransactions(
  txs: Transaction[],
  f: ActivityFilters,
  ctx: SearchContext,
): SearchResults {
  const query = f.query.trim();
  const terms = words(query);
  const amount = amountQuery(query);
  const results: Transaction[] = [];
  const amountMatches = new Set<Id>();
  for (const tx of txs) {
    if (tx.deletedAt !== null || !matchesChips(tx, f, ctx)) continue;
    if (terms.length === 0) {
      results.push(tx);
      continue;
    }
    const abs = Math.abs(tx.amount);
    const byAmount = amount !== null && abs >= amount.min && abs <= amount.max;
    const text = haystack(tx, ctx);
    const byText = terms.every((w) => text.includes(w));
    if (byAmount || byText) results.push(tx);
    if (byAmount) amountMatches.add(tx.id);
  }
  return { results, amountMatches };
}

/**
 * Where the query's words are in `text` (start, end on `text` itself),
 * sorted and merged; folding keeps one position per original character, so
 * _Bœuf_ marks 4 characters for `boeuf`.
 */
export function highlightRanges(
  text: string,
  query: string,
): [number, number][] {
  let at = 0;
  const ranges: [number, number][] = [];
  for (const part of activityHighlights(text, query)) {
    if (part.match) ranges.push([at, at + part.text.length]);
    at += part.text.length;
  }
  return ranges;
}
