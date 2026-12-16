"use client";

import { useRouter } from "next/navigation";
import { type KeyboardEvent, memo, useEffect, useRef, useState } from "react";
import { GroupAvatar } from "@/ui/plan/group-avatar";
import { OverBand } from "@/ui/pocket/line-bar";
import { HIGHLIGHTED } from "@/ui/pocket/month-parts";
import { TOTAL_AMOUNT, TOTAL_LABEL } from "@/ui/pocket/total-row";
import { CrossFade } from "@/ui/system/cross-fade";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { PlainTooltip, TOOLTIP_TRIGGER } from "@/ui/system/tooltip";
import { AHEAD_COPY } from "./ahead-view";
import {
  GRID_COPY,
  type GridCell,
  type GridPos,
  type GridRow,
  gridKey,
  type YearGridView,
} from "./year-grid-view";

/** Multi-line tooltips (_Courses, novembre_ / _Réel 141,30 €_ / _Prévu 150 €_). */
const TIP_LINES = "[&_.pocket-tooltip]:whitespace-pre-line";

/** The sticky first column (`pocket.object`). */
const STICKY = "sticky start-0 z-10 bg-object";

/**
 * _Fin du mois_, the grid's result (audit Y1): a rule above it and an
 * opaque fill in every cell, so no row shows through while it sticks.
 */
const RESULT = "sticky bottom-0 border-t border-t-outline";

/**
 * Vue année (pocket-components § Year grid): a real `<table>` as an ARIA
 * grid. One tab stop (roving tabindex); arrows, Home / End, Ctrl+Home /
 * Ctrl+End move; Enter or a click opens the cell (Activity, or the line
 * editor at a future month); Escape hides the focused cell's tooltip. The
 * grid scrolls in its own box, opened with the current month the fourth
 * visible column.
 */
export function YearGrid({ view }: { view: YearGridView }) {
  const router = useRouter();
  const scroller = useRef<HTMLDivElement>(null);
  const cells = useRef(new Map<string, HTMLTableCellElement>());
  const [selected, setPos] = useState<GridPos>({
    row: 0,
    column: view.current,
  });
  const [tipHidden, setTipHidden] = useState(false);
  const size = { rows: view.rows.length, columns: view.columns.length };

  const pos = {
    row: Math.min(selected.row, size.rows - 1),
    column: Math.min(selected.column, size.columns - 1),
  };

  useEffect(() => {
    const box = scroller.current;
    const label = box?.querySelector<HTMLElement>("[data-label-column]");
    const header = box?.querySelector<HTMLElement>(
      `[data-month-index="${view.current}"]`,
    );
    if (!box || !label || !header) return;
    // The fourth visible column, or the last one that fits (compact shows
    // one or two months beside the 240px line column).
    const fit = Math.floor(
      (box.clientWidth - label.offsetWidth) / header.offsetWidth,
    );
    const before = Math.max(0, Math.min(3, fit - 1));
    const left =
      header.offsetLeft - label.offsetWidth - before * header.offsetWidth;
    box.scrollLeft = Math.max(0, left);
  }, [view.current]);

  const focus = (next: GridPos) => {
    setPos(next);
    setTipHidden(false);
    cells.current.get(`${next.row}:${next.column}`)?.focus();
  };

  const open = (cell: GridCell) => {
    if (cell.href) router.push(cell.href);
  };

  const onKeyDown = (
    event: KeyboardEvent<HTMLTableCellElement>,
    cell: GridCell,
  ) => {
    if (event.key === "Enter") {
      event.preventDefault();
      open(cell);
      return;
    }
    if (event.key === "Escape") {
      setTipHidden(true);
      return;
    }
    const next = gridKey(pos, event.key, event.ctrlKey || event.metaKey, size);
    if (!next) return;
    event.preventDefault();
    focus(next);
  };

  const body = view.rows.filter((r) => r.kind !== "total");
  const total = view.rows.find((r) => r.kind === "total");

  const renderRow = (row: GridRow, r: number) => (
    // Two header rows come first (aria-rowindex is 1-based).
    <tr key={row.key} aria-rowindex={r + 3} className="h-year-grid-row">
      <th
        scope={row.kind === "group" ? "rowgroup" : "row"}
        aria-colindex={1}
        className={cx(
          STICKY,
          "w-year-grid-label-column max-w-year-grid-label-column border-e border-outline-variant px-2 text-start",
          row.kind === "total"
            ? cx("z-20 text-title-medium text-on-surface", RESULT)
            : row.kind === "group"
              ? TOTAL_LABEL
              : "text-body-medium font-normal text-on-surface",
        )}
      >
        <span
          className={cx(
            "relative flex items-center gap-2",
            row.nested && "ps-4",
            TOOLTIP_TRIGGER,
          )}
        >
          {row.avatar ? (
            <GroupAvatar
              color={row.avatar.color}
              icon={row.avatar.icon}
              size="dense"
            />
          ) : null}
          <span className="min-w-0 truncate">{row.label}</span>
          <PlainTooltip label={row.label} />
        </span>
      </th>
      {row.cells.map((cell, c) => {
        const active = pos.row === r && pos.column === c;
        return (
          <td
            key={cell.month}
            ref={(el) => {
              const key = `${r}:${c}`;
              if (el) cells.current.set(key, el);
              else cells.current.delete(key);
            }}
            // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: a gridcell of the ARIA grid table (pocket-components § Year grid)
            role="gridcell"
            aria-colindex={c + 2}
            tabIndex={active ? 0 : -1}
            onClick={() => {
              setPos({ row: r, column: c });
              open(cell);
            }}
            onFocus={() => {
              setTipHidden(false);
              setPos({ row: r, column: c });
            }}
            onKeyDown={(e) => onKeyDown(e, cell)}
            className={cx(
              "min-w-year-grid-column border-e border-outline-variant px-2 py-1 text-end whitespace-nowrap",
              row.kind !== "total" && "relative",
              "state-layer focus-inset",
              cell.href && "cursor-pointer",
              row.kind === "total"
                ? cx("z-10 bg-surface", RESULT)
                : view.columns[c]?.status === "current" &&
                    "bg-surface-container-low",
              TOOLTIP_TRIGGER,
              TIP_LINES,
              active && tipHidden && "[&_.pocket-tooltip]:hidden",
            )}
          >
            {/* Named from its content: the rounded figures are hidden, the
                sentence read (an aria-label would leave them out, WCAG 2.5.3). */}
            <span className="sr-only">{cell.label}</span>
            <CellFigures cell={cell} total={row.kind !== "line"} />
            <PlainTooltip label={cell.tooltip.join("\n")} />
          </td>
        );
      })}
    </tr>
  );

  return (
    <div className="flex flex-col gap-2">
      <p className="text-body-small text-on-surface-variant">
        {AHEAD_COPY.rounded}
      </p>
      <p className="text-body-medium text-on-surface-variant medium:hidden">
        {AHEAD_COPY.narrow}
      </p>
      <div
        ref={scroller}
        className="max-h-[calc(100dvh-12rem)] overflow-auto rounded-medium border border-outline-variant"
      >
        <table
          // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: the year grid is a real table with ARIA grid keys (pocket-components § Year grid)
          role="grid"
          aria-rowcount={view.rows.length + 2}
          aria-colcount={view.columns.length + 1}
          className="border-separate border-spacing-0 text-body-medium has-[:focus-visible]:[&_td:not(:focus-visible)_.pocket-tooltip]:hidden"
        >
          <caption className="sr-only">{GRID_COPY.caption}</caption>
          <thead className="sticky top-0 z-30 bg-surface">
            <tr aria-rowindex={1}>
              <td aria-colindex={1} className={cx(STICKY, "z-20")} />
              {view.years.map((y, i) => (
                <th
                  key={y.year}
                  scope="colgroup"
                  colSpan={y.span}
                  aria-colindex={
                    2 + view.years.slice(0, i).reduce((n, x) => n + x.span, 0)
                  }
                  className="border-s border-outline-variant px-2 pt-2 text-start text-label-large font-medium text-on-surface-variant"
                >
                  {/* Sticky within its year's span, just past the sticky
                    line column: whichever months show, their year shows. */}
                  <span className="sticky start-[calc(var(--spacing-year-grid-label-column)+--spacing(2))] inline-block">
                    {y.year}
                  </span>
                </th>
              ))}
            </tr>
            <tr aria-rowindex={2}>
              <th
                scope="col"
                aria-colindex={1}
                data-label-column=""
                className={cx(
                  STICKY,
                  "z-20 w-year-grid-label-column border-e border-b border-outline-variant px-2 py-2 text-start text-label-large font-medium text-on-surface-variant",
                )}
              >
                {GRID_COPY.line}
              </th>
              {view.columns.map((col, i) => (
                <th
                  key={col.month}
                  scope="col"
                  aria-colindex={i + 2}
                  data-month-index={i}
                  aria-label={col.spoken}
                  className="min-w-year-grid-column border-e border-b border-outline-variant px-2 py-2 text-end text-label-large font-medium text-on-surface"
                >
                  <span className="inline-flex items-center gap-1">
                    <span
                      aria-hidden
                      className={cx(
                        "size-2 rounded-full",
                        col.status === "closed"
                          ? "bg-ink"
                          : "border border-pencil-line",
                      )}
                    />
                    <span
                      className={
                        col.status === "current" ? HIGHLIGHTED : undefined
                      }
                    >
                      {col.label}
                    </span>
                    {col.lateChange ? (
                      <span
                        className={cx(
                          "relative inline-flex text-on-surface-variant",
                          TOOLTIP_TRIGGER,
                        )}
                      >
                        <Icon name="edit_calendar" size={18} />
                        <PlainTooltip label={col.lateChange} />
                      </span>
                    ) : null}
                  </span>
                  {col.since ? (
                    <span className="block whitespace-normal text-body-small font-normal text-on-surface-variant">
                      {col.since}
                    </span>
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{body.map((row, r) => renderRow(row, r))}</tbody>
          {total ? (
            <tfoot>{renderRow(total, view.rows.length - 1)}</tfoot>
          ) : null}
        </table>
      </div>
    </div>
  );
}

/**
 * Real (ink, amount.small) above planned (pencil, amount.caption); a future
 * month one pencil figure. A group's row and _Fin du mois_ are totals: their
 * main figure takes the shared total row's look (audit Y1).
 */
const CellFigures = memo(function CellFigures({
  cell,
  total,
}: {
  cell: GridCell;
  total: boolean;
}) {
  const pencil = cx(
    "num-pencil text-pencil",
    total
      ? TOTAL_AMOUNT
      : "text-amount-small font-(--pencil-amount-small-font-weight)",
  );
  if (cell.toClose) {
    return (
      <span aria-hidden className="text-body-small text-on-surface-variant">
        {GRID_COPY.toClose}
      </span>
    );
  }
  if (cell.due) {
    return (
      <span
        aria-hidden
        className={cx(
          "inline-block rounded-extra-small border border-dashed border-pencil-line px-1",
          pencil,
        )}
      >
        <CrossFade text={cell.planned ?? ""} scope={cell.month} quiet />
      </span>
    );
  }
  if (cell.future) {
    return cell.planned === null ? null : (
      <span aria-hidden className={pencil}>
        <CrossFade text={cell.planned ?? ""} scope={cell.month} quiet />
      </span>
    );
  }
  return (
    <span
      aria-hidden
      className={cx("flex flex-col items-end", !total && "gap-0.5")}
    >
      <span
        className={cx(
          "inline-flex items-center gap-1 num-ink text-ink",
          total ? TOTAL_AMOUNT : "text-amount-small",
          cell.over && !total && "font-semibold",
        )}
      >
        <CrossFade text={cell.actual ?? ""} scope={cell.month} quiet />
        {cell.changed ? (
          <Icon
            name="edit_calendar"
            size={18}
            className="text-on-surface-variant"
          />
        ) : null}
      </span>
      {cell.planned !== null ? (
        <span className="text-amount-caption font-(--pencil-amount-caption-font-weight) num-pencil text-pencil">
          <CrossFade text={cell.planned ?? ""} scope={cell.month} quiet />
        </span>
      ) : null}
      {cell.over ? (
        // Over its plan (round 2, item 7): the ink hatch under the figures,
        // in the cell's bottom padding, so the row keeps its 48px.
        <OverBand className="absolute inset-x-2 bottom-0.5" />
      ) : null}
    </span>
  );
});
