// The scroll view's children for a list of days (Activity's month and the
// search results): each day header, sticky, then its rows. Sticky headers
// must be the scroll view's direct children, so the list is built flat and
// the headers' indices collected. Every row of the month is mounted, so each
// renders again only when its own words change (`ListRow`, G-34).
import type { Id, Transaction } from "@pocket/shared";
import { memo, type ReactElement } from "react";
import type { LocalData } from "@/data/view";
import { sameValue } from "../same-value";
import { DayHeader, MonthHeader } from "./DayHeader";
import {
  type DaySection,
  dayHeader,
  type MonthSection,
  type RowContext,
  type RowText,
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
  onDelete: (tx: Transaction, restore: () => void) => void;
};

type ListRowProps = {
  tx: Transaction;
  text: RowText;
  /** The search's words, "" for none. */
  query: string;
  amountMatch: boolean;
  onDelete: (tx: Transaction, restore: () => void) => void;
};

/**
 * One row. A save gives the screen new data throughout: rendering hundreds
 * of unchanged rows held the JS thread, and Add's closing with it, for over a
 * second on a slow phone (G-34).
 */
const ListRow = memo(
  function ListRow({ tx, text, query, amountMatch, onDelete }: ListRowProps) {
    return (
      <SwipeRow
        text={text}
        onPress={() => openTransaction(tx.id)}
        highlight={query ? (words) => highlightRanges(words, query) : undefined}
        amountMatch={amountMatch}
        onDelete={(restore) => onDelete(tx, restore)}
      />
    );
  },
  (a, b) =>
    a.query === b.query &&
    a.amountMatch === b.amountMatch &&
    a.onDelete === b.onDelete &&
    sameValue(a.text, b.text) &&
    sameValue(a.tx, b.tx),
);

/** Appends day headers (their indices to `sticky`) and rows to `items`. */
export function pushDays(
  items: ReactElement[],
  sticky: number[],
  days: DaySection[],
  o: ListOptions,
  keyPrefix = "",
): void {
  const query = o.query?.trim() ?? "";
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
        <ListRow
          key={tx.id}
          tx={tx}
          text={rowText(tx, o.ctx, o.delivery[tx.id])}
          query={query}
          amountMatch={o.amountMatches?.has(tx.id) ?? false}
          onDelete={o.onDelete}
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
