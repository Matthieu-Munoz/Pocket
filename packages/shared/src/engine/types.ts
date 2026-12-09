// Engine input and result types (roadmap §2.3). Pure types: no runtime code
// except NotImplementedError.
//
// The result shapes that cross the API are zod schemas in `api/` (and
// MonthSnapshot in `domain/`); they are re-exported here, never redeclared, so
// `@pocket/shared` exports one type per name.
import type { Account } from "../domain/accounts";
import type { Group } from "../domain/groups";
import type { Line, LineOverride } from "../domain/lines";
import type { CarriedEntry, MonthClose } from "../domain/months";
import type { Pot } from "../domain/pots";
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
 * - `transactions`: all of them, soft-deleted ones included (`deletedAt` set),
 *   so automatic lines can tell a deleted entry from a missing one. Formulas
 *   skip deleted rows unless they say otherwise.
 */
export type PlanContext = {
  rules: MonthStartRule[];
  groups: Group[];
  lines: Line[];
  overrides: LineOverride[];
  transactions: Transaction[];
  carried: CarriedEntry[];
  pendingTransfers: PendingTransfer[];
  pots: Pot[];
  accounts: Account[];
  closes: MonthClose[];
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
   * Weekly: round(weekly × days ÷ 7) + the override as an extra. Rollover
   * carry not included.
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
  /** _Marge prévue_: income − expenses (may be negative). */
  margin: Cents;
};
