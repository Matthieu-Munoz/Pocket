// Engine input and result types (roadmap §2.3). Pure types: no runtime code
// except NotImplementedError.
//
// The result shapes that cross the API are zod schemas in `api/` (and
// MonthSnapshot in `domain/`); they are re-exported here, never redeclared, so
// `@pocket/shared` exports one type per name.

import type { PotWithBalance } from "../api/pots";
import type { Account } from "../domain/accounts";
import type { Group } from "../domain/groups";
import type { ClosedMonthEdit } from "../domain/habits";
import type { Line, LineOverride } from "../domain/lines";
import type { CarriedEntry, MonthClose } from "../domain/months";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction, TransactionType } from "../domain/transactions";
import type { PendingTransfer } from "../domain/transfers";
import type { BudgetMonthRange, MonthStartRule } from "./calendar";

export type {
  ComingMonth,
  Milestone,
  YearGridRow,
} from "../api/ahead";
export type { WeekReview } from "../api/checkin";
export type { ClosePreview, DueResolution } from "../api/close";
export type {
  DueItem,
  DueStatus,
  LeftToSpend,
  LineProgress,
} from "../api/months";
export type { PotWithBalance } from "../api/pots";
export type { MonthSnapshot } from "../domain/months";

/** Thrown by an engine function whose phase hasn't implemented it yet. */
export class NotImplementedError extends Error {
  constructor(fn: string) {
    super(`${fn} is not implemented yet`);
    this.name = "NotImplementedError";
  }
}

/**
 * Everything the plan and the projections read: the stored world, without a
 * month. Every `MonthInput` is a `PlanContext`.
 *
 * - `groups`: archived ones included; their `sortOrder` gives the plan order.
 * - `lines`: archived ones included (their history still counts); a line's
 *   schedule decides whether it occurs in a month.
 * - `transactions`: all those the formula reads (a month's input: the
 *   month's and the week's rows; the phone: its 13 cached months and every
 *   instalment line's rows), soft-deleted ones included (`deletedAt` set),
 *   so automatic lines can tell a deleted entry from a missing one. Formulas
 *   skip deleted rows unless they say otherwise.
 */
export type PlanContext = {
  rules: MonthStartRule[];
  groups: Group[];
  lines: Line[];
  overrides: LineOverride[];
  transactions: Transaction[];
  /**
   * Every row, for the balances, set only when the first month has a start:
   * `transactions` then leaves out the rows its opening already holds
   * (`countedRows`).
   */
  history?: Transaction[];
  carried: CarriedEntry[];
  pendingTransfers: PendingTransfer[];
  /**
   * With their balance and owed back over the pot's whole history (the
   * server's `potBalance` over every row; on the phone, the bootstrap's moved
   * by the queue). `transactions` holds only the months a formula reads, so a
   * pot's available amount can't be worked out from it (Outcome of wave 4a).
   */
  pots: PotWithBalance[];
  accounts: Account[];
  closes: MonthClose[];
  /** Local log distinguishes a purged purchase from missing legacy history. */
  closedMonthEdits?: readonly ClosedMonthEdit[];
  /**
   * The purchases left out of the plan on purpose (D14, `unplannedKept`):
   * `weekReview` doesn't list them. Absent: none (the legacy server).
   */
  unplannedKept?: readonly Id[];
};

/**
 * The one bundle every month formula takes (roadmap §2.3). Built by
 * `loadMonthInput(db, month)` on the server, from the SQLite cache plus queued
 * operations on the phone, and by `buildMonthInput(world, month)` in tests.
 */
export type MonthInput = PlanContext & {
  month: MonthKey;
  range: BudgetMonthRange;
};

/** One line's occurrence in a budget month (`planFor`). */
export type PlannedLine = {
  line: Line;
  month: MonthKey;
  /**
   * `plannedAmount()`: the schedule's amount after the month's override.
   * Weekly: the month base (`weeklyBase`: weekly × that day's occurrences,
   * or round(weekly × days ÷ 7) with no day) + the override as an extra.
   * Rollover carry not included.
   */
  planned: Cents;
  /** The month's override amount, if any (a replacement; an extra on a weekly line). */
  override: Cents | null;
  /** Rollover lines: the carried entry into this month for this line (signed), else 0. */
  carried: Cents;
  /** Dated lines: the due date in this budget month; null for spending lines. */
  dueDate: IsoDate | null;
};

/**
 * An automatic line's occurrence that is due (due date ≤ today) and has no
 * entry, live or deleted: what `ensureAutomaticLogged` inserts with
 * `source: "automatic"`. Bills log an expense, income an income, savings a
 * transfer into the line's pot.
 */
export type AutomaticEntry = {
  lineId: Id;
  occurrenceMonth: MonthKey;
  /** The due date. */
  date: IsoDate;
  type: Extract<TransactionType, "expense" | "income" | "transfer">;
  /** The planned amount for the month (overrides included). */
  amount: Cents;
  /**
   * The line's default account. null: the line has none (`defaultAccountId`
   * is optional) and the caller uses `settings.defaultAccountId`, which is
   * not part of `MonthInput`.
   */
  accountId: Id | null;
  /** Savings: the pot's savings account. */
  toAccountId: Id | null;
  /** Savings: the line's pot. */
  toPotId: Id | null;
  /** Set-aside bill: the pot that pays it. */
  paidFromPotId: Id | null;
};

/**
 * A month override to write (`moveMoney`). Ids and timestamps are the
 * caller's: the engine never reads a clock. The route upserts each one as a
 * `LineOverride` row (`POST plan/move` answers `{ overrides: LineOverride[] }`).
 */
export type LineOverrideChange = Pick<
  LineOverride,
  "lineId" | "month" | "amount"
>;

/**
 * `moveSources()`: the Move money sheet's two sections (patterns.md § The
 * move-money flow). `room` is what the line can give this month: planned
 * minus spent for a spending line (weekly: this month's plan, extras
 * included), the planned amount for an unsettled savings line due this month.
 * Spending sorted by room, largest first; `preselected` is the line with the
 * most room (null when there is none).
 */
export type MoveSources = {
  spending: { lineId: Id; room: Cents }[];
  savings: { lineId: Id; room: Cents }[];
  preselected: Id | null;
};

/** `monthlyTotals()`: one month's Entrées, Dépenses, Épargné. */
export type MonthTotals = {
  month: MonthKey;
  income: Cents;
  /** Bills + spending + hors plan (closed months: snapshot + late changes). */
  spending: Cents;
  /** Savings lines + leftovers sent to a pot. */
  saved: Cents;
};

/** `spendingByGroup()`: spending lines of one group this month. */
export type GroupTotal = { groupId: Id; amount: Cents };

/**
 * `planSummary()`: Plan's three figures for a month (docs/design/screens/plan.md#data).
 * Rollover carries count; bills paid from a pot don't.
 */
export type PlanSummary = {
  /** _Revenus prévus_: Σ income lines (planned + carried). */
  income: Cents;
  /** _Dépenses prévues_: Σ bills not paid from a pot + savings + spending (planned + carried). */
  expenses: Cents;
  /** _Marge prévue_: income − expenses (may be negative), the opening added. */
  margin: Cents;
  /** The first month only: the balances it starts from. */
  opening?: Cents;
};

/**
 * `potTargetPace()`: what the pot's savings lines put in, month by month to
 * its target (Phase 4 plan, Decisions, Pace). A set-aside pot (a bill line
 * pays from it) takes its target from that bill's next occurrence.
 */
export type PotPace = {
  /** Σ the pot's savings lines planned for a month (0 when none feeds it). */
  monthly: Cents;
  /** Occurrences counted from the current month (unsettled only) to the target month. */
  months: number;
  targetAmount: Cents | null;
  targetMonth: MonthKey | null;
  /**
   * balance − owed back + the counted occurrences (and an earlier month's still
   * to come, on an account later than the budget); null with no target month or
   * one passed.
   */
  projectedAtTarget: Cents | null;
  /**
   * _Pour juin, il faudrait 230 € par mois_: rounded up to the euro; null when
   * on pace, and with no month left to save in (`months` 0).
   */
  neededMonthly: Cents | null;
  /** The first month the running projection reaches the target (_… objectif atteint en avril_). */
  reachedIn: MonthKey | null;
  /** The bill line the target comes from (set-aside), else null. */
  fromBill: Id | null;
};

/** `setAsideProposal()`: the cycle amount, and the catch-up when fewer payments fit. */
export type SetAsideProposal = {
  /** Months between two bills: 12, 6, 3 or 2. */
  cycleMonths: number;
  /** `setAsideMonthly(bill, cycleMonths)`. */
  cycle: Cents;
  /** _Pour être prêt en juillet : 50 € par mois pendant 7 mois_; null when a full cycle fits. */
  catchUp: { months: number; monthly: Cents } | null;
};

/** `loanProgress()`: a loan read through its bill line (`loanAccountId`). */
export type LoanProgress = {
  lineId: Id | null;
  payment: Cents | null;
  dueDay: number | null;
  endMonth: MonthKey | null;
  /**
   * Payments made since the line's start month; null when the start is
   * unknown: the line starts in the first budget month or in the budget
   * month of the loan's starting date (when Pocket learnt of it).
   */
  made: number | null;
  /** Payments from start to end month; null when the start (as `made`) or end is unknown. */
  total: number | null;
  /** ceil(remaining ÷ payment). */
  remainingPayments: number | null;
  /** The month of the last of those payments (the current month first if unsettled). */
  projectedEnd: MonthKey | null;
  paidOff: boolean;
};

/** `instalmentProgress()`: a bill line with `instalmentCount`. */
export type InstalmentProgress = {
  count: number;
  made: number;
  /** Σ the settled months' actuals (ink). */
  paid: Cents;
  /** Σ the planned amounts still to come (pencil). */
  toPay: Cents;
  lastMonth: MonthKey;
  payments: { month: MonthKey; amount: Cents; settled: boolean }[];
};
