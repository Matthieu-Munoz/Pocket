// Everything Activity reads, through the services (the only database code).
// Server only.
import "server-only";
import {
  type ActivitySummary,
  activitySummary,
  addMonths,
  budgetMonthOf,
  type Id,
  type IsoDate,
  type MonthKey,
  type MonthStartRule,
  monthOf,
  type Transaction,
  type TransactionsListQuery,
} from "@pocket/shared";
import { io } from "next/cache";
import { getDb } from "@/server/db";
import { listAccounts } from "@/server/services/accounts";
import { listGroups } from "@/server/services/groups";
import { listLines } from "@/server/services/lines";
import { listMonths } from "@/server/services/months";
import { listPots } from "@/server/services/pots";
import { getSettingsResponse } from "@/server/services/settings";
import { listTags } from "@/server/services/tags";
import {
  getTransaction,
  listTransactions,
  MAX_LIST_LIMIT,
  transactionsForMonths,
} from "@/server/services/transactions";
import { allPendingTransfers } from "@/server/services/transfers";
import { serverToday } from "@/server/today";
import {
  type ActivityQuery,
  isSearching,
  listQuery,
} from "@/ui/activity/query";
import { countedRows } from "@/ui/activity/spent";

export type ActivityData = Awaited<ReturnType<typeof loadActivity>>;

/**
 * The names rows read (lines, groups, accounts and pots, archived ones too:
 * old operations still name them), tags, today, the rules and the month the
 * switcher shows; then the list: the month's live operations, or the first
 * page of the search with the summary over every result.
 */
export async function loadActivity(query: ActivityQuery) {
  // Request-time only: today and the stored rows, never the build's.
  await io();
  const db = getDb();
  const today: IsoDate = serverToday();
  const [
    { settings, rules: storedRules },
    groups,
    archivedGroups,
    active,
    archived,
    accounts,
    archivedAccounts,
    pots,
    archivedPots,
    tags,
    pendingTransfers,
  ] = await Promise.all([
    getSettingsResponse(db),
    listGroups(db, {}),
    listGroups(db, { archived: true }),
    listLines(db, {}),
    listLines(db, { archived: true }),
    listAccounts(db, {}),
    listAccounts(db, { archived: true }),
    listPots(db, {}),
    listPots(db, { archived: true }),
    listTags(db),
    allPendingTransfers(db),
  ]);
  // Before setup step 1 there is no rule yet: calendar months.
  const rules: MonthStartRule[] =
    storedRules.length > 0
      ? storedRules
      : [{ fromMonth: monthOf(today), startDay: 1 }];
  const current: MonthKey = budgetMonthOf(today, rules);
  // Closed months, for the month heading's `task_alt` and the month list's
  // _Clôturé_ (bars spec § Month states). None before setup's first rule.
  const closedMonths: MonthKey[] =
    storedRules.length > 0
      ? (await listMonths(db, today)).months
          .filter((m) => m.status === "closed")
          .map((m) => m.month)
      : [];
  const month = query.month ?? current;
  const first = storedRules[0]?.fromMonth;
  const ctx = { today, rules, current };
  const searching = isSearching(query);
  const request: TransactionsListQuery = listQuery(query, ctx);

  let transactions: Transaction[];
  let nextCursor: string | null = null;
  let summary: ActivitySummary | null = null;
  if (searching) {
    const [page, everything] = await Promise.all([
      listTransactions(db, request, rules),
      allResults(request, rules),
    ]);
    transactions = page.transactions;
    nextCursor = page.nextCursor;
    // What a pot paid doesn't count (Phase 4 Decisions).
    summary = activitySummary(countedRows(everything, pendingTransfers));
  } else {
    transactions = (await transactionsForMonths(db, [month], rules)).filter(
      (tx) => tx.deletedAt === null,
    );
  }

  const selected = query.tx ? await getTransaction(db, query.tx) : null;

  return {
    today,
    rules,
    current,
    closedMonths,
    month,
    /** Month switcher range: the first budget month to 12 months ahead. */
    min: first && first < current ? first : current,
    max: addMonths(current, 12),
    defaultAccountId: (settings.defaultAccountId ?? null) as Id | null,
    groups: [...groups, ...archivedGroups],
    lines: [...active.lines, ...archived.lines],
    accounts: [...accounts, ...archivedAccounts],
    pots: [...pots, ...archivedPots],
    tags,
    /** Every pending transfer: what a pot paid of each expense. */
    pendingTransfers,
    searching,
    request,
    transactions,
    nextCursor,
    summary,
    selected: selected && selected.deletedAt === null ? selected : null,
  };
}

/** Every result of a search, for the summary row (a total needs them all). */
async function allResults(
  request: TransactionsListQuery,
  rules: MonthStartRule[],
): Promise<Transaction[]> {
  const db = getDb();
  const out: Transaction[] = [];
  let cursor: string | undefined;
  do {
    const page = await listTransactions(
      db,
      { ...request, limit: MAX_LIST_LIMIT, cursor },
      rules,
    );
    out.push(...page.transactions);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return out;
}
