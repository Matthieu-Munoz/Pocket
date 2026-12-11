import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { GROUP_COLOR_CLASSES } from "@/ui/plan/group-style";
import { HIGHLIGHTED } from "@/ui/pocket/month-parts";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import {
  PlainTooltip,
  TOOLTIP_TRIGGER,
  TOOLTIPS_END,
} from "@/ui/system/tooltip";
import {
  OVER_STRIPES,
  PENCIL_HATCH,
  PENCIL_OUTLINE,
  pct,
} from "../ahead/pencil";
import {
  type GroupBar,
  type GroupsReportView,
  type MonthlyReportView,
  REPORTS_COPY,
  type ReportBar,
  SERIES,
  type Series,
} from "./reports-view";

/** 08-data-viz § Series colors: Entrées primary, Dépenses secondary, Épargné Mimosa accent. */
const SERIES_FILL: Record<Series, string> = {
  income: "bg-primary",
  spending: "bg-secondary",
  saved: "bg-group-mimosa-accent",
};

const SERIES_LABEL: Record<Series, string> = {
  income: REPORTS_COPY.income,
  spending: REPORTS_COPY.spending,
  saved: REPORTS_COPY.saved,
};

const TIP_LINES = "[&_.pocket-tooltip]:whitespace-pre-line";

/** Grows from zero once (@starting-style); reduced motion: none. */
const GROW =
  "motion-safe:transition-transform motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default";

/** The legend: three labelled 12px swatches, in the bars' order. */
function Legend() {
  return (
    <ul className="flex flex-wrap gap-4 text-label-medium text-on-surface-variant">
      {SERIES.map((s) => (
        <li key={s} className="inline-flex items-center gap-1">
          <span
            aria-hidden
            className={cx("size-3 rounded-[2px]", SERIES_FILL[s])}
          />
          {SERIES_LABEL[s]}
        </li>
      ))}
    </ul>
  );
}

/**
 * Report 1's chart (medium and up): grouped vertical bars, closed months
 * solid, the current month real-so-far inside its dashed, hatched plan.
 * Each month is a link in the tab order (to report 2 on it), named with its
 * figures; its tooltip shows on hover and focus.
 */
function MonthlyChart({ view }: { view: MonthlyReportView }) {
  return (
    <figure className="relative hidden h-60 ps-12 medium:block">
      <figcaption className="sr-only">{view.summary}</figcaption>
      <span
        aria-hidden
        className="absolute -top-6 start-0 text-body-small text-on-surface-variant"
      >
        {REPORTS_COPY.axis}
      </span>
      {view.ticks.map((t) => (
        <div
          key={t}
          aria-hidden
          className={cx(
            "absolute inset-x-0 ps-12",
            t === 0
              ? "border-t border-outline"
              : "border-t border-outline-variant/60",
          )}
          style={{
            bottom: `calc(2.5rem + (100% - 2.5rem) * ${view.max ? t / view.max : 0})`,
          }}
        >
          <span className="absolute start-0 -translate-y-1/2 text-body-small text-on-surface-variant">
            {Math.round(t / 100).toLocaleString("fr-FR")}
          </span>
        </div>
      ))}
      <div className="flex h-full items-stretch gap-4">
        {view.months.map((m, i) => (
          // Named from its content (the parts hidden, the sentence read): an
          // aria-label would leave the visible month out (WCAG 2.5.3).
          <Link
            key={m.month}
            href={m.href}
            className={cx(
              "state-layer relative flex flex-col items-center rounded-small px-1",
              TOOLTIP_TRIGGER,
              TIP_LINES,
            )}
          >
            <span className="sr-only">{m.spoken}</span>
            <span aria-hidden className="flex flex-1 items-end gap-0.5">
              {m.bars.map((b) => (
                <span key={b.series} className="relative h-full w-3">
                  {b.planned !== null ? (
                    <span
                      aria-hidden
                      className={cx(
                        "absolute inset-x-0 bottom-0 rounded-t-extra-small",
                        PENCIL_OUTLINE,
                      )}
                      style={{ ...PENCIL_HATCH, height: pct(b.planned) }}
                    />
                  ) : null}
                  <span
                    aria-hidden
                    className={cx(
                      "absolute inset-x-0 bottom-0 origin-bottom rounded-t-extra-small motion-safe:starting:scale-y-0",
                      GROW,
                      SERIES_FILL[b.series],
                    )}
                    style={
                      {
                        height: pct(b.value),
                        transitionDelay: `${i * 20}ms`,
                      } as CSSProperties
                    }
                  />
                </span>
              ))}
            </span>
            <span
              aria-hidden
              className="mt-2 flex h-8 flex-col items-center text-body-small text-on-surface-variant"
            >
              <span className="inline-flex items-center gap-0.5">
                <span
                  className={
                    m.current ? cx(HIGHLIGHTED, "text-on-surface") : undefined
                  }
                >
                  {m.label}
                </span>
                {m.changed ? <Icon name="edit_calendar" size={16} /> : null}
              </span>
              {m.current ? <span>{REPORTS_COPY.current}</span> : null}
            </span>
            <PlainTooltip label={m.tooltip.join("\n")} />
          </Link>
        ))}
      </div>
    </figure>
  );
}

/**
 * Compact only (the chart is hidden there): a small inline bar per row,
 * the three series as thin horizontal bars on the chart's scale, the
 * current month's plan as the dashed, hatched outline. The row's figures
 * are written out beside it, so it is hidden from screen readers.
 */
function InlineBars({ bars }: { bars: ReportBar[] }) {
  return (
    <span aria-hidden className="flex w-24 shrink-0 flex-col gap-0.5">
      {bars.map((b) => (
        <span key={b.series} className="relative block h-1">
          {b.planned !== null ? (
            <span
              className="absolute inset-y-0 start-0 rounded-full border border-dashed border-pencil-line"
              style={{ ...PENCIL_HATCH, width: pct(b.planned) }}
            />
          ) : null}
          <span
            className={cx(
              "absolute inset-y-0 start-0 rounded-full",
              SERIES_FILL[b.series],
            )}
            style={{ width: pct(b.value) }}
          />
        </span>
      ))}
    </span>
  );
}

/** _Modifié après clôture : −12 €_: the icon, its tooltip and the spoken note. */
function LateChange({ note }: { note: string }) {
  return (
    <span
      className={cx(
        "relative inline-flex text-on-surface-variant",
        TOOLTIP_TRIGGER,
      )}
    >
      <Icon name="edit_calendar" size={18} />
      <span className="sr-only">{note}</span>
      <PlainTooltip label={note} placement="aboveEnd" />
    </span>
  );
}

/**
 * Compact: report 1 is one row per month (reports.md, Compact), the month
 * and its small inline bars, then the four figures two by two under their
 * labels, so a row fits 375px without scrolling sideways.
 */
function MonthlyRows({ view }: { view: MonthlyReportView }) {
  const bars = new Map(view.months.map((m) => [m.month, m.bars]));
  const label = "text-label-medium text-on-surface-variant";
  const amount =
    "inline-flex items-center gap-1 text-amount-small num-ink text-ink whitespace-nowrap";
  return (
    <ul className="flex flex-col medium:hidden">
      {view.rows.map((r) => {
        const figures = [
          [REPORTS_COPY.income, r.income, null],
          [REPORTS_COPY.spending, r.spending, null],
          [REPORTS_COPY.saved, r.saved, null],
          [REPORTS_COPY.leftover, r.leftover, r.lateChange],
        ] as const;
        return (
          <li
            key={r.monthKey}
            className="flex flex-col gap-2 border-b border-outline-variant/60 py-3"
          >
            <span className="flex items-center justify-between gap-4">
              <span className="text-body-large text-on-surface">
                {r.month}
                {r.current ? (
                  <span className="ms-2 text-body-small text-on-surface-variant">
                    {REPORTS_COPY.current}
                  </span>
                ) : null}
              </span>
              <InlineBars bars={bars.get(r.monthKey) ?? []} />
            </span>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
              {figures.map(([name, value, note]) =>
                value === null ? null : (
                  <div key={name} className="flex flex-col">
                    <dt className={label}>{name}</dt>
                    <dd className={amount}>
                      {value}
                      {note ? <LateChange note={note} /> : null}
                    </dd>
                  </div>
                ),
              )}
            </dl>
          </li>
        );
      })}
    </ul>
  );
}

/** Report 1's table: medium and up, under the chart, the accessible source. */
function MonthlyTable({ view }: { view: MonthlyReportView }) {
  const head =
    "px-2 py-2 text-end text-label-large font-medium text-on-surface-variant";
  const cellCls =
    "px-2 py-2 text-end text-amount-small num-ink text-ink whitespace-nowrap";
  return (
    <div className="hidden medium:block">
      <table className="w-full border-collapse text-body-medium">
        <caption className="sr-only">{REPORTS_COPY.monthly}</caption>
        <thead>
          <tr className="border-b border-outline-variant">
            <th
              scope="col"
              className={cx(head, "sticky start-0 z-10 bg-surface text-start")}
            >
              {REPORTS_COPY.month}
            </th>
            <th scope="col" className={head}>
              {REPORTS_COPY.income}
            </th>
            <th scope="col" className={head}>
              {REPORTS_COPY.spending}
            </th>
            <th scope="col" className={head}>
              {REPORTS_COPY.saved}
            </th>
            <th scope="col" className={head}>
              {REPORTS_COPY.leftover}
            </th>
          </tr>
        </thead>
        <tbody>
          {view.rows.map((r) => (
            <tr key={r.monthKey} className="border-b border-outline-variant/60">
              <th
                scope="row"
                className="sticky start-0 z-10 bg-surface px-2 py-2 text-start font-normal text-on-surface"
              >
                {r.month}
                {r.current ? (
                  <span className="ms-2 text-body-small text-on-surface-variant">
                    {REPORTS_COPY.current}
                  </span>
                ) : null}
              </th>
              <td className={cellCls}>{r.income}</td>
              <td className={cellCls}>{r.spending}</td>
              <td className={cellCls}>{r.saved}</td>
              <td className={cellCls}>
                <span className="inline-flex items-center gap-1">
                  {r.leftover ?? ""}
                  {r.lateChange ? <LateChange note={r.lateChange} /> : null}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Report 1, with its title, legend and range. */
export function MonthlyReport({
  view,
  range,
}: {
  view: MonthlyReportView;
  range: ReactNode;
}) {
  return (
    <section aria-labelledby="report-monthly" className="flex flex-col gap-4">
      <h2 id="report-monthly" className="text-title-medium text-on-surface">
        {REPORTS_COPY.monthly}
      </h2>
      {view.empty ? (
        <p className="text-body-medium text-on-surface-variant">
          {REPORTS_COPY.empty}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className="hidden medium:block">
              <Legend />
            </span>
            {range}
          </div>
          <MonthlyChart view={view} />
          <MonthlyRows view={view} />
          <MonthlyTable view={view} />
        </>
      )}
    </section>
  );
}

function GroupBarRow({ bar }: { bar: GroupBar }) {
  const accent =
    bar.kind === "unplanned"
      ? "bg-on-unplanned"
      : bar.color
        ? GROUP_COLOR_CLASSES[bar.color].accent
        : "bg-secondary";
  const unused =
    bar.tick !== null && bar.tick > bar.fill + bar.overWidth
      ? bar.tick - bar.fill
      : 0;
  return (
    <li>
      {/* Named from its content (the parts hidden, the sentence read): an
          aria-label would leave the visible figures out (WCAG 2.5.3). */}
      <Link
        href={bar.href}
        className="state-layer grid grid-cols-[8rem_1fr] items-center gap-x-4 gap-y-1 rounded-small px-2 py-2 expanded:grid-cols-[10rem_1fr_14rem]"
      >
        {/* Expanded: the figures' column has one width on every row, so
            the bars share one track (and the scale) whatever the text;
            below, the figures go under the bar. */}
        <span className="sr-only">{bar.spoken}</span>
        <span aria-hidden className="truncate text-body-medium text-on-surface">
          {bar.name}
        </span>
        <span aria-hidden className="relative block h-3">
          {unused > 0 ? (
            <span
              className="absolute inset-y-0 rounded-e-full bg-over-track"
              style={{ insetInlineStart: pct(bar.fill), width: pct(unused) }}
            />
          ) : null}
          {bar.fill > 0 ? (
            <span
              className={cx(
                "absolute inset-y-0 start-0 origin-left rounded-s-full motion-safe:starting:scale-x-0 rtl:origin-right",
                bar.overWidth === 0 && "rounded-e-full",
                GROW,
                accent,
              )}
              style={{ width: pct(bar.fill) }}
            />
          ) : null}
          {bar.overWidth > 0 ? (
            <span
              className="absolute inset-y-0 rounded-e-full bg-over-track"
              style={{
                ...OVER_STRIPES,
                insetInlineStart: pct(bar.fill),
                width: pct(bar.overWidth),
              }}
            />
          ) : null}
          {bar.tick !== null ? (
            <span
              className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-on-surface rtl:translate-x-1/2"
              style={{ insetInlineStart: pct(bar.tick) }}
            />
          ) : null}
        </span>
        <span
          aria-hidden
          className="col-start-2 inline-flex flex-wrap items-center gap-x-2 text-body-medium expanded:col-start-3"
        >
          <span className="text-amount-small num-ink text-ink">{bar.real}</span>
          {bar.planned !== null ? (
            <span className="text-on-surface-variant">
              sur{" "}
              <span className="text-amount-small font-(--pencil-amount-small-font-weight) num-pencil text-pencil">
                {bar.planned}
              </span>
            </span>
          ) : null}
          {bar.changed ? (
            <Icon
              name="edit_calendar"
              size={18}
              className="text-on-surface-variant"
            />
          ) : null}
          {bar.over ? (
            <span className="w-full text-body-small text-on-surface-variant">
              {bar.over}
            </span>
          ) : null}
        </span>
      </Link>
    </li>
  );
}

/** Report 2: one month's spending by group, with its month switcher. */
export function GroupsReport({
  view,
  month,
}: {
  view: GroupsReportView;
  month: { label: string; prev: string | null; next: string | null };
}) {
  return (
    <section
      id="groups"
      aria-labelledby="report-groups"
      className="flex scroll-mt-24 flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h2 id="report-groups" className="text-title-medium text-on-surface">
          {REPORTS_COPY.groups}
        </h2>
        {/* At the row's end edge: the buttons' tooltips open end-aligned,
            so _Mois suivant_'s never widens the page (600 px). */}
        <div className={cx("inline-flex items-center gap-1", TOOLTIPS_END)}>
          <IconButton
            icon="chevron_left"
            label="Mois précédent"
            href={month.prev ?? undefined}
            disabled={month.prev === null}
          />
          <span className="min-w-28 text-center text-title-small text-on-surface">
            {month.label}
          </span>
          <IconButton
            icon="chevron_right"
            label="Mois suivant"
            href={month.next ?? undefined}
            disabled={month.next === null}
          />
        </div>
      </div>
      <ul className="flex flex-col">
        {view.bars.map((bar) => (
          <GroupBarRow key={bar.key} bar={bar} />
        ))}
      </ul>
      <p className="text-body-medium text-on-surface">
        <span className="me-2 text-title-small">{REPORTS_COPY.total}</span>
        {view.total}
      </p>
    </section>
  );
}
