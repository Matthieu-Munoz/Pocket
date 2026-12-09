// The scroll view's children for a list of days (Activity's month and the
// search results): each day header, sticky, then its rows. Sticky headers
// must be the scroll view's direct children, so the list is built flat and
// the headers' indices collected.
import type { Id, Transaction } from "@pocket/shared";
import type { ReactElement } from "react";
import type { LocalData } from "@/data/local";
import { DayHeader, MonthHeader } from "./DayHeader";
import {
  type DaySection,
  dayHeader,
  type MonthSection,
  type RowContext,
  rowText,
} from "./days";
import { highlightRanges } from "./filters";
import { openTransaction } from "./routes";
import { SwipeRow } from "./SwipeRow";

export type ListOptions = {
  ctx: RowContext;
  delivery: LocalData["delivery"];
  /** Search: the words to highlight, and the rows found by their amount. */
  query?: string;
  amountMatches?: Set<Id>;
  /** Swipe end to start, or TalkBack's _Supprimer_. */
  onDelete: (tx: Transaction) => void;
};

/** Appends day headers (their indices to `sticky`) and rows to `items`. */
export function pushDays(
  items: ReactElement[],
  sticky: number[],
  days: DaySection[],
  o: ListOptions,
  keyPrefix = "",
): void {
  const query = o.query?.trim() ?? "";
  const highlight = query
    ? (text: string) => highlightRanges(text, query)
    : undefined;
  for (const day of days) {
    sticky.push(items.length);
    items.push(
      <DayHeader
        key={`h-${keyPrefix}${day.key}`}
        label={day.label}
        header={dayHeader(day, o.ctx.pending)}
      />,
    );
    for (const tx of day.transactions) {
      items.push(
        <SwipeRow
          key={tx.id}
          text={rowText(tx, o.ctx, o.delivery[tx.id])}
          onPress={() => openTransaction(tx.id)}
          highlight={highlight}
          amountMatch={o.amountMatches?.has(tx.id) ?? false}
          onDelete={() => o.onDelete(tx)}
        />,
      );
    }
  }
}

/**
 * Search results: month headers, then their days. Only the day headers
 * stick: a scroll view pins one header at a time, and the next one pushes
 * the previous away, so a pinned month would be pushed by its first day.
 */
export function pushMonths(
  items: ReactElement[],
  sticky: number[],
  months: MonthSection[],
  o: ListOptions,
): void {
  for (const month of months) {
    items.push(<MonthHeader key={`m-${month.month}`} title={month.title} />);
    pushDays(items, sticky, month.days, o, `${month.month}-`);
  }
}
