"use client";
import {
  formatDayMonth,
  formatMoney,
  type Id,
  type SubscriptionRow,
} from "@pocket/shared";
import Link from "next/link";
import { Spoken } from "@/ui/objects/spoken";

/** Both the Plan pane and direct route show what the next debit costs. */
export function SubscriptionPayment({
  row,
  onOpen,
}: {
  row: SubscriptionRow;
  onOpen?: (id: Id) => void;
}) {
  const next = row.next;
  const amount = next ? formatMoney(next.amount) : row.amount;
  const date = next ? formatDayMonth(next.date) : "—";
  const label = [
    row.name,
    next ? date : "Sans prochain paiement",
    amount,
    row.summary,
  ].join(", ");
  const content = (
    <Spoken name={label}>
      <time dateTime={next?.date} className="text-object-detail text-pencil">
        {date}
      </time>
      <span className="min-w-0 wrap-anywhere">
        {row.name}
        {row.unit !== "par mois" ? (
          <small className="block text-object-detail text-pencil">
            {row.unit}
          </small>
        ) : null}
      </span>
      <b className="num-pencil font-[550]">{amount}</b>
    </Spoken>
  );
  const style =
    "relative state-layer grid min-h-12 w-full grid-cols-[clamp(3rem,15vw,4.375rem)_minmax(0,1fr)_auto] items-center gap-2 rounded-small py-1 text-start leading-5";
  return (
    <li>
      {onOpen ? (
        <button
          type="button"
          className={style}
          onClick={() => onOpen(row.lineId)}
        >
          {content}
        </button>
      ) : (
        <Link
          href={`/plan?line=${row.lineId}&source=subscriptions`}
          className={style}
        >
          {content}
        </Link>
      )}
    </li>
  );
}
