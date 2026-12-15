import { formatMoney } from "@pocket/shared";
import Link from "next/link";
import { MoneyText } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import type { IconName } from "@/ui/system/icon-names";
import { PlainTooltip, TOOLTIP_TRIGGER } from "@/ui/system/tooltip";
import {
  AHEAD_COPY,
  type AheadColumn,
  type AheadTableSection,
  type ComingBar,
  type ComingRow,
  shortMonth,
} from "./ahead-view";
import { PENCIL_HATCH, PENCIL_OUTLINE, pct } from "./pencil";

/** Grows from zero on first display (@starting-style), standard spring; reduced motion: none. */
const GROW =
  "motion-safe:transition-transform motion-safe:duration-(--duration-standard-spatial-default) motion-safe:ease-standard-spatial-default";
const GROW_X = cx(
  GROW,
  "origin-left rtl:origin-right motion-safe:starting:scale-x-0",
);
const GROW_Y = cx(GROW, "origin-bottom motion-safe:starting:scale-y-0");

/** Bars grow from zero once, staggered 20ms (ahead.md § Motion); reduced motion: none. */
function PencilBar({ bar, index }: { bar: ComingBar; index: number }) {
  return (
    <span aria-hidden className="relative block h-progress-bar">
      {bar.zero > 0 ? (
        <span
          className="absolute -inset-y-1 w-px bg-outline"
          style={{ insetInlineStart: pct(bar.zero) }}
        />
      ) : null}
      {bar.width > 0 ? (
        <span
          data-bar=""
          className={cx(
            "absolute inset-y-0 rounded-full",
            GROW_X,
            PENCIL_OUTLINE,
          )}
          style={{
            ...PENCIL_HATCH,
            insetInlineStart: pct(bar.start),
            width: pct(bar.width),
            transitionDelay: `${index * 20}ms`,
          }}
        />
      ) : null}
    </span>
  );
}

/**
 * The compact list (pocket-components § Coming month row): each row one
 * link to Home's future-month view, its accessible name one sentence.
 */
export function ComingMonthList({ rows }: { rows: ComingRow[] }) {
  return (
    <ul className="flex flex-col">
      {rows.map((row, i) => (
        <li key={row.month}>
          {/* Seen once, said once: the parts hidden, the sentence read
              (an aria-label would leave the visible text out, WCAG 2.5.3). */}
          <Link
            href={row.href}
            className="state-layer -mx-2 flex flex-col gap-2 rounded-medium px-2 py-3"
          >
            <span className="sr-only">{row.spoken}</span>
            <span aria-hidden className="contents">
              <span className="flex flex-wrap items-baseline justify-between gap-x-4">
                <span className="text-title-medium text-on-surface">
                  {row.title}
                </span>
                <span className="ms-auto flex items-baseline gap-2">
                  <span className="text-body-medium text-on-surface-variant">
                    {AHEAD_COPY.margin}
                  </span>
                  <MoneyText
                    cents={row.margin}
                    style="pencil"
                    size="title"
                    inRow
                  />
                </span>
              </span>
              <PencilBar bar={row.bar} index={i} />
              {row.notes.map((note) => (
                <span
                  key={note}
                  className="text-body-medium text-on-surface-variant"
                >
                  {note}
                </span>
              ))}
              <span className="flex flex-wrap gap-x-6 text-body-small text-on-surface-variant">
                <span>
                  {AHEAD_COPY.income}{" "}
                  <MoneyText
                    cents={row.income}
                    style="pencil"
                    size="caption"
                    inRow
                  />
                </span>
                <span>
                  {AHEAD_COPY.outgoings}{" "}
                  <MoneyText
                    cents={row.outgoings}
                    style="pencil"
                    size="caption"
                    inRow
                  />
                </span>
              </span>
              {row.chips.length > 0 ? (
                <span className="flex flex-wrap gap-2">
                  {row.chips.map((chip) => (
                    <ProjectionChip key={chip.text} {...chip} />
                  ))}
                  {row.more ? (
                    <span className="inline-flex h-6 items-center rounded-small px-2 text-label-medium text-on-surface-variant">
                      {row.more}
                    </span>
                  ) : null}
                </span>
              ) : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A projection label (not a chip: it does nothing on tap): 24dp, dashed pencil outline, the pot's or loan's icon. */
function ProjectionChip({ text, icon }: { text: string; icon: string }) {
  return (
    <span className="inline-flex h-6 max-[18.75rem]:h-auto max-[18.75rem]:min-h-6 max-[18.75rem]:py-0.5 items-center gap-1 rounded-small border-[1.5px] border-dashed border-pencil-line px-2 text-label-medium text-on-surface-variant">
      <Icon name={icon as IconName} size={18} />
      {text}
    </span>
  );
}

/**
 * The margin per month as pencil columns (expanded only), each with its
 * value above it, rounded to the euro as in the table (audit H1): a repeat
 * of the table's _Marge prévue_ row, hidden from screen readers.
 */
export function MarginStrip({ rows }: { rows: ComingRow[] }) {
  const negative = rows.some((r) => r.margin < 0);
  return (
    <div aria-hidden className="hidden flex-col gap-2 expanded:flex">
      <p className="text-title-small text-on-surface">{AHEAD_COPY.margin}</p>
      <div className="flex h-30 items-stretch gap-4">
        {rows.map((row, i) => (
          <div
            key={row.month}
            className="flex min-w-0 flex-1 flex-col items-center gap-1"
          >
            <span className="num-pencil text-amount-caption font-(--pencil-amount-caption-font-weight) whitespace-nowrap text-pencil">
              {formatMoney(row.margin, { centsMode: "euro" })}
            </span>
            <div className="relative w-full flex-1">
              {negative ? (
                <span
                  className="absolute inset-x-0 h-px bg-outline"
                  style={{ bottom: pct(row.bar.zero) }}
                />
              ) : null}
              {row.bar.width > 0 ? (
                <span
                  className={cx(
                    "absolute inset-x-1 rounded-t-extra-small",
                    GROW_Y,
                    PENCIL_OUTLINE,
                  )}
                  style={{
                    ...PENCIL_HATCH,
                    bottom: pct(row.bar.start),
                    height: pct(row.bar.width),
                    transitionDelay: `${i * 20}ms`,
                  }}
                />
              ) : null}
            </div>
            <span className="text-body-small text-on-surface-variant">
              {shortMonth(row.month)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * The table (medium and up): months across, rounded to the euro, the
 * exact amount in each cell's tooltip; scrolls inside its own box with a
 * sticky first column.
 */
export function AheadTable({
  columns,
  sections,
}: {
  columns: AheadColumn[];
  sections: AheadTableSection[];
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-0 text-body-medium">
        <caption className="sr-only">{AHEAD_COPY.coming}</caption>
        <thead>
          <tr>
            <td className="sticky start-0 z-10 bg-surface" />
            {columns.map((c) => (
              <th
                key={c.month}
                scope="col"
                className="px-2 py-2 text-end text-label-large font-medium text-on-surface-variant"
              >
                <span
                  className={cx(
                    "relative inline-flex items-center gap-1",
                    TOOLTIP_TRIGGER,
                  )}
                >
                  {c.notes.length > 0 ? (
                    <span
                      className={cx("relative inline-flex", TOOLTIP_TRIGGER)}
                    >
                      <Icon name="info" size={18} />
                      <PlainTooltip label={c.notes.join(" ")} />
                    </span>
                  ) : null}
                  {/* Named from its content, not aria-label: the short
                      visible label isn't part of the full name (WCAG 2.5.3). */}
                  <Link
                    href={c.href}
                    className="state-layer rounded-small px-1 py-1"
                  >
                    <span aria-hidden>{c.label}</span>
                    <span className="sr-only">
                      {c.notes.length > 0
                        ? `${c.title}. ${c.notes.join(" ")}`
                        : c.title}
                    </span>
                  </Link>
                </span>
              </th>
            ))}
          </tr>
        </thead>
        {sections.map((section) => {
          // Under the section's emphasised row (_Marge prévue_, first), the
          // other rows are its detail, indented (ahead.md § Content
          // hierarchy, audit H1).
          const led = section.rows.some((r) => r.emphasis);
          return (
            <tbody key={section.title ?? "figures"}>
              {section.title ? (
                <tr>
                  <th
                    scope="rowgroup"
                    colSpan={columns.length + 1}
                    className="sticky start-0 bg-surface pt-4 pb-1 text-start text-title-small font-medium text-on-surface"
                  >
                    {section.title}
                  </th>
                </tr>
              ) : null}
              {section.rows.map((row) => (
                <tr
                  key={row.key}
                  id={row.anchor ?? undefined}
                  className="scroll-mt-24"
                >
                  <th
                    scope="row"
                    className={cx(
                      "sticky start-0 z-10 min-w-48 max-w-48 bg-surface py-2 pe-4 text-start font-normal",
                      row.emphasis
                        ? "text-title-small font-medium text-on-surface"
                        : "text-on-surface-variant",
                      led && !row.emphasis && "ps-4",
                    )}
                  >
                    {row.label}
                  </th>
                  {row.cells.map((cell, i) => (
                    <td
                      key={columns[i]?.month ?? i}
                      className={cx(
                        "relative min-w-16 px-2 py-2 text-end whitespace-nowrap num-pencil text-pencil",
                        row.emphasis
                          ? "text-amount-small font-(--pencil-amount-small-font-weight)"
                          : "text-amount-caption font-(--pencil-amount-caption-font-weight)",
                        cell.exact && TOOLTIP_TRIGGER,
                      )}
                    >
                      {cell.exact ? (
                        <>
                          <span aria-hidden>{cell.text}</span>
                          <span className="sr-only">{cell.exact}</span>
                          <PlainTooltip label={cell.exact} />
                        </>
                      ) : null}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}
