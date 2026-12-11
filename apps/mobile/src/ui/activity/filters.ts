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
  addMonths,
  amountQuery,
  budgetMonthOf,
  type Id,
  type MonthClose,
  type MonthKey,
  searchKey,
  type Tag,
  type Transaction,
} from "@pocket/shared";
import { ACTIVITY_COPY as C, chipValue } from "./copy";
import { countedMonth, type RowContext, rowContext } from "./days";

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

/** The chip's label (09-content § Operation details and meta). */
export const AFTER_CLOSE_CHIP = C.addedAfterClose;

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

export const PERIODS: readonly Period[] = [
  "thisMonth",
  "lastMonth",
  "thisYear",
  "all",
];
export const TYPE_FILTERS: readonly TypeFilter[] = [
  "expense",
  "income",
  "refund",
  "transfer",
  "adjustment",
  "beforePocket",
];

export const PERIOD_LABELS: Record<Period, string> = {
  thisMonth: C.thisMonth,
  lastMonth: C.lastMonth,
  thisYear: C.thisYear,
  all: C.allTime,
};

/** How many chips are set (_Effacer les filtres_ shows from two). */
export function setFilterCount(f: ActivityFilters): number {
  return [
    f.period !== null,
    f.lines.length > 0,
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
  const month = countedMonth(tx, ctx.rules);
  if (period === "thisMonth") return month === current;
  if (period === "lastMonth") return month === addMonths(current, -1);
  return month.slice(0, 4) === current.slice(0, 4);
}

function matchesChips(
  tx: Transaction,
  f: ActivityFilters,
  ctx: SearchContext,
): boolean {
  if (f.lines.length > 0) {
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
    if (countedMonth(tx, ctx.rules) !== month && !moved) return false;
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
  const terms = words(query);
  if (terms.length === 0) return [];
  // The folded text and, for each folded unit, where its original character
  // starts and ends: by code point, so an emoji (two units) is never cut.
  let folded = "";
  const starts: number[] = [];
  const ends: number[] = [];
  let i = 0;
  for (const char of text) {
    const f = searchKey(char);
    folded += f;
    for (let k = 0; k < f.length; k++) {
      starts.push(i);
      ends.push(i + char.length);
    }
    i += char.length;
  }
  const ranges: [number, number][] = [];
  for (const term of terms) {
    let from = 0;
    for (;;) {
      const at = folded.indexOf(term, from);
      if (at < 0) break;
      const start = starts[at] ?? 0;
      const end = ends[at + term.length - 1] ?? start + 1;
      ranges.push([start, end]);
      from = at + term.length;
    }
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([r[0], r[1]]);
  }
  return merged;
}

export type ChipLabels = Record<
  "period" | "lines" | "tags" | "accounts" | "types",
  string
>;

/** Each chip's label: its name, or _Ligne : Courses_ once set. */
export function chipLabels(f: ActivityFilters, ctx: SearchContext): ChipLabels {
  const label = (name: string, values: string[]) =>
    values.length === 0 ? name : chipValue(name, values.join(", "));
  return {
    period: label(C.periodChip, f.period ? [PERIOD_LABELS[f.period]] : []),
    lines: label(
      C.lineChip,
      f.lines.map((id) =>
        id === UNPLANNED ? C.unplanned : (ctx.lines.get(id)?.name ?? ""),
      ),
    ),
    tags: label(
      C.tagChip,
      f.tags.map((id) => ctx.tags.get(id)?.name ?? ""),
    ),
    accounts: label(C.accountChip, [
      ...f.accounts.map((id) => ctx.accounts.get(id)?.name ?? ""),
      ...f.pots.map((id) => ctx.pots.get(id)?.name ?? ""),
    ]),
    types: label(
      C.typeChip,
      f.types.map((t) => C.types[t]),
    ),
  };
}

/**
 * Whether a search reaches months older than the phone's cache (offline, a
 * line says _Pas de connexion : recherche sur les 13 derniers mois._).
 * `first` is the first budget month (nothing exists before it).
 */
export function reachesBeyondCache(
  f: ActivityFilters,
  months: MonthKey[],
  first: MonthKey,
  ctx: SearchContext,
): boolean {
  const [oldest] = [...months].sort();
  if (!oldest) return false;
  const current = budgetMonthOf(ctx.today, ctx.rules);
  const start =
    f.period === "thisMonth"
      ? current
      : f.period === "lastMonth"
        ? addMonths(current, -1)
        : f.period === "thisYear"
          ? (`${current.slice(0, 4)}-01` as MonthKey)
          : first;
  return (start > first ? start : first) < oldest;
}
