// The engine's input for a month, from the local state (the server's
// `loadMonthInput` and the phone's `data/month-input.ts`, moved). The whole
// plan (archived rows included), every transaction (soft-deleted ones
// included: a deleted automatic entry is never logged again; the engine
// decides each row's month; those the first month's opening holds left to
// `history`), the pots with their balances over the whole
// history, and the carries: the stored rollovers and leftovers plus the
// late changes, which are derived (design §5.3), not stored: what each close
// froze, into its month, and what is still moving, into the first open one.
import {
  frozenLateChanges,
  lateChangeCarries,
  ledgerCarries,
} from "../commands/late-changes";
import type { CarriedEntry as Carried, CarriedEntry } from "../domain/months";
import type { MonthKey } from "../domain/primitives";
import {
  addMonths,
  budgetMonthRange,
  type MonthStartRule,
} from "../engine/calendar";
import { countedInput } from "../engine/first-month";
import type { MonthInput } from "../engine/types";
import type { LocalState } from "../local/types";
import { scoped } from "./read-scope";
import {
  activeClose,
  balanceInputs,
  closesOf,
  firstBudgetMonth,
  pendingTransfersOf,
  storedCarries,
  transactionsOf,
  withPotBalances,
} from "./rows";
import { inListOrder, rulesOf } from "./support";

/** The first month from the first budget month on that has no live close. */
export function firstOpenMonth(
  state: LocalState,
  rules: MonthStartRule[],
): MonthKey {
  const closes = closesOf(state);
  let m = firstBudgetMonth(rules);
  while (activeClose(closes, m)) m = addMonths(m, 1);
  return m;
}

/** `lateChangeCarries`, derived once per read scope (`inReadScope`). */
export function derivedLateChanges(
  state: LocalState,
  firstOpen: MonthKey,
): Carried[] {
  return scoped(state, `lateChanges:${firstOpen}`, () =>
    lateChangeCarries(state, firstOpen),
  );
}

/**
 * Every carried entry the engine reads: the stored rollovers and leftovers
 * (a legacy `lateChange` row stays a record, for the export, but no longer
 * counts), the late changes each live close froze in `lateChangesIn` (carries
 * into that closed month, so recomputing it gives its snapshot back), and
 * the late changes derived for the first open month (design §5.3).
 */
export function carriedOf(
  state: LocalState,
  rules: MonthStartRule[],
): CarriedEntry[] {
  if (rules.length === 0) return storedCarries(state);
  const firstOpen = firstOpenMonth(state, rules);
  return [
    ...ledgerCarries(state).filter((c) => c.reason !== "lateChange"),
    ...frozenLateChanges(state),
    ...derivedLateChanges(state, firstOpen),
  ].sort((a, b) =>
    a.intoMonth !== b.intoMonth
      ? a.intoMonth < b.intoMonth
        ? -1
        : 1
      : a.createdAt < b.createdAt
        ? -1
        : a.createdAt > b.createdAt
          ? 1
          : 0,
  );
}

/** The engine's input for `month` from the local state; null before setup's start day (no budget month yet). */
export function monthInputFor(state: LocalState, month: MonthKey): MonthInput {
  const rules = rulesOf(state);
  if (rules.length === 0) {
    throw new Error("No month start rule: setup hasn't chosen a start day");
  }
  return monthInputWithRules(state, rules, month);
}

/** `monthInputFor` with the rules already read. */
export function monthInputWithRules(
  state: LocalState,
  rules: MonthStartRule[],
  month: MonthKey,
): MonthInput {
  const transactions = transactionsOf(state);
  const pots = inListOrder(state.all("pot"));
  const lines = inListOrder(state.all("line"));
  const accounts = inListOrder(state.all("account"));
  return {
    month,
    range: budgetMonthRange(month, rules),
    rules,
    groups: inListOrder(state.all("group")),
    lines,
    overrides: [...state.all("lineOverride")].sort((a, b) =>
      a.lineId !== b.lineId
        ? a.lineId < b.lineId
          ? -1
          : 1
        : a.month < b.month
          ? -1
          : a.month > b.month
            ? 1
            : 0,
    ),
    ...countedInput(transactions, { rules, lines, accounts }),
    carried: carriedOf(state, rules),
    pendingTransfers: pendingTransfersOf(state),
    pots: withPotBalances(pots, balanceInputs(state, transactions)),
    accounts,
    closes: closesOf(state),
    closedMonthEdits: state.all("closedMonthEdit"),
  };
}
