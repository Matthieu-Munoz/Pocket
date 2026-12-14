// Activity's data from the local state: what `load-activity.ts` reads, the
// same shapes. The screen's own query helpers (`listQuery`, `addedAfterClose`,
// the summary row) stay in the app and run on these reads. Pure.
import type { AccountWithBalance } from "../api/accounts";
import type { PotWithBalance } from "../api/pots";
import type { TransactionsListQuery } from "../api/transactions";
import type { Group } from "../domain/groups";
import type { Line } from "../domain/lines";
import {
  type Id,
  type IsoDate,
  type MonthKey,
  monthOf,
} from "../domain/primitives";
import type { Tag, Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import {
  addMonths,
  budgetMonthOf,
  type MonthStartRule,
} from "../engine/calendar";
import type { Cents } from "../format/money";
import type { LocalState } from "../local/types";
import { inReadScope } from "./read-scope";
import { MAX_LIST_LIMIT, searchTransactions } from "./search";
import {
  allPendingTransfersOf,
  getTransactionOf,
  listAccountsOf,
  listGroupsOf,
  listLinesOf,
  listMonthsOf,
  listPotsOf,
  listTagsOf,
  monthSummaryOf,
  settingsResponseOf,
  transactionsForMonthsOf,
  transactionsMovedOutOfOf,
} from "./services";
import { isRefusal } from "./support";

export type ActivityBundle = {
  today: IsoDate;
  rules: MonthStartRule[];
  current: MonthKey;
  closedMonths: MonthKey[];
  /** _Modifié après clôture_ of the shown month, null when none. */
  lateChange: Cents | null;
  month: MonthKey;
  min: MonthKey;
  max: MonthKey;
  defaultAccountId: Id | null;
  groups: Group[];
  lines: Line[];
  accounts: AccountWithBalance[];
  pots: PotWithBalance[];
  tags: Tag[];
  /** Every pending transfer: what a pot paid of each expense. */
  pendingTransfers: PendingTransfer[];
  searching: boolean;
  /**
   * The list: the month's live operations; a search's first page
   * (`nextCursor` for the next); or, with `afterClose`, the month's rows and
   * those that left it, for `addedAfterClose`.
   */
  transactions: Transaction[];
  nextCursor: string | null;
  /** Every result of the search, for the summary row; empty otherwise. */
  allResults: Transaction[];
  /** With `afterClose` on a closed month: its live close's date and the rows that left it. */
  afterClose: { closedAt: string; movedOut: Transaction[] } | null;
  selected: Transaction | null;
};

const SEARCH_KEYS = [
  "q",
  "lineId",
  "tagId",
  "accountId",
  "potId",
  "type",
  "min",
  "max",
  "from",
  "to",
] as const;

/** Whether `query` is a search rather than a month's list (`listTransactions`' rule). */
export function isSearchQuery(query: TransactionsListQuery): boolean {
  return (
    SEARCH_KEYS.some((k) => query[k] !== undefined) ||
    (query.unplanned as unknown) === true ||
    query.unplanned === "true"
  );
}

export function activityBundle(
  state: LocalState,
  options: Parameters<typeof activityBundleOnce>[1],
): ActivityBundle {
  return inReadScope(state, () => activityBundleOnce(state, options));
}

// activityBundle, outside its read scope.
function activityBundleOnce(
  state: LocalState,
  {
    today,
    query,
    month: asked,
    afterClose = false,
    tx,
  }: {
    today: IsoDate;
    /** The list request (`listQuery` on the web). */
    query: TransactionsListQuery;
    month?: MonthKey;
    afterClose?: boolean;
    tx?: Id;
  },
): ActivityBundle {
  const { settings, rules: stored } = settingsResponseOf(state);
  const rules: MonthStartRule[] =
    stored.length > 0 ? stored : [{ fromMonth: monthOf(today), startDay: 1 }];
  const current = budgetMonthOf(today, rules);
  const infos =
    stored.length > 0 ? (listMonthsOf(state, today)?.months ?? []) : [];
  const closedMonths = infos
    .filter((m) => m.status === "closed")
    .map((m) => m.month);
  const month = asked ?? current;
  const first = stored[0]?.fromMonth;
  const searching = isSearchQuery(query);
  const pendingTransfers = allPendingTransfersOf(state);

  const results = (): Transaction[] => {
    const out: Transaction[] = [];
    let cursor: string | undefined;
    do {
      const page = searchTransactions(state, {
        ...query,
        limit: MAX_LIST_LIMIT,
        cursor,
      });
      if (isRefusal(page)) return out;
      out.push(...page.transactions);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    return out;
  };

  let transactions: Transaction[] = [];
  let nextCursor: string | null = null;
  let allResults: Transaction[] = [];
  let after: ActivityBundle["afterClose"] = null;
  if (afterClose) {
    const close = closedMonths.includes(month)
      ? (monthSummaryOf(state, month, today)?.close ?? null)
      : null;
    if (close) {
      transactions = transactionsForMonthsOf(state, [month], rules);
      after = {
        closedAt: close.closedAt,
        movedOut: transactionsMovedOutOfOf(state, month),
      };
    }
    if (searching) allResults = results();
  } else if (searching) {
    const page = searchTransactions(state, query);
    if (!isRefusal(page)) {
      transactions = page.transactions;
      nextCursor = page.nextCursor;
    }
    allResults = results();
  } else {
    transactions = transactionsForMonthsOf(state, [month], rules).filter(
      (t) => t.deletedAt === null,
    );
  }
  const selected = tx ? getTransactionOf(state, tx) : null;
  return {
    today,
    rules,
    current,
    closedMonths,
    lateChange:
      infos.find((m) => m.month === month && m.status === "closed")
        ?.lateChange ?? null,
    month,
    min: first && first < current ? first : current,
    max: addMonths(current, 12),
    defaultAccountId: settings.defaultAccountId,
    groups: [
      ...listGroupsOf(state),
      ...listGroupsOf(state, { archived: true }),
    ],
    lines: [
      ...listLinesOf(state).lines,
      ...listLinesOf(state, { archived: true }).lines,
    ],
    accounts: [
      ...listAccountsOf(state),
      ...listAccountsOf(state, { archived: true }),
    ],
    pots: [...listPotsOf(state), ...listPotsOf(state, { archived: true })],
    tags: listTagsOf(state),
    pendingTransfers,
    searching,
    transactions,
    nextCursor,
    allResults,
    afterClose: after,
    selected: selected && selected.deletedAt === null ? selected : null,
  };
}
