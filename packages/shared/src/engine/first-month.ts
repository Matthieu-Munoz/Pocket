// The first month starts from today's balances (owner round 4, design §1;
// docs/spec/02-concepts.md#first-month-after-setup). The start (its moment,
// its opening, the lines already paid) travels on the budget's first month
// rule, which every formula reads; with none, everything here is a no-op.
// Pure.
import type { Line } from "../domain/lines";
import type { FirstMonthStart, PaidOccurrence } from "../domain/months";
import type { Cents, Id, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { idFor } from "../local/ids";
import {
  type CalendarContext,
  countedMonthOf,
  ownRange,
  type RowContext,
  rowCalendarKey,
} from "./account-months";
import {
  type BudgetMonthRange,
  budgetMonthOf,
  budgetMonthRange,
  daysLeft,
  type MonthStartRule,
} from "./calendar";
import { parisDayOf } from "./paris-day";
import { dueDate } from "./schedule";

/**
 * The start and the budget month that holds it; null without one. `rules` are
 * the budget's (`ctx.rules`): an account's own (`accountRules`) don't carry it.
 */
export function firstMonthOf(rules: MonthStartRule[]): {
  month: MonthKey;
  start: FirstMonthStart;
  paid: readonly PaidOccurrence[];
} | null {
  for (const { start, paid = [] } of rules) {
    if (start) return { month: budgetMonthOf(start.day, rules), start, paid };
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
 * - dated, one of the start's `passed`, in the first month, whatever its day
 *   has become since (`passedIn`);
 * - dated, with a row the opening holds that counts for the month now (`paid`),
 *   in any month: moved to janvier, a payment is janvier's, already made;
 * - everyday, when the line's own month ended before the start day.
 */
export function ignoredIn(
  line: Line,
  month: MonthKey,
  ctx: CalendarContext,
): boolean {
  const first = firstMonthOf(ctx.rules);
  if (!first) return false;
  const { day } = first.start;
  const due = dueDate(line, month, ctx);
  if (due === null) return ownRange(line, month, ctx).end < day;
  if (due < day) return true;
  return (
    passedIn(line, month, first, ctx) ||
    first.paid.some((p) => p.lineId === line.id && p.month === month)
  );
}

/**
 * Whether the month's occurrence is the one `passed` means: the first month's,
 * or the same payment when its account has since taken a month of its own that
 * gives the day to the next one (4 January, in janvier from the 2nd). Not
 * that next month's own payment, due after the budget's first month.
 */
function passedIn(
  line: Line,
  month: MonthKey,
  first: { month: MonthKey; start: FirstMonthStart },
  ctx: CalendarContext,
): boolean {
  if (!first.start.passed.includes(line.id)) return false;
  if (month <= first.month) return month === first.month;
  const due = dueDate(line, month, ctx);
  return due !== null && due <= budgetMonthRange(first.month, ctx.rules).end;
}

/** The later months whose payment of the line the opening holds already (`paid`). */
export function paidMonths(line: Line, rules: MonthStartRule[]): MonthKey[] {
  const paid = firstMonthOf(rules)?.paid ?? [];
  return paid.filter((p) => p.lineId === line.id).map((p) => p.month);
}

/**
 * The rules with the payments the opening holds (`paid`), worked out from
 * `rows`: each live row on a dated line that the months don't count
 * (`countsFrom`) settles its line in the month it counts for now, whichever
 * moved it there. The money is in the opening and on the account: the month
 * neither plans the payment, nor logs it, nor counts it. Moved back, the month
 * plans it again. The same array without a start, or with nothing to change.
 */
export function withPaid(
  rows: readonly PaidRow[],
  ctx: RowContext,
): MonthStartRule[] {
  const first = firstMonthOf(ctx.rules);
  if (!first) return ctx.rules;
  const lines = new Map(ctx.lines.map((l) => [l.id, l]));
  const found = new Map<string, PaidOccurrence>();
  for (const tx of rows) {
    if (tx.lineId === null || tx.deletedAt !== null) continue;
    const line = lines.get(tx.lineId);
    if (!line || line.kind === "spending") continue;
    const month = countedMonthOf(tx, ctx);
    const key = `${month}:${line.id}`;
    if (month < first.month || found.has(key)) continue;
    if (countsFrom(first.start, tx, lines, ctx)) continue;
    found.set(key, { lineId: line.id, month });
  }
  const paid = [...found]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, p]) => p);
  const same =
    paid.length === first.paid.length &&
    paid.every(
      (p, i) =>
        p.lineId === first.paid[i]?.lineId && p.month === first.paid[i]?.month,
    );
  if (same) return ctx.rules;
  return ctx.rules.map(({ paid: _before, ...rule }) =>
    rule.start && paid.length > 0 ? { ...rule, paid } : rule,
  );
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
export type CountedRow = Pick<
  Transaction,
  | "accountId"
  | "countsFor"
  | "createdAt"
  | "date"
  | "id"
  | "lineId"
  | "occurrenceMonth"
  | "source"
>;

/** What `withPaid` reads of a row. */
type PaidRow = CountedRow & Pick<Transaction, "deletedAt">;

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
 * The lines with a live row the month counts: a payment made since the start,
 * not one the opening holds. `ctx.transactions` are the month's or every row.
 */
export function linesPaidIn(
  month: MonthKey,
  ctx: RowContext & { transactions: Transaction[] },
): Set<Id> {
  return new Set(
    countedRows(ctx.transactions, ctx).flatMap((tx) =>
      tx.lineId !== null &&
      tx.deletedAt === null &&
      countedMonthOf(tx, ctx) === month
        ? [tx.lineId]
        : [],
    ),
  );
}

/**
 * Whether a row counts once the month started. What the opening holds is
 * settled at the start, so a row's later month or date never decides it alone
 * (moved to janvier, a row it holds would be deducted twice; there it settles
 * its line instead, `withPaid`):
 *
 * - typed before the start: only one of `later`, which it doesn't hold;
 * - typed after it: when dated from the start day on. The balances given
 *   already held an earlier one;
 * - an automatic entry's `createdAt` is its due date, so it is judged by that
 *   day and its date, and dropped when the opening holds it: one of `held`, or
 *   the first month's payment of a line of `passed`, logged on another device.
 *   Which payment it is was settled when it was logged: a later one counts
 *   wherever it is moved, the first month included.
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
  const month = tx.occurrenceMonth;
  if (!line || month === null || !start.passed.includes(line.id)) return true;
  const first = budgetMonthOf(start.day, ctx.rules);
  if (month !== first && due > budgetMonthRange(first, ctx.rules).end) {
    return true;
  }
  // Another line's entry put on this one since isn't its payment: the id says
  // which line it was logged for.
  const key = [line.id, month];
  return (
    tx.id !== idFor("transaction", key) &&
    tx.id !== idFor("transaction", [...key, due])
  );
}

/**
 * A month input's rows: `transactions` as the months count them and, with a
 * start only, `history`: every row, for the balances, and the `rules` with the
 * payments the opening holds among these very rows (`withPaid`). Spread after
 * the input's own `rules`.
 */
export function countedInput(
  rows: Transaction[],
  ctx: RowContext,
): {
  transactions: Transaction[];
  history?: Transaction[];
  rules?: MonthStartRule[];
} {
  if (!firstMonthOf(ctx.rules)) return { transactions: rows };
  const rules = withPaid(rows, ctx);
  return {
    transactions: countedRows(rows, { ...ctx, rules }),
    history: rows,
    rules,
  };
}
