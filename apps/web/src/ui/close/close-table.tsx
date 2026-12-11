"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { OverTag } from "@/ui/home/line-bar";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { CLOSE_TEXT } from "./close-copy";
import type { CloseRowView, CloseTableView } from "./close-view";

/**
 * The close's table (month-close.md § Web layout; pocket-components § Close
 * line row, web): _Ligne_, _Réel_, _Prévu_, _Différence_, 40px rows. Each
 * kind is a row group whose header row names it (an h3, real in ink and
 * planned in pencil); lines follow in plan order, each a link to Activity
 * for that line and month; _Hors plan_ last, real only. Lines equal to
 * their plan wait under _Toutes les lignes_ until it is expanded.
 */
/**
 * Compact (month-close.md § Web layout: the Android steps): no _Différence_
 * column; the words go under the line's name, as in the Android Close line
 * row. From medium, the column.
 */
const DIFF = "max-medium:hidden";
/**
 * Too narrow for the columns (375 px at 200 % zoom, 320 px; 10-accessibility
 * § Text size and zoom): each row stacks, as the Android close line row:
 * the name, its real amount, then _prévu 150 €_ (a kind: _sur 475 €_). The
 * column headers go; the words they said come before each planned figure.
 */
const STACK_TABLE = "@max-[22rem]:block";
const STACK_HEAD = "@max-[22rem]:hidden";
const STACK_ROW =
  "@max-[22rem]:flex @max-[22rem]:h-auto @max-[22rem]:flex-wrap @max-[22rem]:items-baseline @max-[22rem]:gap-x-2 @max-[22rem]:py-2";
const STACK_NAME = "@max-[22rem]:flex-auto";
const STACK_EMPTY = "@max-[22rem]:hidden";
/** The words before a planned figure, shown only when the row stacks. */
function PlannedBefore({ kind }: { kind: "line" | "kind" }) {
  return (
    <span className="hidden text-body-small text-on-surface-variant @max-[22rem]:inline">
      {CLOSE_TEXT.plannedBefore[kind]}{" "}
    </span>
  );
}
const UNDER_AT = "block py-0.5 text-body-small medium:hidden";
const UNDER = `${UNDER_AT} text-on-surface-variant`;
/** Overspend words in ink (`pocket.over`): a tone step, never a color. */
const wordsColor = (row: CloseRowView) =>
  row.over ? "text-over" : "text-on-surface-variant";

export function CloseTable({ table }: { table: CloseTableView }) {
  const [all, setAll] = useState(false);
  const bodyId = useId();
  return (
    <div className="@container -mx-2 overflow-x-auto">
      <table
        id={bodyId}
        className={cx("w-full border-collapse text-start", STACK_TABLE)}
      >
        <thead className={STACK_HEAD}>
          <tr className="h-10 text-label-large text-on-surface-variant">
            <th scope="col" className="px-2 text-start font-medium">
              {CLOSE_TEXT.columns.line}
            </th>
            <th scope="col" className="px-2 text-end font-medium">
              {CLOSE_TEXT.columns.real}
            </th>
            <th scope="col" className="px-2 text-end font-medium">
              {CLOSE_TEXT.columns.planned}
            </th>
            <th scope="col" className={cx("px-2 text-start font-medium", DIFF)}>
              {CLOSE_TEXT.columns.diff}
            </th>
          </tr>
        </thead>
        {table.kinds.map((kind) => (
          <tbody key={kind.kind} className={STACK_TABLE}>
            <tr className={cx("h-10 border-t border-divider", STACK_ROW)}>
              <th
                scope="row"
                className={cx("px-2 text-start font-normal", STACK_NAME)}
              >
                <h3 className="text-title-small text-on-surface">
                  {kind.label}
                </h3>
              </th>
              <td className="px-2 text-end text-amount-body num-ink text-ink whitespace-nowrap">
                {kind.real}
              </td>
              <td className="px-2 text-end whitespace-nowrap">
                <PlannedBefore kind="kind" />
                <span className="text-amount-body num-pencil text-pencil font-(--pencil-amount-body-font-weight)">
                  {kind.planned}
                </span>
              </td>
              <td className={cx(DIFF, STACK_EMPTY)} />
            </tr>
            {kind.shown.map((row) => (
              <LineRow key={row.lineId} row={row} />
            ))}
            {all
              ? kind.hidden.map((row) => <LineRow key={row.lineId} row={row} />)
              : null}
          </tbody>
        ))}
        <tbody className={STACK_TABLE}>
          <tr
            className={cx("relative h-10 border-t border-divider", STACK_ROW)}
          >
            <th
              scope="row"
              className={cx("px-2 text-start font-normal", STACK_NAME)}
            >
              <h3 className="text-title-small text-on-surface">
                <Link
                  href={table.unplannedHref}
                  className="state-layer rounded-small after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {table.unplanned.label}
                </Link>
              </h3>
              <span className={UNDER}>{table.unplanned.meta}</span>
            </th>
            <td className="px-2 text-end text-amount-body num-ink text-ink whitespace-nowrap">
              {table.unplanned.real}
            </td>
            <td className={STACK_EMPTY} />
            <td
              className={cx(
                "px-2 text-body-medium text-on-surface-variant",
                DIFF,
                STACK_EMPTY,
              )}
            >
              {table.unplanned.meta}
            </td>
          </tr>
        </tbody>
      </table>
      {table.hiddenCount > 0 ? (
        <button
          type="button"
          aria-expanded={all}
          aria-controls={bodyId}
          onClick={() => setAll((v) => !v)}
          className="state-layer mt-2 flex min-h-touch-target items-center gap-1 rounded-full px-3 text-label-large text-primary focus-visible:outline-2 focus-visible:outline-primary"
        >
          {CLOSE_TEXT.allLines}
          <Icon
            name="expand_more"
            size={18}
            className={cx(
              "motion-safe:transition-transform",
              all && "rotate-180",
            )}
          />
        </button>
      ) : null}
    </div>
  );
}

function LineRow({ row }: { row: CloseRowView }) {
  return (
    <tr className={cx("relative h-10 hover:bg-on-surface/8", STACK_ROW)}>
      <th
        scope="row"
        className={cx("ps-6 pe-2 text-start font-normal", STACK_NAME)}
      >
        <Link
          href={row.href}
          className="text-body-medium text-on-surface after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-primary"
        >
          {row.name}
        </Link>
        <span className={cx(UNDER_AT, wordsColor(row))}>
          <Difference row={row} />
        </span>
      </th>
      <td className="px-2 text-end text-amount-small num-ink text-ink whitespace-nowrap">
        {row.real}
      </td>
      <td className="px-2 text-end whitespace-nowrap @max-[22rem]:basis-full @max-[22rem]:ps-6 @max-[22rem]:text-start">
        <PlannedBefore kind="line" />
        {/* Over its plan: Home's `+20 €` tag after the figure (round 2,
            item 7), not spoken on its own (the difference says it). */}
        <span className="inline-flex items-baseline gap-1.5">
          <span className="text-amount-small num-pencil text-pencil font-(--pencil-amount-small-font-weight)">
            {row.planned}
          </span>
          {row.overTag ? (
            <span aria-hidden="true">
              <OverTag>{row.overTag}</OverTag>
            </span>
          ) : null}
        </span>
      </td>
      <td
        className={cx(
          "px-2 text-body-medium",
          wordsColor(row),
          DIFF,
          "@max-[22rem]:basis-full @max-[22rem]:ps-6",
        )}
      >
        <Difference row={row} />
      </td>
    </tr>
  );
}

function Difference({ row }: { row: CloseRowView }) {
  return (
    <span className="inline-flex items-center gap-1">
      {row.icon ? <Icon name={row.icon} size={18} /> : null}
      {row.difference}
    </span>
  );
}
