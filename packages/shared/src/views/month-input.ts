// The engine's input for a month, from the local state (the server's
// `loadMonthInput` and the phone's `data/month-input.ts`, moved). The whole
// plan (archived rows included), every transaction (soft-deleted ones
// included: a deleted automatic entry is never logged again; the engine
// decides each row's month), the pots with their balances over the whole
// history, and the carries: the stored rollovers and leftovers plus the
// late changes, which are derived (design §5.3), not stored: what each close
// froze, into its month, and what is still moving, into the first open one.
import * as lateChanges from "../commands/late-changes";
import type { CarriedEntry } from "../domain/months";
import type { MonthKey } from "../domain/primitives";
import {
  addMonths,
  budgetMonthRange,
  type MonthStartRule,
} from "../engine/calendar";
import type { MonthInput } from "../engine/types";
import { idFor } from "../local/ids";
import type { LocalState } from "../local/types";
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
    ...storedCarries(state).filter((c) => c.reason !== "lateChange"),
    ...frozenCarries(state),
    ...derivedCarries(state, firstOpen),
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

// TODO(merge lf/commands-ledger, Task L3): import `frozenLateChanges` and
// `lateChangeCarries` from "../commands/late-changes", call them straight in
// `carriedOf`, and remove `frozenCarries`, `derivedCarries` and the
// namespace import. Until then (and right at the merge, before the clean-up)
// these read L3's functions when they exist, and stand in for them when not.
type FrozenLateChanges = (state: LocalState) => CarriedEntry[];

/** L3's `frozenLateChanges`; before it lands, each live close's `lateChangesIn` stamped at its close. */
function frozenCarries(state: LocalState): CarriedEntry[] {
  const fromLedger = (
    lateChanges as unknown as { frozenLateChanges?: FrozenLateChanges }
  ).frozenLateChanges;
  if (fromLedger) return fromLedger(state);
  return closesOf(state)
    .filter((c) => c.reopenedAt === null)
    .flatMap((close) =>
      Object.entries(close.lateChangesIn)
        .filter(([, amount]) => amount !== 0)
        .map(([from, amount]) => ({
          id: idFor("carriedEntry", [close.month, "lateChange", from]),
          createdAt: close.closedAt,
          updatedAt: close.closedAt,
          intoMonth: close.month,
          amount,
          reason: "lateChange" as const,
          fromMonth: from as MonthKey,
          lineId: null,
        })),
    );
}

/** L3's `lateChangeCarries`; before it lands, the stored late changes into a month no live close took them in. */
function derivedCarries(
  state: LocalState,
  firstOpen: MonthKey,
): CarriedEntry[] {
  try {
    return lateChanges.lateChangeCarries(state, firstOpen);
  } catch (error) {
    if (!(error instanceof Error) || error.message !== "not implemented") {
      throw error;
    }
    const closes = closesOf(state);
    return storedCarries(state).filter(
      (c) => c.reason === "lateChange" && !activeClose(closes, c.intoMonth),
    );
  }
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
  return {
    month,
    range: budgetMonthRange(month, rules),
    rules,
    groups: inListOrder(state.all("group")),
    lines: inListOrder(state.all("line")),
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
    transactions,
    carried: carriedOf(state, rules),
    pendingTransfers: pendingTransfersOf(state),
    pots: withPotBalances(pots, balanceInputs(state, transactions)),
    accounts: inListOrder(state.all("account")),
    closes: closesOf(state),
  };
}
