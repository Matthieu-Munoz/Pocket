// Activity's data from the browser's store (local-first plan, Task WT1): the
// shared `activityBundle` in the shapes the screen reads (what
// load-activity.ts built from the services): the list request, the summary
// row, _Ajoutée après clôture_'s rows. Pure.
import {
  type ActivitySummary,
  ApiError,
  activityBundle,
  activityFilterMonths,
  activityMonthTotals,
  activityPocket,
  activitySummary,
  budgetMonthOf,
  ERROR_STATUS,
  type IsoDate,
  isCounted,
  type LocalState,
  ledgerCalendar,
  type MonthKey,
  type MonthStartRule,
  monthOf,
  searchAllTransactions,
  searchTransactions,
  settingsResponseOf,
  type Transaction,
  type TransactionsListQuery,
} from "@pocket/shared";
import {
  type ActivityQuery,
  addedAfterClose,
  countedIn,
  isLineMonth,
  isSearching,
  listQuery,
} from "./query";
import { countedRows } from "./spent";

export type ActivityData = ReturnType<typeof activityOnStore>;

/**
 * The names rows read (archived ones too), tags, today, the rules and the
 * month the switcher shows; then the list: the month's live operations, or
 * the search's first page with the summary over every result, or the closed
 * month's operations added after its close.
 */
export function activityOnStore(
  state: LocalState,
  query: ActivityQuery,
  today: IsoDate,
) {
  // Before setup step 1 there is no rule yet: calendar months.
  const { rules: stored } = settingsResponseOf(state);
  const rules: MonthStartRule[] =
    stored.length > 0 ? stored : [{ fromMonth: monthOf(today), startDay: 1 }];
  const current = budgetMonthOf(today, rules);
  const request: TransactionsListQuery = listQuery(query, {
    today,
    rules,
    current,
  });
  // A line's month reads as a search on the line and shows as the month.
  const searching = isSearching(query) && !isLineMonth(query);
  const counted = countedIn(query);
  const bundle = activityBundle(state, {
    today,
    query: request,
    counted,
    month: query.month ?? undefined,
    afterClose: query.afterClose,
    tx: query.tx ?? undefined,
  });

  // A line's own list holds the rows its total counts, not one the first
  // month's opening holds already (the shared search keeps it: contract
  // request of owner round 4).
  const isListed = countedOnly(state, rules, counted);
  let transactions = bundle.transactions.filter(isListed);
  let summary: ActivitySummary | null = null;
  if (query.afterClose) {
    // _Ajoutée après clôture_ (wave 5d, decision 1): the closed month's live
    // operations created or edited after its close, plus what left the month
    // after it (the closed-month log's `movedOut`), each once, AND the other
    // filters.
    let rows: Transaction[] = [];
    if (bundle.afterClose) {
      rows = addedAfterClose(bundle.transactions, bundle.afterClose.closedAt);
      const listed = new Set(rows.map((tx) => tx.id));
      for (const tx of bundle.afterClose.movedOut) {
        if (!listed.has(tx.id)) rows.push(tx);
      }
      rows.sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.createdAt.localeCompare(a.createdAt),
      );
    }
    if (isSearching({ ...query, afterClose: false }) && rows.length > 0) {
      const matching = new Set(bundle.allResults.map((tx) => tx.id));
      rows = rows.filter((tx) => matching.has(tx.id));
    }
    transactions = rows;
    summary = activitySummary(countedRows(rows, bundle.pendingTransfers));
  } else if (searching) {
    // What a pot paid doesn't count (Phase 4 Decisions).
    summary = activitySummary(
      countedRows(bundle.allResults.filter(isListed), bundle.pendingTransfers),
    );
  }

  // A line's month draws the pocket a press on its bar part opens: every
  // row the month counts, its bar and breakdown whole, that line in focus;
  // the list below keeps the line's rows (WT2).
  let pocketRows =
    isSearching(query) && !query.afterClose
      ? bundle.allResults.filter(isListed)
      : transactions;
  if (isLineMonth(query)) {
    const { lineId: _line, ...month } = request;
    const all = searchAllTransactions(state, month, counted);
    pocketRows = "error" in all ? [] : all.filter(isListed);
  }

  let held: Set<MonthKey> | undefined;
  return {
    // A single traversal of history when the chooser opens.
    spending: () => activityMonthTotals(state),
    pocket: activityPocket(state, {
      today,
      month: bundle.month,
      rows: pocketRows,
      search: searching,
      filter: query.focus,
    }),
    today: bundle.today,
    rules: bundle.rules,
    current: bundle.current,
    closedMonths: bundle.closedMonths,
    /** _Modifié après clôture_ of the shown month (its note line), null when none. */
    lateChange: bundle.lateChange,
    month: bundle.month,
    /** Month switcher range: the first budget month to 12 months ahead. */
    min: bundle.min,
    max: bundle.max,
    defaultAccountId: bundle.defaultAccountId,
    groups: bundle.groups,
    lines: bundle.lines,
    accounts: bundle.accounts,
    pots: bundle.pots,
    tags: bundle.tags,
    /** Every pending transfer: what a pot paid of each expense. */
    pendingTransfers: bundle.pendingTransfers,
    searching,
    request,
    /** Whether a month has rows for the pocket's filter: another month keeps it there. */
    holds: (month: MonthKey) => {
      if (query.focus === undefined) return false;
      held ??= activityFilterMonths(state, query.focus);
      return held.has(month);
    },
    /** The month the search is kept to, by the month its rows count for. */
    counted,
    transactions,
    nextCursor: query.afterClose ? null : bundle.nextCursor,
    summary,
    selected: bundle.selected,
  };
}

/** Which rows a list kept to a counted month shows: every one otherwise. */
function countedOnly(
  state: LocalState,
  rules: MonthStartRule[],
  counted: MonthKey | null,
): (tx: Transaction) => boolean {
  if (counted === null) return () => true;
  const calendar = ledgerCalendar(state, rules);
  return (tx) => isCounted(tx, calendar);
}

/** The search's next page (`cursor`), from the store; a refused query throws as the API did. */
export function listPage(
  state: LocalState,
  request: TransactionsListQuery,
  counted: MonthKey | null,
): { transactions: Transaction[]; nextCursor: string | null } {
  const page = searchTransactions(state, request, counted);
  if ("error" in page) {
    throw new ApiError(ERROR_STATUS[page.error], page.error, page.message);
  }
  const { rules } = settingsResponseOf(state);
  return {
    transactions: page.transactions.filter(countedOnly(state, rules, counted)),
    nextCursor: page.nextCursor,
  };
}
