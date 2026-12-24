"use client";
import {
  capitalize,
  formatMoney,
  formatMonth,
  type Id,
  type MonthKey,
  monthName,
  PLAN_CHANGES_SHOWN,
  type PlanBoard,
  parseMonthKey,
} from "@pocket/shared";
import Link from "next/link";
import { useId, useState } from "react";
import { BarFill } from "@/ui/system/bar-fill";
import { DisclosurePanel } from "@/ui/system/disclosure";
import { Icon } from "@/ui/system/icon";

export function PlanMonths({
  month,
  board,
  empty,
  onMonth,
  onOpen,
  archivesHref,
  compact,
}: {
  month: MonthKey;
  board: PlanBoard;
  empty: boolean;
  onMonth: (m: MonthKey) => void;
  /** A change's line, on the month it changes. */
  onOpen: (id: Id, month: MonthKey) => void;
  archivesHref: string;
  compact: boolean;
}) {
  const [active, read] = useState<MonthKey | null>(null);
  const point = board.months.find((item) => item.month === active);
  const [all, seeAll] = useState(false);
  const { changes } = board;
  const rest = useId();
  const row = (
    { month: when, line, hint, amountLabel }: (typeof changes)[number],
    index: number,
  ) => (
    <li key={[when, line.id, hint].join("-")} data-row="">
      <button
        type="button"
        className="plan-change"
        onClick={() => onOpen(line.id, when)}
      >
        <time dateTime={when}>
          <span className="sr-only">{formatMonth(when, "long")}</span>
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
        <b className="num-pencil text-pencil">{amountLabel}</b>
      </button>
    </li>
  );
  return (
    <>
      <section className="mt-5.5 large:mt-0">
        <h2 className="plan-heading mb-1 flex min-h-10 items-center large:min-h-12 large:text-headline-small">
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
            <p className="text-object-label-loose text-pencil">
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
                  className="plan-month flex flex-col items-center gap-1 rounded-small px-0.75 text-object-caption-loose text-pencil aria-current:font-semibold aria-current:text-on-surface"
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
                    <BarFill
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
                <h3 className="mt-5 mb-1 text-object-pane-subhead">
                  Ce qui change
                </h3>
                <ul className="divide-y divide-rule">
                  {changes.slice(0, PLAN_CHANGES_SHOWN).map(row)}
                </ul>
                {changes.length > PLAN_CHANGES_SHOWN ? (
                  <DisclosurePanel id={rest} open={all}>
                    <ul className="divide-y divide-rule border-t border-rule">
                      {changes
                        .slice(PLAN_CHANGES_SHOWN)
                        .map((change, i) =>
                          row(change, PLAN_CHANGES_SHOWN + i),
                        )}
                    </ul>
                  </DisclosurePanel>
                ) : null}
                {changes.length > PLAN_CHANGES_SHOWN ? (
                  <button
                    type="button"
                    aria-expanded={all}
                    aria-controls={rest}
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
        <Link href="/subscriptions" className="plan-link medium:hidden">
          <Icon name="autorenew" size={20} />
          Abonnements
          <Icon name="chevron_right" size={20} />
        </Link>
        <Link href={archivesHref} className="plan-link">
          <Icon name="inventory_2" size={20} />
          Lignes archivées
          <Icon name="chevron_right" size={20} />
        </Link>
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
