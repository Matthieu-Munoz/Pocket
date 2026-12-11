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
import { getMonthSummary, listMonths } from "@/server/services/months";
import { listPots } from "@/server/services/pots";
import { getSettingsResponse } from "@/server/services/settings";
import { listTags } from "@/server/services/tags";
import {
  getTransaction,
  listTransactions,
  MAX_LIST_LIMIT,
  transactionsForMonths,
  transactionsMovedOutOf,
} from "@/server/services/transactions";
import { allPendingTransfers } from "@/server/services/transfers";
import { serverToday } from "@/server/today";
import {
  type ActivityQuery,
  addedAfterClose,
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
  const monthInfos =
    storedRules.length > 0 ? (await listMonths(db, today)).months : [];
  const closedMonths: MonthKey[] = monthInfos
    .filter((m) => m.status === "closed")
    .map((m) => m.month);
  const month = query.month ?? current;
  const first = storedRules[0]?.fromMonth;
  const ctx = { today, rules, current };
  const searching = isSearching(query);
  const request: TransactionsListQuery = listQuery(query, ctx);

  let transactions: Transaction[];
  let nextCursor: string | null = null;
  let summary: ActivitySummary | null = null;
  if (query.afterClose) {
    // _Ajoutée après clôture_ (wave 5d, decision 1): the closed month's live
    // operations created or edited after its close, AND the other filters.
    const summaryOf = closedMonths.includes(month)
      ? await getMonthSummary(db, month, today)
      : null;
    const close = summaryOf?.close ?? null;
    // Plus, for good, what left the month after its close (the closed-month
    // log's `movedOut`, Phase 6), shown in the month it counts for now.
    let rows: Transaction[] = [];
    if (close) {
      rows = addedAfterClose(
        await transactionsForMonths(db, [month], rules),
        close.closedAt,
      );
      const listed = new Set(rows.map((tx) => tx.id));
      for (const tx of await transactionsMovedOutOf(db, month)) {
        if (!listed.has(tx.id)) rows.push(tx);
      }
      rows.sort(
        (a, b) =>
          b.date.localeCompare(a.date) ||
          b.createdAt.localeCompare(a.createdAt),
      );
    }
    if (isSearching({ ...query, afterClose: false }) && rows.length > 0) {
      const matching = new Set(
        (await allResults(request, rules)).map((tx) => tx.id),
      );
      rows = rows.filter((tx) => matching.has(tx.id));
    }
    transactions = rows;
    summary = activitySummary(countedRows(rows, pendingTransfers));
  } else if (searching) {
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
    /** _Modifié après clôture_ of the shown month (its note line), null when none. */
    lateChange:
      monthInfos.find((m) => m.month === month && m.status === "closed")
        ?.lateChange ?? null,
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
