// The domain rows as the services read them, from the local state (lane
// commands-plan): transactions with their tag names, the balances, the
// closes and carries, and the tolerant reads of design §7.3 (a reference to
// a deleted or unknown record reads as missing). Pure.
import type { AccountWithBalance } from "../api/accounts";
import { CONFLICT_MESSAGES, monthClosedMessage } from "../api/errors";
import type { PotWithBalance } from "../api/pots";
import { withoutBaseline } from "../commands/late-changes";
import type { Account } from "../domain/accounts";
import type { Line } from "../domain/lines";
import type { CarriedEntry, MonthClose } from "../domain/months";
import type { Pot } from "../domain/pots";
import type { Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import { accountBalance, loanRemaining, potBalance } from "../engine/balances";
import { budgetMonthOf, type MonthStartRule } from "../engine/calendar";
import type { Cents } from "../format/money";
import type { LocalState } from "../local/types";
import { scoped } from "./read-scope";
import { conflict, type Refusal, rulesOf } from "./support";

// ---- transactions ----

const byNameFolded = (a: string, b: string) => {
  const la = a.toLowerCase();
  const lb = b.toLowerCase();
  return la < lb ? -1 : la > lb ? 1 : a < b ? -1 : a > b ? 1 : 0;
};

/** Newest first: date, then createdAt, then id, all descending (the services' order). */
export function newestFirst(
  a: Pick<Transaction, "date" | "createdAt" | "id">,
  b: Pick<Transaction, "date" | "createdAt" | "id">,
): number {
  if (a.date !== b.date) return a.date < b.date ? 1 : -1;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

/**
 * Every transaction as the domain reads it, soft-deleted ones included
 * (purged ones are gone), newest first: tag ids as names (in name order,
 * case folded), and a line that is no longer live read as no line (the
 * foreign key's `set null`, design §7.3).
 */
export function transactionsOf(state: LocalState): Transaction[] {
  // Once per read scope (Phase 7, F1); callers never change the list.
  return scoped(state, "transactions", () => readTransactions(state));
}

function readTransactions(state: LocalState): Transaction[] {
  const tagNames = new Map(state.all("tag").map((t) => [t.id, t.name]));
  const rows: Transaction[] = [];
  for (const r of state.records("transaction")) {
    const t = r.data;
    if (!t) continue;
    const tags = t.tags
      .flatMap((id) => {
        const name = tagNames.get(id);
        return name === undefined ? [] : [name];
      })
      .sort(byNameFolded);
    const lineId = t.lineId && state.get("line", t.lineId) ? t.lineId : null;
    // A tombstone with its data is a soft delete: the row's own deletedAt is the record's.
    rows.push({ ...t, lineId, tags, deletedAt: t.deletedAt ?? r.deletedAt });
  }
  return rows.sort(newestFirst);
}

/** The line's live transactions, for the delete dialog's _Ses 46 opérations…_ (0 once the line is gone). */
export function countLineTransactions(state: LocalState, lineId: Id): number {
  if (!state.get("line", lineId)) return 0;
  return state.all("transaction").filter((t) => t.lineId === lineId).length;
}

/** The month a transaction counts for: `countsFor`, else the budget month of its date. */
export function countedMonth(
  row: Pick<Transaction, "countsFor" | "date">,
  rules: MonthStartRule[],
): MonthKey {
  return row.countsFor ?? budgetMonthOf(row.date, rules);
}

/** Every pending transfer, soft-deleted ones included, oldest first (createdAt, id). */
export function pendingTransfersOf(state: LocalState): PendingTransfer[] {
  return state
    .records("pendingTransfer")
    .flatMap((r) =>
      r.data ? [{ ...r.data, deletedAt: r.data.deletedAt ?? r.deletedAt }] : [],
    )
    .sort((a, b) =>
      a.createdAt !== b.createdAt
        ? a.createdAt < b.createdAt
          ? -1
          : 1
        : a.id < b.id
          ? -1
          : a.id > b.id
            ? 1
            : 0,
    );
}

// ---- balances ----

/** What the balance formulas read: live, non-before-Pocket transactions, undone pending transfers, loan lines. */
export type BalanceInputs = {
  transactions: Transaction[];
  pending: PendingTransfer[];
  loanLines: Line[];
  startingDates: Map<Id, IsoDate>;
};

export function balanceInputs(
  state: LocalState,
  transactions: Transaction[] = transactionsOf(state),
): BalanceInputs {
  return {
    transactions: transactions.filter(
      (t) => t.deletedAt === null && !t.beforePocket,
    ),
    pending: pendingTransfersOf(state).filter(
      (p) => p.deletedAt === null && p.doneAt === null,
    ),
    loanLines: state.all("line").filter((l) => l.loanAccountId !== null),
    startingDates: new Map(
      state.all("account").map((a) => [a.id, a.startingDate]),
    ),
  };
}

/** The account's balance today; a loan's is what is still owed. */
export function balanceOfAccount(
  account: Account,
  inputs: BalanceInputs,
): Cents {
  return account.kind === "loan"
    ? loanRemaining(account, inputs.transactions, inputs.loanLines)
    : accountBalance(account, inputs.transactions);
}

/** The pot's balance and what it owes back. */
export function balanceOfPot(
  pot: Pot,
  inputs: BalanceInputs,
): { balance: Cents; owedBack: Cents } {
  // An unknown account reads as one that starts at the beginning (design §7.3).
  const start =
    inputs.startingDates.get(pot.accountId) ?? ("0000-01-01" as IsoDate);
  return potBalance(pot, inputs.transactions, inputs.pending, start);
}

export function withAccountBalances(
  accounts: Account[],
  inputs: BalanceInputs,
): AccountWithBalance[] {
  return accounts.map((a) => ({ ...a, balance: balanceOfAccount(a, inputs) }));
}

export function withPotBalances(
  pots: Pot[],
  inputs: BalanceInputs,
): PotWithBalance[] {
  return pots.map((p) => ({ ...p, ...balanceOfPot(p, inputs) }));
}

// ---- closes and carries ----

/**
 * Every close, by month (reopened ones included), as the screens show it:
 * a legacy baseline left out (`withoutBaseline`; only the ledger reads it).
 */
export function closesOf(state: LocalState): MonthClose[] {
  return state
    .all("monthClose")
    .map(withoutBaseline)
    .sort((a, b) => (a.month < b.month ? -1 : a.month > b.month ? 1 : 0));
}

/** The month's close that wasn't reopened, if any. */
export function activeClose(
  closes: readonly MonthClose[],
  month: MonthKey,
): MonthClose | undefined {
  return closes.find((c) => c.month === month && c.reopenedAt === null);
}

export function isMonthClosed(state: LocalState, month: MonthKey): boolean {
  return activeClose(closesOf(state), month) !== undefined;
}

/** 409 _Novembre est clôturé…_ when `month` is closed: skip and move money can't change a closed month's plan. */
export function refuseClosedMonth(
  state: LocalState,
  month: MonthKey,
): Refusal | null {
  return isMonthClosed(state, month)
    ? conflict(monthClosedMessage(month))
    : null;
}

/** The rules, or 409 `setupNotStarted` before setup's start day. */
export function requireRules(state: LocalState): MonthStartRule[] | Refusal {
  const rules = rulesOf(state);
  return rules.length === 0
    ? conflict(CONFLICT_MESSAGES.setupNotStarted)
    : rules;
}

/** The first budget month: the earliest rule's. */
export function firstBudgetMonth(rules: MonthStartRule[]): MonthKey {
  const first = rules[0];
  if (!first) throw new Error("No month start rule");
  return first.fromMonth;
}

/** The stored carried entries (rollovers, leftovers, legacy late changes), by month then creation. */
export function storedCarries(state: LocalState): CarriedEntry[] {
  return [...state.all("carriedEntry")].sort((a, b) =>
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
