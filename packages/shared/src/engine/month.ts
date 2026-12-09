// This month's figures (docs/spec/02-concepts.md#left-to-spend-this-month-one-pool,
// #line-progress, #rollover, #lines-on-their-day). Implemented in Phase 3
// (engine-month); the pot and loan parts in Phase 4 (engine-pots).
import type { Line } from "../domain/lines";
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { budgetMonthOf, type DateRange, daysLeft, weekOf } from "./calendar";
import { planFor } from "./schedule";
import { notImplemented } from "./stub";
import type {
  AutomaticEntry,
  DueItem,
  LeftToSpend,
  LineOverrideChange,
  LineProgress,
  MonthInput,
  MoveSources,
  PlanContext,
} from "./types";

// ---- membership and amounts ----

/**
 * The month a transaction belongs to: its `countsFor`, else the budget month
 * of its date. `input.transactions` may hold other months' rows (this week's
 * days in the previous month), so every formula decides membership here.
 */
function monthOfTx(tx: Transaction, input: MonthInput): MonthKey {
  return tx.countsFor ?? budgetMonthOf(tx.date, input.rules);
}

/** Live rows that count for the input's month. */
function liveInMonth(input: MonthInput): Transaction[] {
  return input.transactions.filter(
    (tx) => tx.deletedAt === null && monthOfTx(tx, input) === input.month,
  );
}

/**
 * What a row adds to spending: expenses minus refunds, nothing when paid
 * from a pot (Phase 4 counts the part a pot couldn't cover), nothing for
 * income, transfers and adjustments.
 */
function spendingOf(tx: Transaction): Cents {
  if (tx.paidFromPotId !== null) return 0;
  if (tx.type === "expense") return tx.amount;
  if (tx.type === "refund") return -tx.amount;
  return 0;
}

/**
 * What a row adds to a dated line's actual: expenses, income and transfers
 * in, refunds back out; adjustments nothing (they still settle the line, as
 * for `isSettled`). Pot-paid bills count as plain bills until Phase 4.
 */
function actualOf(tx: Transaction): Cents {
  switch (tx.type) {
    case "expense":
    case "income":
    case "transfer":
      return tx.amount;
    case "refund":
      return -tx.amount;
    case "adjustment":
      return 0;
  }
}

/** The line a row is on, or undefined for hors plan (no line, or a line not in the input). */
function lineOfTx(tx: Transaction, lines: Map<string, Line>): Line | undefined {
  return tx.lineId === null ? undefined : lines.get(tx.lineId);
}

function linesById(input: MonthInput): Map<string, Line> {
  return new Map(input.lines.map((l) => [l.id, l]));
}

/**
 * Per dated line (income, bill, savings) with a live row counting for the
 * month: the net of those rows. Present in the map = settled.
 */
function datedActuals(
  live: Transaction[],
  lines: Map<string, Line>,
): Map<string, Cents> {
  const actuals = new Map<string, Cents>();
  for (const tx of live) {
    const line = lineOfTx(tx, lines);
    if (!line || line.kind === "spending") continue;
    actuals.set(line.id, (actuals.get(line.id) ?? 0) + actualOf(tx));
  }
  return actuals;
}

/** The days of today's week (Monday to Sunday) inside the range, from today on. */
function daysLeftInWeek(range: DateRange, today: IsoDate): number {
  const week = weekOf(today);
  // IsoDate strings compare in date order (Math.min/max would read them as numbers).
  let { start, end } = week;
  if (range.start > start) start = range.start;
  if (range.end < end) end = range.end;
  if (start > end) return 0;
  return daysLeft({ start, end }, today);
}

// ---- the figures ----

/**
 * Left to spend = expected income + carried in − committed − spent
 * (docs/spec/02-concepts.md#left-to-spend-this-month-one-pool):
 *
 * - expected income: income lines at their actual when settled, else planned,
 *   plus income with no line;
 * - committed: bill and savings lines the same way (a dated line paid in a
 *   month it isn't planned in still counts its actual);
 * - spent: expenses − refunds on spending lines and hors plan, pot-paid left
 *   out; `beforePocketSpent` is the before-Pocket part of it;
 * - carried in: every carried entry into the month.
 *
 * _Par jour_ = floor(left ÷ days left), _cette semaine_ = floor(left × days
 * left in this week inside the month ÷ days left); both 0 when left ≤ 0.
 */
export function leftToSpend(input: MonthInput, today: IsoDate): LeftToSpend {
  const lines = linesById(input);
  const live = liveInMonth(input);
  const actuals = datedActuals(live, lines);

  let spent = 0;
  let beforePocketSpent = 0;
  let expectedIncome = 0;
  for (const tx of live) {
    const line = lineOfTx(tx, lines);
    if (line && line.kind !== "spending") continue;
    const spending = spendingOf(tx);
    spent += spending;
    if (tx.beforePocket) beforePocketSpent += spending;
    if (!line && tx.type === "income") expectedIncome += tx.amount;
  }

  let committed = 0;
  const counted = new Set<string>();
  const add = (line: Line, amount: Cents) => {
    if (line.kind === "income") expectedIncome += amount;
    else committed += amount;
  };
  for (const p of planFor(input.month, input)) {
    if (p.line.kind === "spending") continue;
    counted.add(p.line.id);
    add(p.line, actuals.get(p.line.id) ?? p.planned + p.carried);
  }
  for (const [lineId, actual] of actuals) {
    const line = lines.get(lineId);
    if (line && !counted.has(lineId)) add(line, actual);
  }

  const carriedIn = input.carried
    .filter((c) => c.intoMonth === input.month)
    .reduce((sum, c) => sum + c.amount, 0);

  const left = expectedIncome + carriedIn - committed - spent;
  const days = daysLeft(input.range, today);
  const weekDays = daysLeftInWeek(input.range, today);
  const positive = left > 0 && days > 0;
  return {
    expectedIncome,
    carriedIn,
    committed,
    spent,
    beforePocketSpent,
    leftToSpend: left,
    perDay: positive ? Math.floor(left / days) : 0,
    leftThisWeek: positive ? Math.floor((left * weekDays) / days) : 0,
    daysLeft: days,
    daysLeftInWeek: weekDays,
  };
}

/** Spending lines in plan order: planned (rollover and overrides included) vs spent, and the week for weekly lines. */
export function lineProgress(
  input: MonthInput,
  today: IsoDate,
): LineProgress[] {
  return notImplemented("month.lineProgress", input, today);
}

/** Dated lines' occurrences this month, by due date: upcoming, due, settled or skipped. */
export function dueItems(input: MonthInput, today: IsoDate): DueItem[] {
  return notImplemented("month.dueItems", input, today);
}

/**
 * Automatic lines due by today with no entry this month, live or deleted (a
 * deleted one comes back as a due item, never re-logged silently).
 */
export function automaticToLog(
  input: MonthInput,
  today: IsoDate,
): AutomaticEntry[] {
  return notImplemented("month.automaticToLog", input, today);
}

/** Subscription lines: what they cost per month and per year. */
export function subscriptionTotals(
  lines: Line[],
  month: MonthKey,
  ctx: PlanContext,
): { monthly: Cents; yearly: Cents } {
  return notImplemented("month.subscriptionTotals", lines, month, ctx);
}

/**
 * _Prendre sur une autre ligne_: the overrides to write for this month. A
 * monthly line gets its new planned amount; a weekly line an extra on top of
 * weekly × days ÷ 7. `to` is null for the move from a negative hero: only the
 * source's override is written.
 */
export function moveMoney(
  input: MonthInput,
  from: Id,
  to: Id | null,
  amount: Cents,
): LineOverrideChange[] {
  return notImplemented("month.moveMoney", input, from, to, amount);
}

/**
 * The lines money can be taken from for `target` this month: spending lines
 * with room (never the target itself), then unsettled savings lines due this
 * month; bills never. `target.lineId` null (a negative hero): savings only.
 */
export function moveSources(
  input: MonthInput,
  today: IsoDate,
  target: { lineId: Id | null; amount: Cents },
): MoveSources {
  return notImplemented("month.moveSources", input, today, target);
}
