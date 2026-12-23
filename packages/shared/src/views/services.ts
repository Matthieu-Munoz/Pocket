// The services' reads, moved onto the local state (lane commands-plan, Task
// P3): each function answers what the web service of the same name answers
// on the database, in the same order, so the bundles are the loaders' reads
// without a server. Pure.
import type { AccountWithBalance } from "../api/accounts";
import type { LinesListResponse } from "../api/lines";
import type {
  LineProgress,
  MonthSummary,
  MonthsListResponse,
  SubscriptionsResponse,
  UnplannedSummary,
} from "../api/months";
import type { PotWithBalance } from "../api/pots";
import type { SettingsResponse } from "../api/settings";
import { ledgerCalendar } from "../commands/late-changes";
import type { Group } from "../domain/groups";
import type { CarriedEntry, MonthClose } from "../domain/months";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Tag, Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import { countedMonthOf, ownMonthAccounts } from "../engine/account-months";
import {
  addMonths,
  budgetMonthOf,
  budgetMonthRange,
  type MonthStartRule,
} from "../engine/calendar";
import { closePreview } from "../engine/close";
import { openingOf } from "../engine/first-month";
import {
  dueItems,
  dueToday,
  inputOfMonth,
  leftToSpend,
  lineProgress,
  progressToday,
  subscriptionRuns,
  subscriptionTotals,
} from "../engine/month";
import { potCovered } from "../engine/pots";
import { planFor, planSummary } from "../engine/schedule";
import type { MonthInput } from "../engine/types";
import type { Cents } from "../format/money";
import type { LocalState } from "../local/types";
import {
  derivedLateChanges,
  firstOpenMonth,
  monthInputWithRules,
} from "./month-input";
import {
  activeClose,
  balanceInputs,
  closesOf,
  firstBudgetMonth,
  pendingTransfersOf,
  storedTransactionsOf,
  transactionsOf,
  withAccountBalances,
  withPotBalances,
} from "./rows";
import {
  archivedFilter,
  inListOrder,
  rulesOf,
  settingsOrDefault,
} from "./support";

// ---- settings, groups, lines, accounts, pots, tags ----

/** `getSettingsResponse`: the settings (the default row before any write) and every rule. */
export function settingsResponseOf(state: LocalState): SettingsResponse {
  return { settings: settingsOrDefault(state), rules: rulesOf(state) };
}

/** `listGroups`: active ones, or with `archived` only archived ones, in list order. */
export function listGroupsOf(
  state: LocalState,
  { archived }: { archived?: boolean } = {},
): Group[] {
  return inListOrder(state.all("group").filter(archivedFilter(archived)));
}

/** `listLines`: the lines (active, or archived only) in list order, and those lines' overrides. */
export function listLinesOf(
  state: LocalState,
  { archived }: { archived?: boolean } = {},
): LinesListResponse {
  const lines = inListOrder(state.all("line").filter(archivedFilter(archived)));
  const ids = new Set<string>(lines.map((l) => l.id));
  const overrides = state
    .all("lineOverride")
    .filter((o) => ids.has(o.lineId))
    .sort((a, b) =>
      a.lineId !== b.lineId
        ? a.lineId < b.lineId
          ? -1
          : 1
        : a.month < b.month
          ? -1
          : a.month > b.month
            ? 1
            : 0,
    );
  return { lines, overrides };
}

/** `listAccounts`, with each balance. */
export function listAccountsOf(
  state: LocalState,
  { archived }: { archived?: boolean } = {},
): AccountWithBalance[] {
  const rows = inListOrder(
    state.all("account").filter(archivedFilter(archived)),
  );
  return withAccountBalances(rows, balanceInputs(state));
}

/** `listPots`, with each balance and what it owes back. */
export function listPotsOf(
  state: LocalState,
  { archived }: { archived?: boolean } = {},
): PotWithBalance[] {
  const rows = inListOrder(state.all("pot").filter(archivedFilter(archived)));
  return withPotBalances(rows, balanceInputs(state));
}

/** `listTags`: the most recently used first (never used last), then by name. */
export function listTagsOf(state: LocalState): Tag[] {
  const lastUse = new Map<string, string>();
  for (const r of state.records("transaction")) {
    if (!r.data) continue;
    for (const id of r.data.tags) {
      const seen = lastUse.get(id);
      if (seen === undefined || r.data.createdAt > seen) {
        lastUse.set(id, r.data.createdAt);
      }
    }
  }
  return [...state.all("tag")].sort((a, b) => {
    const la = lastUse.get(a.id);
    const lb = lastUse.get(b.id);
    if (la !== lb) {
      if (la === undefined) return 1;
      if (lb === undefined) return -1;
      return la < lb ? 1 : -1;
    }
    const na = a.name.toLowerCase();
    const nb = b.name.toLowerCase();
    if (na !== nb) return na < nb ? -1 : 1;
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });
}

// ---- transactions ----

/** `getTransaction`: soft-deleted or not; null when unknown (or purged). */
export function getTransactionOf(
  state: LocalState,
  id: Id,
): Transaction | null {
  return storedTransactionsOf(state).find((t) => t.id === id) ?? null;
}

/** `transactionsForMonths`: every transaction counting for one of `months`, soft-deleted ones included, newest first. */
export function transactionsForMonthsOf(
  state: LocalState,
  months: readonly MonthKey[],
  rules: MonthStartRule[],
): Transaction[] {
  const wanted = new Set<string>(months);
  const calendar = ledgerCalendar(state, rules);
  return transactionsOf(state).filter((t) =>
    wanted.has(countedMonthOf(t, calendar)),
  );
}

/** `transactionsDatedBetween`: dated from `from` to `to`, soft-deleted ones included, newest first. */
export function transactionsDatedBetweenOf(
  state: LocalState,
  from: IsoDate,
  to: IsoDate,
): Transaction[] {
  return transactionsOf(state).filter((t) => t.date >= from && t.date <= to);
}

/** `transactionsDatedSince`: dated `from` or later, soft-deleted ones included, newest first. */
export function transactionsDatedSinceOf(
  state: LocalState,
  from: IsoDate,
): Transaction[] {
  return transactionsOf(state).filter((t) => t.date >= from);
}

/** `transactionsOnInstalmentLines`: every live row on an instalment line, newest first. */
export function transactionsOnInstalmentLinesOf(
  state: LocalState,
): Transaction[] {
  const instalment = new Set<string>(
    state
      .all("line")
      .filter((l) => l.instalmentCount !== null)
      .map((l) => l.id),
  );
  return transactionsOf(state).filter(
    (t) =>
      t.deletedAt === null && t.lineId !== null && instalment.has(t.lineId),
  );
}

/** `transactionsCountingAfter`: every transaction counting for a month after `month`, newest first. */
export function transactionsCountingAfterOf(
  state: LocalState,
  month: MonthKey,
  rules: MonthStartRule[],
): Transaction[] {
  const calendar = ledgerCalendar(state, rules);
  return transactionsOf(state).filter(
    (t) => countedMonthOf(t, calendar) > month,
  );
}

/**
 * `transactionsMovedOutOf` (_Ajoutée après clôture_'s other half): the live
 * transactions the closed-month log says left `month`, newest first. A log
 * record made before the month's live close (an offline device's, for a
 * month reopened since) doesn't count.
 */
export function transactionsMovedOutOfOf(
  state: LocalState,
  month: MonthKey,
): Transaction[] {
  const close = activeClose(closesOf(state), month);
  const ids = new Set<string>(
    state
      .all("closedMonthEdit")
      .filter(
        (e) =>
          e.month === month &&
          e.kind === "movedOut" &&
          e.transactionId !== null &&
          (!close || e.createdAt >= close.closedAt),
      )
      .map((e) => e.transactionId as string),
  );
  return transactionsOf(state).filter(
    (t) => t.deletedAt === null && ids.has(t.id),
  );
}

// ---- pending transfers ----

/** `listPendingTransfers`: the ones still to do (not done, not deleted), oldest first. */
export function listPendingTransfersOf(state: LocalState): {
  transfers: PendingTransfer[];
} {
  return {
    transfers: pendingTransfersOf(state).filter(
      (p) => p.doneAt === null && p.deletedAt === null,
    ),
  };
}

/** `allPendingTransfers`: every pending transfer as stored, done and deleted ones too, oldest first. */
export const allPendingTransfersOf = pendingTransfersOf;

// ---- months ----

/** The owner's overrides for one month (`listMonthOverrides`). */
export function listMonthOverridesOf(
  state: LocalState,
  month: MonthKey,
): { lineId: Id; month: MonthKey; amount: Cents }[] {
  return state
    .all("lineOverride")
    .filter((o) => o.month === month)
    .map((o) => ({ lineId: o.lineId, month: o.month, amount: o.amount }));
}

/** `listCarriedInto`: the entries carried into `month`, open or closed (late changes derived). */
export function listCarriedIntoOf(
  state: LocalState,
  month: MonthKey,
): CarriedEntry[] {
  const rules = rulesOf(state);
  const input = monthInputWithRules(state, rules, month);
  return input.carried.filter((c) => c.intoMonth === month);
}

/**
 * _Modifié après clôture_: the late change a closed month sent on, null when
 * none: what later closes took in from it (`lateChangesIn`) plus its carry
 * into the first open month (design §5.3). The month's own close's legacy
 * baseline is no late change.
 */
export function lateChangeOf(
  state: LocalState,
  rules: MonthStartRule[],
  month: MonthKey,
  /** The carries into the first open month, when the caller has them (one derivation for many months). */
  derived: CarriedEntry[] = derivedLateChanges(
    state,
    firstOpenMonth(state, rules),
  ),
  closes: MonthClose[] = closesOf(state),
): Cents | null {
  const frozen = closes
    .filter((c) => c.reopenedAt === null && c.month !== month)
    .flatMap((c) => {
      const amount = c.lateChangesIn[month];
      return amount === undefined ? [] : [amount];
    });
  const live = derived
    .filter((c) => c.fromMonth === month)
    .map((c) => c.amount);
  const all = [...frozen, ...live];
  return all.length === 0 ? null : all.reduce((s, a) => s + a, 0);
}

/** `listMonths`: the first budget month to 12 after today's, with dates and status (null before setup's start day). */
export function listMonthsOf(
  state: LocalState,
  today: IsoDate,
): MonthsListResponse | null {
  const rules = rulesOf(state);
  if (rules.length === 0) return null;
  const closes = closesOf(state);
  const current = budgetMonthOf(today, rules);
  const last = addMonths(current, 12);
  // Derived once for every month (Phase 7, F1: once per month cost O(months²)).
  const derived = derivedLateChanges(state, firstOpenMonth(state, rules));
  const months: MonthsListResponse["months"] = [];
  for (let m = firstBudgetMonth(rules); m <= last; m = addMonths(m, 1)) {
    months.push({
      month: m,
      range: budgetMonthRange(m, rules),
      status: activeClose(closes, m) ? "closed" : "open",
      current: m === current,
      lateChange: lateChangeOf(state, rules, m, derived, closes),
    });
  }
  return { months };
}

/**
 * _Hors plan_: expenses − refunds with no line this month, and how many
 * expenses; a pot-paid expense counts only what its pot didn't cover.
 */
export function unplannedOf(input: MonthInput): UnplannedSummary {
  const lineIds = new Set<string>(input.lines.map((l) => l.id));
  let amount = 0;
  let count = 0;
  for (const tx of input.transactions) {
    if (tx.deletedAt !== null) continue;
    if (tx.lineId !== null && lineIds.has(tx.lineId)) continue;
    if (countedMonthOf(tx, input) !== input.month) continue;
    if (tx.type === "expense") {
      const uncovered = tx.amount - potCovered(tx, input.pendingTransfers);
      if (uncovered <= 0) continue;
      amount += uncovered;
      count += 1;
    } else if (tx.type === "refund") {
      amount -= tx.amount;
    }
  }
  return { amount, count };
}

/** A month's summary as Home shows it. */
export type ShownMonthSummary = MonthSummary & {
  /**
   * Only when an account has a month of its own, on today's month: every
   * spending line in the budget month itself, when `lines` may show one in
   * its account's. The hero's contributor reads these.
   */
  monthLines?: LineProgress[];
};

/**
 * The lines and due items Home shows for `input`'s month: the month's, and on
 * today's budget month each line in the month its account is in
 * (`progressToday`, `dueToday`).
 */
export function monthRowsOf(
  input: MonthInput,
  today: IsoDate,
): Pick<ShownMonthSummary, "lines" | "due" | "monthLines"> {
  const lines = lineProgress(input, today);
  if (input.month !== budgetMonthOf(today, input.rules)) {
    return { lines, due: dueItems(input, today) };
  }
  const due = dueToday(input, today);
  // A calendar rollover cannot settle a bill or cancel a transfer. Retain
  // open overdue occurrences for both the validation slips and the account
  // paths, including when a receiving account has a later month boundary.
  // The hero and a month's close still use that month's own figures.
  const seen = new Set(due.map((d) => d.lineId + d.month));
  const closed = new Set(
    input.closes.filter((c) => c.reopenedAt === null).map((c) => c.month),
  );
  for (
    let month = firstBudgetMonth(input.rules);
    month < input.month;
    month = addMonths(month, 1)
  ) {
    if (closed.has(month)) continue;
    for (const d of dueItems(inputOfMonth(input, month), today)) {
      if (d.status === "due" && !seen.has(d.lineId + d.month)) due.push(d);
    }
  }
  due.sort((a, b) =>
    a.dueDate === b.dueDate ? 0 : a.dueDate < b.dueDate ? -1 : 1,
  );
  if (!ownMonthAccounts(input.accounts)) return { lines, due };
  return { lines: progressToday(input, today), due, monthLines: lines };
}

/**
 * `getMonthSummary` without the check-in banner (`checkIn: null`; the
 * check-in's bundle adds it): null for a month before the first budget
 * month or before setup's start day.
 */
export function monthSummaryOf(
  state: LocalState,
  month: MonthKey,
  today: IsoDate,
): ShownMonthSummary | null {
  const rules = rulesOf(state);
  if (rules.length === 0 || month < firstBudgetMonth(rules)) return null;
  const input = monthInputWithRules(state, rules, month);
  const close: MonthClose | null = activeClose(input.closes, month) ?? null;
  return {
    month,
    range: input.range,
    status: close ? "closed" : "open",
    current: month === budgetMonthOf(today, rules),
    today,
    figures: leftToSpend(input, today),
    plannedMargin: planSummary(planFor(month, input), openingOf(month, rules))
      .margin,
    ...monthRowsOf(input, today),
    unplanned: unplannedOf(input),
    close,
    lateChange: lateChangeOf(state, rules, month),
    checkIn: null,
  };
}

/** A closed month's late change as the engine sees it now (`closePreview(…).lateChange`). */
export function recomputedLateChange(
  state: LocalState,
  month: MonthKey,
): Cents {
  return closePreview(monthInputWithRules(state, rulesOf(state), month), [])
    .lateChange;
}

// ---- subscriptions ----

/**
 * `listSubscriptions`: the bill lines with _Abonnement_ on that are still
 * running, in plan order, and the engine's totals over the 12 months from
 * today's; null before setup's start day.
 */
export function subscriptionsOf(
  state: LocalState,
  today: IsoDate,
): SubscriptionsResponse | null {
  const rules = rulesOf(state);
  if (rules.length === 0) return null;
  const month = budgetMonthOf(today, rules);
  const ctx = monthInputWithRules(state, rules, month);
  const groupOrder = new Map(
    state.all("group").map((g) => [g.id, g.sortOrder]),
  );
  const lines = state
    .all("line")
    .filter((l) => subscriptionRuns(l, month, ctx) && groupOrder.has(l.groupId))
    .sort(
      (a, b) =>
        (groupOrder.get(a.groupId) ?? 0) - (groupOrder.get(b.groupId) ?? 0) ||
        a.sortOrder - b.sortOrder ||
        (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  return { lines, ...subscriptionTotals(lines, month, ctx) };
}
