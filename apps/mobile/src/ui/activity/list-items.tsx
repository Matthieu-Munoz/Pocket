// The scroll view's children for a list of days (Activity's month and the
// search results): each day header, sticky, then its rows. Sticky headers
// must be the scroll view's direct children, so the list is built flat and
// the headers' indices collected. Every list is the Activité board's, and
// every row of the month is mounted, so each renders again only when its
// own words change (`ListRow`, G-34).
import type { ActivityYear, Id, Transaction } from "@pocket/shared";
import { memo, type ReactElement } from "react";
import { View } from "react-native";
import type { LocalData } from "@/data/view";
import { sameValue } from "../same-value";
import { Arrive } from "../system/Arrive";
import { DayHeader, MonthHeader, YearHeader } from "./DayHeader";
import {
  activityDay,
  activityRow,
  type DaySection,
  type MonthSection,
  type RowContext,
  type RowText,
} from "./days";
import { highlightRanges } from "./filters";
import { openTransaction } from "./routes";
import { SwipeRow } from "./SwipeRow";

export type ListOptions = {
  closedAt?: string | null;
  closes?: LocalData["closes"];
  monthTitle?: string;
  returned?: { id: string } | null;
  /** How many things are above the list, for its rows' turn to arrive. */
  above?: number;
  ctx: RowContext;
  delivery: LocalData["delivery"];
  /** Search: the words to highlight, and the rows found by their amount. */
  query?: string;
  amountMatches?: Set<Id>;
  /** The line whose operations these are: no menu leads there. */
  hide?: Id;
  /** A search's years, each headed by its total once there are two. */
  years?: readonly ActivityYear[];
  /** Swipe end to start, or TalkBack's _Supprimer_. */
  onDelete: (tx: Transaction, restore: () => void) => void;
};

type ListRowProps = {
  board?: boolean;
  returned?: object | null;
  tx: Transaction;
  text: RowText;
  /** The search's words, "" for none. */
  query: string;
  amountMatch: boolean;
  hide?: Id;
  onDelete: (tx: Transaction, restore: () => void) => void;
};

/**
 * One row. A save gives the screen new data throughout: rendering hundreds
 * of unchanged rows held the JS thread, and Add's closing with it, for over a
 * second on a slow phone (G-34).
 */
const ListRow = memo(
  function ListRow({
    board,
    returned,
    tx,
    text,
    query,
    amountMatch,
    hide,
    onDelete,
  }: ListRowProps) {
    return (
      <SwipeRow
        board={board}
        returned={returned}
        text={text}
        onPress={() => openTransaction(tx.id)}
        highlight={query ? (words) => highlightRanges(words, query) : undefined}
        amountMatch={amountMatch}
        operation={tx.id}
        hide={hide}
        onDelete={(restore) => onDelete(tx, restore)}
      />
    );
  },
  (a, b) =>
    a.board === b.board &&
    a.returned === b.returned &&
    a.query === b.query &&
    a.amountMatch === b.amountMatch &&
    a.hide === b.hide &&
    a.onDelete === b.onDelete &&
    sameValue(a.text, b.text) &&
    sameValue(a.tx, b.tx),
);

/**
 * Appends day headers (their indices to `sticky`) and rows to `items`. A
 * header's key starts with `h-` or `m-`: `useMovingRows` pins it by that,
 * on its way out too.
 */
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
    const header = (
      <DayHeader label={day.label} header={activityDay(day, o.ctx.pending)} />
    );
    // Android pins one scroll child at a time. Pair the first date and its
    // budget month so it doesn't disappear under the first sticky day.
    const top = o.monthTitle && day === days[0];
    items.push(
      <Arrive
        key={top ? `m-${keyPrefix}` : `h-${keyPrefix}${day.key}`}
        index={(o.above ?? 0) + items.length}
      >
        {top ? (
          <View>
            <MonthHeader title={o.monthTitle as string} query={o.query} />
            {header}
          </View>
        ) : (
          header
        )}
      </Arrive>,
    );
    for (const tx of day.transactions) {
      items.push(
        <Arrive key={tx.id} index={(o.above ?? 0) + items.length}>
          <ListRow
            tx={tx}
            board
            returned={o.returned?.id === tx.id ? o.returned : null}
            text={activityRow(tx, o.ctx, o.delivery[tx.id], o.closedAt)}
            query={query}
            amountMatch={o.amountMatches?.has(tx.id) ?? false}
            hide={o.hide}
            onDelete={o.onDelete}
          />
        </Arrive>,
      );
    }
  }
}

/** A closed month's rows keep the same context in search as on the board. */
export function pushMonths(
  items: ReactElement[],
  sticky: number[],
  months: MonthSection[],
  o: ListOptions,
): void {
  let year = 0;
  for (const month of months) {
    const of = Number(month.month.slice(0, 4));
    const total = of === year ? undefined : o.years?.find((y) => y.year === of);
    year = of;
    if (total)
      items.push(
        <Arrive key={`y-${of}`} index={(o.above ?? 0) + items.length}>
          <YearHeader year={of} total={total.total} />
        </Arrive>,
      );
    const close = o.closes?.find(
      (c) => c.month === month.month && !c.reopenedAt,
    );
    pushDays(
      items,
      sticky,
      month.days,
      { ...o, monthTitle: month.title, closedAt: close?.closedAt },
      `${month.month}-`,
    );
  }
}
