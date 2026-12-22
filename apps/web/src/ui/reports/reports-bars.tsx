"use client";
import {
  type ReportBar as Bar,
  REPORTS_COPY as C,
  type GroupColor,
  type MonthKey,
  type RapportsView,
} from "@pocket/shared";
import { type CSSProperties, type ReactNode, useId } from "react";
import { linesActivityHref, unplannedActivityHref } from "@/ui/activity/links";
import { groupVars, iconOf, levelFill, percent } from "@/ui/objects/look";
import { Spoken } from "@/ui/objects/spoken";
import { MoneyInText } from "@/ui/pocket/money-text";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { GROW } from "./reports-pocket";
import {
  type BarLineRow,
  barLineRows,
  barRows,
  footText,
  monthWord,
  type ReportsData,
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
    <header className="mb-3 flex flex-wrap items-baseline gap-x-1">
      <h2
        className={cx(
          HEADING,
          "whitespace-nowrap max-narrow:whitespace-normal",
        )}
      >
        <MoneyInText text={title} />
      </h2>
      {perMonth ? (
        <span className="ms-auto text-object-label-loose whitespace-nowrap text-pencil max-slim:text-object-caption">
          {C.perMonth}
        </span>
      ) : null}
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
  onToggle: () => void;
  barKey: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <li data-report-bar={barKey}>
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
          className="obj-bar flex min-h-11.5 w-full flex-wrap items-center gap-x-2.75 py-1.25 ps-3 pe-3.5 text-start text-on-surface"
          onClick={onToggle}
        >
          <Said name={label}>
            {level > 0 ? (
              <span
                data-level={barKey}
                className={cx("obj-level", GROW)}
                {...levelFill(level)}
              />
            ) : null}
            {icon ? (
              <Icon name={iconOf(icon)} className="[--icon-size:1.375rem]!" />
            ) : null}
            <span className="flex min-w-0 flex-1 basis-24 flex-wrap items-baseline gap-x-1.5">
              <span className="min-w-0 text-body-large font-[550] wrap-anywhere">
                {name}
              </span>
              {small ? (
                <small className="text-object-caption text-pencil">
                  <MoneyInText text={small} />
                </small>
              ) : null}
            </span>
            <span className="ms-auto num-ink text-body-large font-semibold whitespace-nowrap">
              {amount}
            </span>
          </Said>
        </button>
        <div
          id={id}
          className="obj-panel"
          data-open={open || undefined}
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

/** Each line of an opened bar, its months as small columns (À venir's strip). */
// At 200 % zoom (max-narrow) a line's name and amount share the row and its
// columns go under them: three tracks would cut the amounts.
function LineRows({ rows }: { rows: readonly BarLineRow[] }) {
  return (
    <ul className="grid grid-cols-[7rem_minmax(0,1fr)_5.25rem] max-slim:grid-cols-[5.75rem_minmax(0,1fr)_4.875rem] max-narrow:grid-cols-[minmax(0,1fr)_auto] large:grid-cols-[9.375rem_minmax(0,1fr)_5.75rem]">
      {rows.map((r) => (
        <li
          key={r.key}
          style={r.key === "leftover" ? LEFTOVER : looks(r.color)}
          className="col-span-3 grid min-h-11.5 grid-cols-subgrid items-center border-t border-rule first:border-t-0 max-narrow:col-span-2 max-narrow:py-1.5"
        >
          <span className="pe-2 text-object-label-loose wrap-anywhere max-narrow:hyphens-auto">
            {r.name}
          </span>
          <span
            aria-hidden
            className="flex h-7.5 items-end max-narrow:order-last max-narrow:col-span-2"
          >
            {r.columns.map((c) => (
              <i
                key={c.month}
                className={cx(
                  "mx-[0.09375rem] flex-1 rounded-t-extra-small motion-safe:transition-[height,opacity]",
                  GROW,
                  c.dim && "opacity-40",
                )}
                style={{
                  blockSize: percent(c.height),
                  background: `linear-gradient(to top, var(--fill) ${percent(c.fill)}, color-mix(in srgb, var(--fill) 40%, var(--color-slip)) ${percent(c.fill)})`,
                }}
              />
            ))}
          </span>
          <span className="text-end whitespace-nowrap">
            <b className="block num-ink text-object-label-loose font-semibold">
              {r.amount}
            </b>
            {r.planned ? (
              <small className="block text-object-caption num-pencil text-pencil">
                {r.planned}
              </small>
            ) : null}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** _Voir les opérations_ opens the bar's lines. Only a selected month
 * scopes the search to operations counted in that month. */
function activityHref(
  rows: BarLineRow[],
  bar: Bar,
  month: MonthKey | null,
): string | undefined {
  if (bar === "unplanned")
    return month ? unplannedActivityHref(month) : "/activity?unplanned=1";
  const ids = rows.flatMap(({ key }) =>
    key === "leftover" || key === "unplanned" ? [] : [key],
  );
  if (!ids.length) return undefined;
  return month
    ? linesActivityHref(ids, month)
    : `/activity?line=${ids.join("&line=")}`;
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
  return (
    <section aria-label={title}>
      <SectionHead title={title} perMonth={!read} />
      <ul className="flex flex-col gap-(--spacing-spending-bar-gap)">
        {barRows(view).map((b) => {
          const rows = barLineRows(data, b.bar, view.reading);
          const href = activityHref(rows, b.bar, view.reading);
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
              onToggle={() => onToggle(b.bar)}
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
    </section>
  );
}
