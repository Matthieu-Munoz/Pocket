// Today's screens on the local store (local-first plan, Task RMT1). The
// screens and their models read `LocalData`, the shape the old cache gave
// them (`GET bootstrap` with the queue applied); here it is built from the
// store's state with the shared views' reads instead, over the whole
// history: every month from the first budget month is on the phone, so no
// month is "older" (fetched from the server) any more, and search reads
// every transaction. Balances are over the whole history (`withAccountBalances`),
// the carries are the engine's (`carriedOf`: late changes derived, design
// §5.3). Nothing is queued per row: every write is in the store the moment it
// is made, so each row reads as `sent`; what waits for the relay is the
// sync status's outbox count.
//
// The one builder: Plan, setup and Comptes read it too (ui/plan/
// pocket-store.ts), through the same cache (`cachedLocalData`).
import {
  addMonths,
  allPendingTransfersOf,
  budgetMonthOf,
  type ClosedMonthEdit,
  carriedOf,
  type Id,
  type IsoDate,
  type LineOverride,
  type LocalState,
  listAccountsOf,
  listGroupsOf,
  listLinesOf,
  listPotsOf,
  listTagsOf,
  type MonthClose,
  type MonthKey,
  recentCheckIns,
  settingsResponseOf,
  transactionsDatedSinceOf,
  withoutBaseline,
} from "@pocket/shared";
import type { LocalData } from "@/data/view";

/** Every budget month from the first one to today's, oldest first (none before setup's start day). */
function monthsOf(rules: LocalData["rules"], today: IsoDate): MonthKey[] {
  if (rules.length === 0) return [];
  const current = budgetMonthOf(today, rules);
  const months: MonthKey[] = [];
  const first = [...rules].sort((a, b) =>
    a.fromMonth < b.fromMonth ? -1 : 1,
  )[0]?.fromMonth;
  for (let m = first ?? current; m <= current; m = addMonths(m, 1)) {
    months.push(m);
  }
  return months;
}

/**
 * The closed months each row left after their close (_Ajoutée après
 * clôture_), from the closed-month log. A log row made before the month's
 * live close (an offline device's, for a month reopened since) doesn't
 * count, as `transactionsMovedOutOfOf` reads it.
 */
function movedOutOf(
  edits: readonly ClosedMonthEdit[],
  closes: LocalData["closes"],
): Record<Id, MonthKey[]> {
  const out: Record<Id, MonthKey[]> = {};
  for (const edit of edits) {
    if (edit.kind !== "movedOut" || edit.transactionId === null) continue;
    const close = closes.find(
      (c) => c.month === edit.month && c.reopenedAt === null,
    );
    if (close && edit.createdAt < close.closedAt) continue;
    const months = out[edit.transactionId] ?? [];
    if (!months.includes(edit.month)) months.push(edit.month);
    out[edit.transactionId] = months;
  }
  return out;
}

/** The screens' `LocalData` from the store's state. Pure. */
export function localDataOf(
  state: LocalState,
  today: IsoDate,
  now: string,
): LocalData {
  const { settings, rules } = settingsResponseOf(state);
  // Every transaction, soft-deleted ones included, newest first (any date
  // is on or after the empty string).
  const transactions = transactionsDatedSinceOf(state, "" as IsoDate);
  const closes: MonthClose[] = state
    .all("monthClose")
    .map(withoutBaseline)
    .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));
  const active = listLinesOf(state);
  const archived = listLinesOf(state, { archived: true });
  const overrides: LineOverride[] = [
    ...active.overrides,
    ...archived.overrides,
  ];
  const closedMonthEdits = [
    ...state.all("closedMonthEdit"),
  ] as ClosedMonthEdit[];
  const delivery: Record<Id, "sent"> = {};
  for (const t of transactions) delivery[t.id] = "sent";
  return {
    today,
    serverTime: now,
    months: monthsOf(rules, today),
    settings,
    rules,
    accounts: [
      ...listAccountsOf(state),
      ...listAccountsOf(state, { archived: true }),
    ],
    pots: [...listPotsOf(state), ...listPotsOf(state, { archived: true })],
    groups: [
      ...listGroupsOf(state),
      ...listGroupsOf(state, { archived: true }),
    ],
    lines: [...active.lines, ...archived.lines],
    overrides,
    transactions,
    tags: listTagsOf(state),
    pendingTransfers: allPendingTransfersOf(state),
    // Before setup's start day there is no budget month to carry into.
    carried: rules.length > 0 ? carriedOf(state, rules) : [],
    closes,
    checkIns: recentCheckIns(state, today),
    closedMonthEdits,
    delivery,
    failures: {},
    movedOut: movedOutOf(closedMonthEdits, closes),
  };
}
