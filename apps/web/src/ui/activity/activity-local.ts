// Activity's data from the browser's store (local-first plan, Task WT1): the
// shared `activityBundle` and `lineHeaderBundle` in the shapes the screen
// reads (what load-activity.ts and load-line-header.ts built from the
// services): the list request, the summary row, _Ajoutée après clôture_'s
// rows, the line header's schedule and lines. Pure.
import {
  type ActivitySummary,
  ApiError,
  activityBundle,
  activityMonthTotals,
  activityPocket,
  activitySummary,
  budgetMonthOf,
  ERROR_STATUS,
  type Id,
  type IsoDate,
  isCounted,
  type LocalState,
  ledgerCalendar,
  lineHeaderBundle,
  lineMonthOf,
  listLinesOf,
  type MonthKey,
  type MonthStartRule,
  monthOf,
  plannedIn,
  searchTransactions,
  settingsResponseOf,
  type Transaction,
  type TransactionsListQuery,
} from "@pocket/shared";
import type { LineHeaderData } from "./line-header";
import { lineHeaderSchedule } from "./line-header-view";
import {
  type ActivityQuery,
  addedAfterClose,
  countedIn,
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
  const searching = isSearching(query);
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

  return {
    // A single traversal of history when the chooser opens.
    spending: () => activityMonthTotals(state),
    pocket: activityPocket(state, {
      today,
      month: bundle.month,
      rows:
        searching && !query.afterClose
          ? bundle.allResults.filter(isListed)
          : transactions,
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

/**
 * Activity filtered by one line (activity.md § Filtered by a line): that
 * line's progress for the month asked for (the current one otherwise), its
 * schedule in the Plan editor's words, and the sources of _Prendre sur une
 * autre ligne_ when it is over its plan. Null when not a spending line.
 */
export function lineHeaderOnStore(
  state: LocalState,
  lineId: Id,
  month: MonthKey | null,
  today: IsoDate,
): LineHeaderData | null {
  const bundle = lineHeaderBundle(state, { today, lineId, month });
  if (!bundle) return null;
  const { line, rules } = bundle;
  const calendar = ledgerCalendar(state, rules);
  const provisions = new Set(bundle.provisions);
  // The month the line is in today: its account's, not always the budget's.
  const own = lineMonthOf(line, today, calendar);
  const lines = [
    ...listLinesOf(state).lines,
    ...listLinesOf(state, { archived: true }).lines,
  ];
  return {
    month: bundle.month,
    // In its account's own month, which isn't the budget's: the header says it.
    shown: bundle.month === own ? bundle.current : bundle.month,
    current: bundle.current,
    kind: bundle.kind,
    progress: bundle.progress,
    line,
    schedule: lineHeaderSchedule(line, {
      month: bundle.month,
      current: own,
      rules,
      accounts: calendar.accounts,
    }),
    planned: plannedIn(line, bundle.month, calendar),
    group: bundle.group,
    move: bundle.kind === "closed" ? null : bundle.move,
    lines: lines.map((l) => ({
      id: l.id as Id,
      name: l.name,
      provision: provisions.has(l.id as Id),
    })),
  };
}
