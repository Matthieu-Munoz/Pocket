"use client";
import {
  capitalize,
  formatMoney,
  formatMonth,
  type Id,
  type IsoDate,
  type LineOverride,
  type MonthKey,
  monthName,
  type PlanBoard,
  parseMonthKey,
  SUBSCRIPTIONS_COPY,
  type SubscriptionsBundle,
  subscriptionRows,
} from "@pocket/shared";
import Link from "next/link";
import { useState } from "react";
import { SubscriptionPayment } from "@/ui/subscriptions/subscription-row";
import { Icon } from "@/ui/system/icon";
import { MarginFigure } from "./plan-pocket";

export function PlanMonths({
  month,
  board,
  empty,
  onMonth,
  onOpen,
  onSubscriptions,
  onArchives,
  compact,
}: {
  month: MonthKey;
  board: PlanBoard;
  empty: boolean;
  onMonth: (m: MonthKey) => void;
  onOpen: (id: Id) => void;
  onSubscriptions: () => void;
  onArchives: () => void;
  compact: boolean;
}) {
  const [active, read] = useState<MonthKey | null>(null);
  const point = board.months.find((item) => item.month === active);
  const [all, seeAll] = useState(false);
  const changes = all ? board.changes : board.changes.slice(0, 8);
  return (
    <>
      <section className="mt-5.5 large:mt-0">
        <h2 className="plan-heading mb-1 flex min-h-10 items-center large:min-h-12 large:text-[1.5rem]">
          <Link
            href={`/ahead?month=${month}`}
            className="inline-flex min-h-11 items-center gap-1"
            aria-label="Mois après mois. Ouvrir À venir"
          >
            Mois après mois
            <Icon name="chevron_right" size={20} className="large:hidden" />
          </Link>
        </h2>
        {empty ? (
          <p className="text-pencil">
            Ils apparaîtront avec ta première ligne.
          </p>
        ) : (
          <>
            <p className="text-[0.9375rem]/[1.375rem] text-pencil">
              {point
                ? capitalize(formatMonth(point.month, "long")) +
                  " · " +
                  formatMoney(point.margin)
                : board.caption}
            </p>
            <fieldset
              aria-label="Marge prévue, mois par mois"
              className="-mx-0.75 mt-2.5 grid grid-cols-13"
            >
              {board.months.map((p) => (
                <button
                  type="button"
                  key={p.month}
                  aria-current={p.month === month || undefined}
                  aria-label={p.spoken}
                  className="plan-month flex flex-col items-center gap-1 rounded-small px-0.75 text-[0.8125rem]/[1.125rem] text-pencil aria-current:font-semibold aria-current:text-on-surface"
                  onPointerEnter={(e) => {
                    if (e.pointerType === "mouse") read(p.month);
                  }}
                  onPointerLeave={() => read(null)}
                  onFocus={(e) => {
                    if (e.currentTarget.matches(":focus-visible"))
                      read(p.month);
                  }}
                  onBlur={() => read(null)}
                  onClick={() => onMonth(p.month)}
                >
                  <span className="flex h-18 w-full items-end large:h-28">
                    <span
                      data-short={p.margin < 0 || undefined}
                      style={{
                        height:
                          p.margin < 0
                            ? "100%"
                            : `${Math.max(3, 100 * p.ratio)}%`,
                      }}
                    />
                  </span>
                  {p.label}
                </button>
              ))}
            </fieldset>
            {changes.length ? (
              <>
                <h3 className="mt-5 mb-1 text-[1rem] font-semibold">
                  Ce qui change
                </h3>
                <ul className="divide-y divide-divider">
                  {changes.map(
                    ({ month: when, line, hint, amountLabel }, index) => (
                      <li key={[when, line.id, hint].join("-")}>
                        <button
                          type="button"
                          className="plan-change"
                          onClick={() => onOpen(line.id)}
                        >
                          <time dateTime={when}>
                            <span className="sr-only">
                              {formatMonth(when, "long")}
                            </span>
                            <span aria-hidden>
                              {changes[index - 1]?.month === when
                                ? ""
                                : monthName(parseMonthKey(when)[1], "short")}
                            </span>
                          </time>
                          <span>
                            {line.name}
                            {hint ? <small>{hint}</small> : null}
                          </span>
                          <b className="num-pencil">{amountLabel}</b>
                        </button>
                      </li>
                    ),
                  )}
                </ul>
                {board.changes.length > 8 ? (
                  <button
                    type="button"
                    aria-expanded={all}
                    className="min-h-11 font-medium text-primary"
                    onClick={() => seeAll(!all)}
                  >
                    {all ? "Voir moins" : "Tout voir"}
                  </button>
                ) : null}
              </>
            ) : null}
          </>
        )}
      </section>
      <div className="mt-3.5 border-t border-divider pt-1.5">
        <button
          type="button"
          className="plan-link large:hidden"
          onClick={onSubscriptions}
        >
          <Icon name="autorenew" size={20} />
          Abonnements
          <Icon name="chevron_right" size={20} />
        </button>
        <button type="button" className="plan-link" onClick={onArchives}>
          <Icon name="archive" size={20} />
          Lignes archivées
          <Icon name="chevron_right" size={20} />
        </button>
        {compact ? (
          <Link className="plan-link" href="/reports">
            <Icon name="bar_chart" size={20} />
            Rapports
            <Icon name="chevron_right" size={20} />
          </Link>
        ) : null}
      </div>
    </>
  );
}

export function SubscriptionList({
  bundle,
  today,
  overrides,
  onOpen,
}: {
  bundle: SubscriptionsBundle;
  today: IsoDate;
  overrides: LineOverride[];
  onOpen: (line: Id) => void;
}) {
  const rows =
    bundle.kind === "list"
      ? subscriptionRows(bundle.response.lines, bundle.month, {
          ...bundle.calendar,
          overrides,
          current: bundle.month,
          today,
        })
      : [];
  if (bundle.kind === "none" || !rows.length)
    return <p className="mt-4 text-pencil">{SUBSCRIPTIONS_COPY.emptyBody}</p>;
  return (
    <div className="@container">
      <MarginFigure amount={bundle.response.monthly} />
      <p className="text-pencil">
        par mois en moyenne, {formatMoney(bundle.response.yearly)} par an
      </p>
      <h3 className="mt-5 mb-1 font-semibold">Prochains paiements</h3>
      <ul className="divide-y divide-divider">
        {rows.map((row) => (
          <SubscriptionPayment key={row.lineId} row={row} onOpen={onOpen} />
        ))}
      </ul>
    </div>
  );
}
