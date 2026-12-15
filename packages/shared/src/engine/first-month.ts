// The first month starts from today's balances (owner round 4, design §1;
// docs/spec/02-concepts.md#first-month-after-setup). The start (its moment,
// its opening, the lines already paid) travels on the budget's first month
// rule, which every formula reads; with none, everything here is a no-op.
// Pure.
import type { Line } from "../domain/lines";
import type { FirstMonthStart } from "../domain/months";
import type { Cents, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import {
  type CalendarContext,
  countedMonthOf,
  lineMonthOf,
  ownRange,
  type RowContext,
  rowCalendarKey,
} from "./account-months";
import {
  type BudgetMonthRange,
  budgetMonthOf,
  daysLeft,
  type MonthStartRule,
} from "./calendar";
import { parisDayOf } from "./paris-day";
import { dueDate } from "./schedule";

/**
 * The start and the budget month that holds it; null without one. `rules` are
 * the budget's (`ctx.rules`): an account's own (`accountRules`) don't carry it.
 */
export function firstMonthOf(
  rules: MonthStartRule[],
): { month: MonthKey; start: FirstMonthStart } | null {
  for (const { start } of rules) {
    if (start) return { month: budgetMonthOf(start.day, rules), start };
  }
  return null;
}

/** The month's opening, or undefined: no start, or another month. */
export function openingOf(
  month: MonthKey,
  rules: MonthStartRule[],
): Cents | undefined {
  const first = firstMonthOf(rules);
  return first?.month === month ? first.start.opening : undefined;
}

/** `{ opening }` for the month the start is in, `{}` otherwise: to spread into a result. */
export function withOpening(
  month: MonthKey,
  rules: MonthStartRule[],
): { opening?: Cents } {
  const opening = openingOf(month, rules);
  return opening === undefined ? {} : { opening };
}

/**
 * Whether the line's occurrence in the month is already in the opening, so
 * planned nowhere (`plannedIn`):
 *
 * - dated, due before the start day, in any month;
 * - dated, one of the start's `passed`, in the line's own month that holds the
 *   start day (the budget's first, but for an account already in its next
 *   month), whatever its day has become since;
 * - everyday, when the line's own month ended before the start day.
 */
export function ignoredIn(
  line: Line,
  month: MonthKey,
  ctx: CalendarContext,
): boolean {
  const first = firstMonthOf(ctx.rules);
  if (!first) return false;
  const { day, passed } = first.start;
  const due = dueDate(line, month, ctx);
  if (due === null) return ownRange(line, month, ctx).end < day;
  if (due < day) return true;
  return passed.includes(line.id) && month === lineMonthOf(line, day, ctx);
}

/**
 * The line's own month from the start day on; the whole month without a
 * start, or when it begins on that day or later. No day for a month that
 * ended before it.
 */
export function countedRange(
  line: Pick<Line, "defaultAccountId">,
  month: MonthKey,
  ctx: CalendarContext,
): BudgetMonthRange {
  const range = ownRange(line, month, ctx);
  const day = firstMonthOf(ctx.rules)?.start.day;
  if (day === undefined || range.start >= day) return range;
  return { start: day, end: range.end, days: daysLeft(range, day) };
}

/**
 * The rules without the start, the same array without one: the calendar
 * alone, to know which month a payment belongs to, already in the opening or
 * not (`placeAgain`, the automatic entries). One array per rules, for the
 * memos keyed by it.
 */
export function withoutStart(rules: MonthStartRule[]): MonthStartRule[] {
  if (!rules.some((r) => r.start)) return rules;
  let plain = plainRules.get(rules);
  if (!plain) {
    plain = rules.map(({ fromMonth, startDay }) => ({ fromMonth, startDay }));
    plainRules.set(rules, plain);
  }
  return plain;
}

const plainRules = new WeakMap<readonly MonthStartRule[], MonthStartRule[]>();

const counted = new WeakMap<
  readonly Transaction[],
  WeakMap<object, Transaction[]>
>();

/**
 * The rows the months read: the same array without a start, else those the
 * opening doesn't already hold (`countsFrom`). One array per rows and calendar
 * (`rowCalendarKey`, the rules carrying the start), for the memos keyed by it.
 */
export function countedRows(
  rows: Transaction[],
  ctx: RowContext,
): Transaction[] {
  const first = firstMonthOf(ctx.rules);
  if (!first) return rows;
  let perCalendar = counted.get(rows);
  if (!perCalendar) {
    perCalendar = new WeakMap();
    counted.set(rows, perCalendar);
  }
  const key = rowCalendarKey(ctx);
  let kept = perCalendar.get(key);
  if (!kept) {
    const lines = new Map(ctx.lines.map((l) => [l.id, l]));
    kept = rows.filter((tx) => countsFrom(first.start, tx, lines, ctx));
    perCalendar.set(key, kept);
  }
  return kept;
}

/** What decides whether a row counts (`countsFrom`). */
type CountedRow = Pick<
  Transaction,
  "accountId" | "countsFor" | "createdAt" | "date" | "id" | "lineId" | "source"
>;

/** Whether the months read this row: one of `countedRows`. Always, without a start. */
export function isCounted(tx: CountedRow, ctx: RowContext): boolean {
  const first = firstMonthOf(ctx.rules);
  if (!first) return true;
  return countsFrom(
    first.start,
    tx,
    new Map(ctx.lines.map((l) => [l.id, l])),
    ctx,
  );
}

/**
 * Whether a row counts once the month started. What the opening holds is
 * settled at the start, so a row's later month or date never decides it alone
 * (moved to janvier, a row it holds would be deducted twice):
 *
 * - typed before the start: only one of `later`, which left the opening;
 * - typed after it: when dated from the start day on. The balances given
 *   already held an earlier one;
 * - an automatic entry's `createdAt` is its due date, so it is judged by that
 *   day and its date, and dropped when the opening holds it: one of `held`, or
 *   the payment of a line of `passed`, logged on another device.
 */
function countsFrom(
  start: FirstMonthStart,
  tx: CountedRow,
  lines: ReadonlyMap<string, Line>,
  ctx: RowContext,
): boolean {
  if (start.later.includes(tx.id)) return true;
  if (tx.date < start.day) return false;
  if (tx.source !== "automatic") {
    return Date.parse(tx.createdAt) >= Date.parse(start.at);
  }
  const due = parisDayOf(tx.createdAt);
  if (due < start.day || start.held.includes(tx.id)) return false;
  const line = tx.lineId === null ? undefined : lines.get(tx.lineId);
  if (!line || !start.passed.includes(line.id)) return true;
  return (
    due > start.day &&
    countedMonthOf(tx, ctx) !== lineMonthOf(line, start.day, ctx)
  );
}

/**
 * A month input's rows: `transactions` as the months count them and, with a
 * start only, `history`: every row, for the balances.
 */
export function countedInput(
  rows: Transaction[],
  ctx: RowContext,
): { transactions: Transaction[]; history?: Transaction[] } {
  const transactions = countedRows(rows, ctx);
  return firstMonthOf(ctx.rules)
    ? { transactions, history: rows }
    : { transactions };
}
