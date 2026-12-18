import { CLOSE_COPY, formatMoney } from "@pocket/shared";
import Link from "next/link";
import type { ReactNode } from "react";
import { GROUP_COLOR_CLASSES } from "@/ui/plan/group-style";
import { hatchStyle } from "@/ui/pocket/chart-marks";
import { MoneyInText } from "@/ui/pocket/money-text";
import { HIGHLIGHTED } from "@/ui/pocket/month-parts";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { IconButton } from "@/ui/system/icon-button";
import {
  PlainTooltip,
  TOOLTIP_TRIGGER,
  TOOLTIPS_END,
} from "@/ui/system/tooltip";
import {
  type GroupBar,
  type GroupsReportView,
  MONTHLY_COLUMNS,
  type MonthlyReportView,
  REPORTS_COPY,
  type ReportBar,
  type ReportRow,
  SERIES,
  SERIES_LOOK as SERIES_FILL,
  SERIES_STRIPES,
  type Series,
} from "./reports-view";

const SERIES_LABEL: Record<Series, string> = {
  income: REPORTS_COPY.income,
  spending: REPORTS_COPY.spending,
  saved: REPORTS_COPY.saved,
};

const TIP_LINES = "[&_.pocket-tooltip]:whitespace-pre-line";

/**
 * The pencil mark of a planned bar (08-data-viz § Pencil and ink in charts):
 * the shared pencil hatch, inside the 1.5dp dashed `pocket.pencilLine`
 * outline (the element's border).
 */
const PENCIL_HATCH = hatchStyle("pencil");
const PENCIL_OUTLINE =
  "border-(length:--spacing-stroke-object) border-dashed border-pencil-line";
/** `pocket.over` stripes on `pocket.overTrack`: spending past the plan. */
const OVER_STRIPES = hatchStyle("over");

/** A fraction as a CSS percentage. */
const pct = (fraction: number) => `${(fraction * 100).toFixed(3)}%`;

/**
 * The late-change icon's slot (WX6): the same 18px at the end of every
 * _Reste du mois_ cell and its header, so the figures keep one column
 * whether a month changed after its close or not.
 */
const LATE_SLOT = "inline-flex size-4.5 shrink-0";

/** The legend: three labelled 12px swatches, in the bars' order. */
function Legend() {
  return (
    <ul className="flex flex-wrap gap-4 text-label-medium text-on-surface-variant">
      {SERIES.map((s) => (
        <li key={s} className="inline-flex items-center gap-1">
          <span
            aria-hidden
            className={cx("size-3 rounded-[2px]", SERIES_FILL[s])}
            style={SERIES_STRIPES[s]?.up}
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
          <span className="absolute start-0 -translate-y-1/2 text-body-small num-ink text-on-surface-variant">
            {formatMoney(t, { centsMode: "euro" })}
          </span>
        </div>
      ))}
      <div className="flex h-full items-stretch gap-4 has-[:focus-visible]:[&_a:not(:focus-visible)_.pocket-tooltip]:hidden">
        {view.months.map((m, i) => (
          // Named from its content (the parts hidden, the sentence read): an
          // aria-label would leave the visible month out (WCAG 2.5.3).
          <Link
            key={m.month}
            href={m.href}
            className={cx(
              "state-layer relative flex flex-1 flex-col items-center rounded-small px-1",
              TOOLTIP_TRIGGER,
              TIP_LINES,
              i === view.months.length - 1 && TOOLTIPS_END,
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
                    data-bar={i}
                    className={cx(
                      "absolute inset-x-0 bottom-0 rounded-t-extra-small",
                      SERIES_FILL[b.series],
                    )}
                    style={{
                      ...SERIES_STRIPES[b.series]?.up,
                      height: pct(b.value),
                    }}
                  />
                </span>
              ))}
            </span>
            <span
              aria-hidden
              className="mt-2 flex h-8 flex-col items-center text-body-small text-on-surface-variant"
            >
              {/* The label centred alone; the late-change icon hangs after
                  it (WX6). */}
              <span className="relative">
                <span
                  className={
                    m.current ? cx(HIGHLIGHTED, "text-on-surface") : undefined
                  }
                >
                  {m.label}
                </span>
                {m.changed ? (
                  <Icon
                    name="edit_calendar"
                    size={16}
                    className="absolute start-full top-1/2 ms-0.5 -translate-y-1/2"
                  />
                ) : null}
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
function InlineBars({ bars, index }: { bars: ReportBar[]; index: number }) {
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
            data-bar={index}
            className={cx(
              "absolute inset-y-0 start-0 rounded-full",
              SERIES_FILL[b.series],
            )}
            style={{
              ...SERIES_STRIPES[b.series]?.along,
              width: pct(b.value),
            }}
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
    "inline-flex items-center gap-1 num-ink text-ink whitespace-nowrap";
  return (
    <ul className="flex flex-col medium:hidden">
      {view.rows.map((r, i) => {
        // The answer first, heavier (R1), in the table's order.
        const figures = MONTHLY_COLUMNS.map((c) => ({
          ...c,
          value: r[c.key],
          note: c.key === "leftover" ? r.lateChange : null,
        }));
        return (
          <li
            key={r.monthKey}
            className="flex flex-col gap-2 border-b border-outline-variant/60 py-3"
          >
            <span className="flex items-center justify-between gap-4 max-narrow:flex-wrap max-narrow:gap-y-1">
              <span className="text-body-large text-on-surface">
                {r.month}
                {r.current ? (
                  <span className="ms-2 text-body-small text-on-surface-variant">
                    {REPORTS_COPY.current}
                  </span>
                ) : null}
                {r.partial ? (
                  <span className="block text-body-small text-on-surface-variant">
                    {r.partial}
                  </span>
                ) : null}
              </span>
              <InlineBars index={i} bars={bars.get(r.monthKey) ?? []} />
            </span>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 max-narrow:grid-cols-1">
              {/* Every row the same four slots (WX7): a month without
                  its figure says why, in its month state (reports.md):
                  _en cours_ for this month, _à clôturer_ for a past
                  month waiting for its close. */}
              {figures.map((f) => (
                <div key={f.key} className="flex flex-col">
                  <dt className={label}>{f.label}</dt>
                  {f.value === null ? (
                    <dd className="text-body-small text-on-surface-variant">
                      {r.current ? REPORTS_COPY.current : CLOSE_COPY.toClose}
                    </dd>
                  ) : (
                    <dd className={cx(amount, f.strong ? STRONG : WEAK)}>
                      <CrossFade text={f.value} scope={r.monthKey} quiet />
                      {f.note ? <LateChange note={f.note} /> : null}
                    </dd>
                  )}
                </div>
              ))}
            </dl>
          </li>
        );
      })}
    </ul>
  );
}

/** _Épargné_ and _Reste du mois_: `amount.body` at weight 600 (R1). */
const STRONG = "text-amount-body font-semibold";
/** _Entrées_ and _Dépenses_: the usual weight. */
const WEAK = "text-amount-small";

/** A month's figure in the table: _Reste du mois_ carries its late change. */
function MonthlyCell({
  row,
  column,
}: {
  row: ReportRow;
  column: (typeof MONTHLY_COLUMNS)[number];
}) {
  const value = row[column.key];
  return (
    <td
      className={cx(
        "px-1 py-2 expanded:px-2 text-end num-ink text-ink whitespace-nowrap",
        column.strong ? STRONG : WEAK,
      )}
    >
      {column.key === "leftover" ? (
        <span className="inline-flex items-center gap-1">
          <CrossFade text={value ?? ""} scope={row.monthKey} quiet />
          <span data-late-slot="" className={LATE_SLOT}>
            {row.lateChange ? <LateChange note={row.lateChange} /> : null}
          </span>
        </span>
      ) : (
        <CrossFade text={value ?? ""} scope={row.monthKey} quiet />
      )}
    </td>
  );
}

/**
 * Report 1's table: medium and up, under the chart, the accessible source.
 * At medium's narrowest (600px) the heavier first two columns (R1) leave
 * the cells 4px of padding a side, so the table still fits whole.
 */
function MonthlyTable({ view }: { view: MonthlyReportView }) {
  const head =
    "px-1 py-2 expanded:px-2 text-end text-label-large font-medium text-on-surface-variant";
  return (
    <div className="hidden medium:block">
      <table className="w-full border-collapse text-body-medium">
        <caption className="sr-only">{REPORTS_COPY.monthly}</caption>
        <thead>
          <tr className="border-b border-outline-variant">
            <th
              scope="col"
              className={cx(
                head,
                "sticky start-0 z-(--z-raised) bg-surface text-start",
              )}
            >
              {REPORTS_COPY.month}
            </th>
            {MONTHLY_COLUMNS.map((c) => (
              <th key={c.key} scope="col" className={head}>
                {c.key === "leftover" ? (
                  <span className="inline-flex items-center gap-1">
                    {c.label}
                    <span aria-hidden data-late-slot="" className={LATE_SLOT} />
                  </span>
                ) : (
                  c.label
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {view.rows.map((r) => (
            <tr key={r.monthKey} className="border-b border-outline-variant/60">
              <th
                scope="row"
                className="sticky start-0 z-(--z-raised) bg-surface px-1 py-2 expanded:px-2 text-start font-normal text-on-surface"
              >
                {r.month}
                {r.current ? (
                  <span className="ms-2 text-body-small text-on-surface-variant">
                    {REPORTS_COPY.current}
                  </span>
                ) : null}
                {r.partial ? (
                  <span className="block text-body-small text-on-surface-variant">
                    {r.partial}
                  </span>
                ) : null}
              </th>
              {MONTHLY_COLUMNS.map((c) => (
                <MonthlyCell key={c.key} row={r} column={c} />
              ))}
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

function GroupBarRow({ bar, index }: { bar: GroupBar; index: number }) {
  const accent =
    bar.kind === "unplanned"
      ? "bg-on-unplanned"
      : bar.color
        ? GROUP_COLOR_CLASSES[bar.color].accent
        : "bg-secondary";
  // One moving endpoint for actual spending. Constrain the solid part
  // to the plan and pin the hatch to the tick. Opposing insets clamp
  // empty segments to zero, including mid-transition and on reversal.
  const actual = Math.max(0, bar.fill + bar.overWidth);
  const end = pct(1 - actual);
  const plan = bar.kind === "unplanned" ? 1 : (bar.tick ?? 0);
  return (
    <li>
      {/* Named from its content (the parts hidden, the sentence read): an
          aria-label would leave the visible figures out (WCAG 2.5.3). */}
      <Link
        href={bar.href}
        className="state-layer -mx-2 grid grid-cols-[8rem_1fr] max-narrow:grid-cols-1 items-center gap-x-4 gap-y-1 rounded-small px-2 py-2 expanded:grid-cols-[10rem_1fr_14rem]"
      >
        {/* Expanded: the figures' column has one width on every row, so
            the bars share one track (and the scale) whatever the text;
            below, the figures go under the bar. */}
        <span className="sr-only">{bar.spoken}</span>
        <span
          aria-hidden
          className="truncate text-body-medium text-on-surface max-compact-small:whitespace-normal"
        >
          {bar.name}
        </span>
        <span aria-hidden className="relative block h-3">
          <span
            data-bar=""
            className="absolute inset-y-0 rounded-e-full bg-over-track"
            style={{
              insetInlineStart: pct(actual),
              insetInlineEnd: pct(1 - (bar.tick ?? 0)),
            }}
          />
          <span
            data-bar={index}
            className={cx(
              "absolute inset-y-0 start-0 rounded-s-full",
              bar.overWidth === 0 && "rounded-e-full",
              accent,
            )}
            style={{ insetInlineEnd: end, maxWidth: pct(plan) }}
          />
          <span
            data-bar={index}
            className="absolute inset-y-0 rounded-e-full bg-over-track"
            style={{
              ...OVER_STRIPES,
              insetInlineStart: pct(plan),
              insetInlineEnd: end,
            }}
          />
          {bar.tick !== null ? (
            <span
              data-bar=""
              className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-on-surface rtl:translate-x-1/2"
              style={{ insetInlineStart: pct(bar.tick) }}
            />
          ) : null}
        </span>
        <span
          aria-hidden
          className="col-start-2 max-narrow:col-start-1 inline-flex flex-wrap items-center gap-x-2 text-body-medium expanded:col-start-3"
        >
          <span className="text-amount-small num-ink text-ink">
            <CrossFade text={bar.real} scope={bar.href} quiet />
          </span>
          {bar.planned !== null ? (
            <span className="text-on-surface-variant">
              sur{" "}
              <span className="text-amount-small font-(--pencil-amount-small-font-weight) num-pencil text-pencil">
                <CrossFade text={bar.planned} scope={bar.href} quiet />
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
              <MoneyInText text={bar.over} />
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
  partial = null,
}: {
  view: GroupsReportView;
  month: { label: string; prev: string | null; next: string | null };
  /** _depuis le 15 décembre_: the first month, started from its balances. */
  partial?: string | null;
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
          <span
            data-report-label=""
            className="min-w-28 max-narrow:min-w-0 text-center text-title-small text-on-surface"
          >
            <CrossFade text={month.label} scope="report" quiet align="center" />
            {partial ? (
              <span className="block text-body-small text-on-surface-variant">
                {partial}
              </span>
            ) : null}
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
        {view.bars.map((bar, i) => (
          <GroupBarRow key={bar.key} bar={bar} index={i} />
        ))}
      </ul>
      <p className="text-body-medium text-on-surface">
        <span className="me-2 text-title-small">{REPORTS_COPY.total}</span>
        <MoneyInText text={view.total} />
      </p>
    </section>
  );
}
