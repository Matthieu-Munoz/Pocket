"use client";
import {
  type ReportBar as Bar,
  REPORTS_COPY as C,
  type GroupColor,
  type MonthKey,
  type RapportsView,
} from "@pocket/shared";
import Link from "next/link";
import { type CSSProperties, type ReactNode, useId } from "react";
import { linesActivityHref } from "@/ui/activity/links";
import { groupVars, iconOf, levelFill, percent } from "@/ui/objects/look";
import { Spoken } from "@/ui/objects/spoken";
import { MoneyInText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { useBarHold } from "@/ui/system/use-bar-hold";
import "./reports.css";
import {
  type BarLineRow,
  barLineRows,
  barRows,
  footText,
  lateText,
  linesHref,
  monthWord,
  type ReportsData,
  unplannedHref,
  whereTitle,
} from "./reports-view";

/** A section's title (the locks' `.shd h4`). */
export const HEADING = "text-object-section-title text-on-surface";

/** _Hors plan_'s grey and _Restes du mois_' yellow, as a group's colours. */
const NEUTRAL = {
  "--fill": "color-mix(in srgb, var(--color-pencil-line) 50%, transparent)",
  "--track": "var(--color-surface-container-high)",
} as CSSProperties;
const LEFTOVER = { "--fill": "var(--color-hero-swipe)" } as CSSProperties;
const looks = (color: GroupColor | null) =>
  color ? groupVars(color) : NEUTRAL;

/** A section's head: its title, and _par mois_ at its end over several months. */
export function SectionHead({
  title,
  perMonth,
}: {
  title: string;
  perMonth: boolean;
}) {
  return (
    <header className="report-heading">
      <h2
        className={cx(
          HEADING,
          "whitespace-nowrap max-narrow:whitespace-normal",
        )}
      >
        <MoneyInText text={title} />
      </h2>
      {perMonth ? <span className="report-frequency">{C.perMonth}</span> : null}
    </header>
  );
}

/**
 * One of the lock's bars (Home's, `reports.detail.choose-a-group-bar-or-hors-plan`):
 * the colour's length is the amount, the amount at its end in ink; the
 * whole bar is a button that opens `children` in place under it.
 */
export function ReportBar({
  name,
  small,
  icon,
  color,
  level,
  amount,
  label,
  open,
  still,
  onToggle,
  barKey,
  children,
}: {
  name: string;
  small?: string | null;
  icon?: string;
  color: GroupColor | null;
  level: number;
  amount: string;
  label?: string;
  open: boolean;
  /** Its panel closes at once (useBarHold). */
  still?: boolean;
  onToggle: () => void;
  barKey: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <li data-report-bar={barKey} data-bar={barKey}>
      <div
        style={looks(color)}
        className={cx(
          "rounded-medium transition-colors duration-(--duration-effects-default) ease-(--easing-effects-default)",
          open && "bg-slip",
        )}
      >
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          data-track=""
          className="obj-bar report-bar"
          onClick={onToggle}
        >
          <Said name={label}>
            <span
              data-level={barKey}
              className="obj-level m-bar-plan"
              {...levelFill(level)}
            />
            {icon ? (
              <Icon name={iconOf(icon)} className="[--icon-size:1.375rem]!" />
            ) : null}
            <span className="report-bar-label">
              <span className="report-bar-title">{name}</span>
              {small ? (
                <small className="text-object-caption text-pencil">
                  <MoneyInText text={small} />
                </small>
              ) : null}
            </span>
            <span className="report-bar-total">{amount}</span>
          </Said>
        </button>
        {/* DisclosurePanel's own markup: the page's first load has no room
            for its module. */}
        <div
          id={id}
          className="obj-panel"
          data-open={open || undefined}
          data-still={still || undefined}
          inert={!open}
        >
          <div>
            <div className="px-3 pt-2 pb-4">{children}</div>
          </div>
        </div>
      </div>
    </li>
  );
}

/** A bar's name given (_Hors plan, 484 € par mois_), else its own words. */
function Said({ name, children }: { name?: string; children: ReactNode }) {
  return name ? <Spoken name={name}>{children}</Spoken> : children;
}

/**
 * What a row of an opened bar says, led to where its figure comes from: the
 * same look, a link when it has somewhere to go. Not prefetched: a bar's
 * rows are in the page while it is shut.
 */
export function Row({
  href,
  className,
  children,
}: {
  href: string | null;
  className: string;
  children: ReactNode;
}) {
  return href ? (
    <Link
      href={href}
      prefetch={false}
      className={cx("state-layer focus-inset rounded-small", className)}
    >
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  );
}

/** Each line of an opened bar, its months as small columns (À venir's strip). */
// At 200 % zoom (max-narrow) a line's name and amount share the row and its
// columns go under them: three tracks would cut the amounts.
function LineRows({ rows }: { rows: readonly BarLineRow[] }) {
  return (
    <ul className="report-rows">
      {rows.map((r) => (
        <li
          key={r.key}
          style={r.key === "leftover" ? LEFTOVER : looks(r.color)}
          className="report-line"
        >
          <Row href={r.href} className="report-link">
            <span className="report-name">{r.name}</span>
            <span aria-hidden className="report-columns">
              {r.columns.map((c) => (
                <i
                  key={c.month}
                  className={cx(
                    "mx-[0.09375rem] flex-1 rounded-t-extra-small transition-opacity duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
                    c.dim && "opacity-40",
                  )}
                  style={{
                    blockSize: percent(c.height),
                    background: `linear-gradient(to top, var(--fill) ${percent(c.fill)}, color-mix(in srgb, var(--fill) 40%, var(--color-slip)) ${percent(c.fill)})`,
                  }}
                />
              ))}
            </span>
            <span className="report-numbers">
              <b className="report-amount">{r.amount}</b>
              {r.planned ? (
                <small className="report-planned">{r.planned}</small>
              ) : null}
            </span>
          </Row>
        </li>
      ))}
    </ul>
  );
}

/** _Voir les opérations_ opens the bar's lines. Only a selected month
 * scopes the search to operations counted in that month. */
function activityHref(
  data: ReportsData,
  rows: BarLineRow[],
  bar: Bar,
  month: MonthKey | null,
): string | undefined {
  if (bar === "unplanned") return unplannedHref(data, month);
  const ids = rows.flatMap(({ key }) =>
    key === "leftover" || key === "unplanned" ? [] : [key],
  );
  if (!ids.length) return undefined;
  return month ? linesActivityHref(ids, month) : linesHref(data, ids);
}

/** _Où sont passés tes 2 580 €_: the four bars, one open at a time, and what they add up to. */
export function WhereBars({
  data,
  view,
  open,
  onToggle,
}: {
  data: ReportsData;
  view: RapportsView;
  open: Bar | null;
  onToggle: (bar: Bar) => void;
}) {
  const { months } = data.bundle;
  const read = months.find((m) => m.month === view.reading);
  const title = whereTitle(data, view);
  const { list, still, press } = useBarHold<HTMLUListElement>(open);
  const late = lateText(view);
  return (
    <section aria-label={title}>
      <SectionHead title={title} perMonth={!read} />
      <ul ref={list} className="flex flex-col gap-(--spacing-spending-bar-gap)">
        {barRows(view).map((b) => {
          const rows = barLineRows(data, b.bar, view.reading);
          const href = activityHref(data, rows, b.bar, view.reading);
          return (
            <ReportBar
              key={b.bar}
              barKey={b.bar}
              name={b.name}
              small={b.usual}
              icon={b.icon}
              color={b.color}
              level={b.level}
              amount={b.amount}
              label={b.label}
              open={open === b.bar}
              still={still === b.bar}
              onToggle={() => {
                press(b.bar);
                onToggle(b.bar);
              }}
            >
              <LineRows rows={rows} />
              <div className="mt-3">
                <Button
                  variant="tonal"
                  size="object"
                  href={href}
                  disabled={!href}
                >
                  {read ? C.seeMonth(monthWord(read.month)) : C.seeOperations}
                </Button>
              </div>
            </ReportBar>
          );
        })}
      </ul>
      <p className="mt-2.5 text-object-label-loose text-pencil">
        <MoneyInText text={footText(view)} />
      </p>
      {late ? (
        <p className="text-object-label-loose text-pencil">
          <MoneyInText text={late} />
        </p>
      ) : null}
    </section>
  );
}
