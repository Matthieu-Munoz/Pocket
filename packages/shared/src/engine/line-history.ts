// What a spending line cost, month after month (docs/design/components/
// pocket-objects.md § Spending bar): the six columns of an open bar.
import type { Cents, Id, IsoDate, MonthKey } from "../domain/primitives";
import type { Transaction } from "../domain/transactions";
import { lineMonthOf, ownRange } from "./account-months";
import { addMonths } from "./calendar";
import { liveClose } from "./close";
import { firstMonthOf } from "./first-month";
import { inputOfMonth, rowsOfMonth } from "./month";
import { parisDayOf } from "./paris-day";
import { potCovered } from "./pots";
import type { MonthInput } from "./types";

export type LineMonth = {
  month: MonthKey;
  /** Expenses less refunds, and less what a pot paid. */
  spent: Cents;
  /** Not a whole month: the current one, or the one Pocket or the line began in. */
  partial: boolean;
};

const MONTHS = 6;
/** _D’habitude_ waits for this many complete months. */
const USUAL_FROM = 3;

/**
 * The line's month today and up to five before it, oldest first, in the
 * line's own months. A closed month is its snapshot, moved by the rows added
 * or deleted since, as in the year grid. A month Pocket doesn't know is
 * absent, never zero: before the budget's first month or the line's first
 * one, or closed with its totals only.
 *
 * `input` is any month's, its `transactions` every row.
 */
export function lineHistory(
  input: MonthInput,
  lineId: Id,
  today: IsoDate,
): LineMonth[] {
  const line = input.lines.find((l) => l.id === lineId);
  const first = input.rules.map((r) => r.fromMonth).sort()[0];
  if (!line || first === undefined) return [];
  const current = lineMonthOf(line, today, input);
  const made = parisDayOf(line.createdAt);
  const started = firstMonthOf(input.rules)?.start.day;
  const since = started !== undefined && started > made ? started : made;

  const months: LineMonth[] = [];
  for (let back = MONTHS - 1; back >= 0; back -= 1) {
    const month = addMonths(current, -back);
    if (month < first) continue;
    const range = ownRange(line, month, input);
    const rows = rowsOfMonth(inputOfMonth(input, month)).filter(
      (tx) => tx.lineId === lineId,
    );
    const close = liveClose(input.closes, month);
    const kept = close?.snapshot.lines.find((l) => l.lineId === lineId);
    const planned = month >= line.startMonth && range.end >= made;
    const known = close
      ? kept !== undefined || (close.snapshot.lines.length > 0 && planned)
      : planned || rows.some((tx) => tx.deletedAt === null);
    if (!known && month !== current) continue;
    let spent = kept?.actual ?? 0;
    for (const tx of rows) {
      const sign = close
        ? changedSince(tx, close.closedAt)
        : tx.deletedAt === null
          ? 1
          : 0;
      if (sign !== 0) spent += sign * spendingOf(tx, input);
    }
    months.push({
      month,
      spent,
      partial: month === current || since > range.start,
    });
  }
  return months;
}

/** The mean of the complete months, once there are three; null before. */
export function usualSpending(months: readonly LineMonth[]): Cents | null {
  const whole = months.filter((m) => !m.partial);
  if (whole.length < USUAL_FROM) return null;
  return Math.round(whole.reduce((sum, m) => sum + m.spent, 0) / whole.length);
}

/** A closed month's row: 1 added since the close, −1 deleted since, else in the snapshot. */
function changedSince(tx: Transaction, closedAt: string): -1 | 0 | 1 {
  const at = Date.parse(closedAt);
  const added = Date.parse(tx.createdAt) > at;
  if (tx.deletedAt === null) return added ? 1 : 0;
  return !added && Date.parse(tx.deletedAt) > at ? -1 : 0;
}

function spendingOf(tx: Transaction, input: MonthInput): Cents {
  if (tx.type === "expense")
    return tx.amount - potCovered(tx, input.pendingTransfers);
  return tx.type === "refund" ? -tx.amount : 0;
}
