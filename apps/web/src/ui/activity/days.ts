// Activity's grouping (activity.md § Android layout, § Data; pocket-components
// § Day header): rows by day, newest first, under _Aujourd’hui_, _Hier_, then
// the weekday and date; before-Pocket entries under _Avant Pocket_ at the
// bottom of the month; while searching, months above the days. Pure.
import {
  addDays,
  budgetMonthOf,
  type Cents,
  capitalize,
  dayTotals,
  formatMoney,
  type IsoDate,
  isoWeekday,
  type MonthKey,
  type MonthStartRule,
  monthName,
  type PendingTransfer,
  parseIsoDate,
  parseMonthKey,
  spokenMoney,
  type Transaction,
} from "@pocket/shared";
import { countedRows } from "./spent";

const WEEKDAYS = [
  "lundi",
  "mardi",
  "mercredi",
  "jeudi",
  "vendredi",
  "samedi",
  "dimanche",
] as const;

export const BEFORE_POCKET = "Avant Pocket";

/**
 * Activity's order, newest first: by date, then when it was entered, then
 * the id (uuid v7, so the later one first). The list API sorts the same way
 * (`NEWEST_FIRST` in services/transactions.ts), so a list merged on the
 * client reads like one the server sent.
 */
export function newestFirst(
  a: Pick<Transaction, "date" | "createdAt" | "id">,
  b: Pick<Transaction, "date" | "createdAt" | "id">,
): number {
  return (
    b.date.localeCompare(a.date) ||
    b.createdAt.localeCompare(a.createdAt) ||
    (a.id < b.id ? 1 : a.id > b.id ? -1 : 0)
  );
}

/** _mardi 8 décembre_, _mardi 1er décembre_, with the year when it isn't today's. Lower case. */
export function dateWords(date: IsoDate, today: IsoDate): string {
  const [year, month, day] = parseIsoDate(date);
  const weekday = WEEKDAYS[isoWeekday(date) - 1] ?? "";
  const words = `${weekday} ${day === 1 ? "1er" : day} ${monthName(month, "long")}`;
  return year === parseIsoDate(today)[0] ? words : `${words} ${year}`;
}

/** _aujourd’hui_, _hier_, or {@link dateWords}: a date in running text (spoken row labels). */
export function relativeDay(date: IsoDate, today: IsoDate): string {
  if (date === today) return "aujourd’hui";
  if (date === addDays(today, -1)) return "hier";
  return dateWords(date, today);
}

/** A day header's label: _Aujourd’hui_, _Hier_, _Mardi 8 décembre_ (no _Avant-hier_). */
export function dayLabel(date: IsoDate, today: IsoDate): string {
  return capitalize(relativeDay(date, today));
}

export type DayGroup = {
  /** The date, or `before-pocket`. */
  key: string;
  date: IsoDate | null;
  label: string;
  /** Expenses − refunds that left (less what a pot paid); null when the day has none to count. */
  spent: Cents | null;
  /** Income that day; null when there is none. */
  income: Cents | null;
  /** The header as a screen reader says it. */
  spoken: string;
  /** Live rows, in the order given (newest first). */
  transactions: Transaction[];
};

/** True for a row that a day total counts (after `countedRows`): an expense or refund not paid with a pot. */
const countsInTotal = (tx: Transaction) =>
  (tx.type === "expense" || tx.type === "refund") && tx.paidFromPotId === null;

function makeDay(
  key: string,
  date: IsoDate | null,
  label: string,
  transactions: Transaction[],
  pending: readonly PendingTransfer[],
): DayGroup {
  const counted = countedRows(transactions, pending);
  const totals = dayTotals(counted);
  const spent = counted.some(countsInTotal) ? totals.spent : null;
  const income = transactions.some((tx) => tx.type === "income")
    ? totals.income
    : null;
  const parts = [label];
  if (spent !== null) parts.push(`${spokenMoney(spent)} dépensés`);
  if (income !== null) parts.push(`${spokenMoney(income)} entrés`);
  return {
    key,
    date,
    label,
    spent,
    income,
    spoken: `${parts.join(", ")}.`,
    transactions,
  };
}

/**
 * Live rows grouped by day in the order given (the API's: newest first), and
 * the before-Pocket entries under one _Avant Pocket_ header after them.
 * `pending`: the pending transfers, for what a pot paid of each expense.
 */
export function groupDays(
  txs: Transaction[],
  today: IsoDate,
  pending: readonly PendingTransfer[] = [],
): DayGroup[] {
  const days = new Map<string, Transaction[]>();
  const before: Transaction[] = [];
  for (const tx of txs) {
    if (tx.deletedAt !== null) continue;
    if (tx.beforePocket) {
      before.push(tx);
      continue;
    }
    const day = days.get(tx.date);
    if (day) day.push(tx);
    else days.set(tx.date, [tx]);
  }
  const groups = [...days.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([date, rows]) =>
      makeDay(
        date,
        date as IsoDate,
        dayLabel(date as IsoDate, today),
        rows,
        pending,
      ),
    );
  if (before.length > 0) {
    groups.push(makeDay("before-pocket", null, BEFORE_POCKET, before, pending));
  }
  return groups;
}

/** The header's figures as shown: _228,90 €_ and _2 580,00 € entrés_. */
export function dayTotalText(day: DayGroup): {
  spent: string | null;
  income: string | null;
} {
  return {
    // Money out is unsigned; a day where refunds win shows + (spending mode).
    spent:
      day.spent === null
        ? null
        : formatMoney(-day.spent, { sign: "spending", centsMode: "always" }),
    income:
      day.income === null
        ? null
        : `${formatMoney(day.income, { centsMode: "always" })} entrés`,
  };
}

export type MonthSection = {
  month: MonthKey;
  /** _Décembre_, _Décembre 2025_ (the year when it isn't today's). */
  title: string;
  days: DayGroup[];
};

/** _Décembre_, or _Décembre 2025_ in another year than today's. */
export function monthTitle(month: MonthKey, today: IsoDate): string {
  const [year, m] = parseMonthKey(month);
  const name = capitalize(monthName(m, "long"));
  return year === parseIsoDate(today)[0] ? name : `${name} ${year}`;
}

/**
 * Search results (patterns § Results): under the month each row counts for
 * (its stored `countsFor`, else its date's budget month), newest month first,
 * then by day.
 */
export function groupMonths(
  txs: Transaction[],
  today: IsoDate,
  rules: MonthStartRule[],
  pending: readonly PendingTransfer[] = [],
): MonthSection[] {
  const months = new Map<MonthKey, Transaction[]>();
  for (const tx of txs) {
    if (tx.deletedAt !== null) continue;
    const month = tx.countsFor ?? budgetMonthOf(tx.date, rules);
    const rows = months.get(month);
    if (rows) rows.push(tx);
    else months.set(month, [tx]);
  }
  return [...months.entries()]
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([month, rows]) => ({
      month,
      title: monthTitle(month, today),
      days: groupDays(rows, today, pending),
    }));
}
