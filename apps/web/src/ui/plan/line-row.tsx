"use client";

import {
  FIRST_MONTH_COPY,
  formatMoney,
  type Group,
  type MonthKey,
  maxDrop,
  notDueAmountText,
} from "@pocket/shared";
import { type KeyboardEvent, type MouseEvent, type Ref, useRef } from "react";
import { MoneyInText, MoneyText } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { GroupAvatar } from "./group-avatar";
import { type InstalmentViews, withInstalmentMeta } from "./instalment-meta";
import { metaPieces, rowText } from "./line-meta";
import type { PlanRow } from "./plan-view";
import { useFitDrop } from "./use-fit-drop";

export type LineRowProps = {
  row: PlanRow;
  group: Group;
  month: MonthKey;
  current: MonthKey;
  /** An instalment line: _2 paiements sur 4_ as its meta (plan.md § Instalment purchase). */
  instalment?: InstalmentViews;
  /**
   * The row stands for its one-line group (P4): the group's name, the
   * line's first in the meta when it differs, the group first when spoken.
   */
  oneLineGroup?: boolean;
  /**
   * `option`: a row of Plan's listbox (list-detail: roving focus, the
   * screen handles the keys); `button`: a row that opens its editor in a
   * dialog (setup step 5).
   */
  as: "option" | "button";
  id?: string;
  selected?: boolean;
  /** The row you come back to after saving. */
  marked?: boolean;
  /** Roving focus: 0 on the active row, −1 on the others. */
  tabIndex?: number;
  ref?: Ref<HTMLElement>;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
  /** Right-click: a one-line group's row opens the editor's menu (plan.md § Interactions). */
  onContextMenu?: (event: MouseEvent<HTMLElement>) => void;
};

/**
 * A line in the Plan list, the _Plan, web_ dense variant (pocket-components
 * § Line row; R11): from 600px a 56px row of three columns, the 32px group
 * avatar and the name (a long one on two lines), the schedule summary in
 * pencil, dropping whole segments to fit, the month's amount in pencil;
 * below 600px the meta goes under the name, as on Android (P9); a phone at
 * 200 % (under 300px) shows it whole, the amount under it. The mode icon follows the mode words. A yearly
 * line not due this month shows _29,99 € · en mars_ as its amount (S3). One
 * focus stop, one spoken sentence from @pocket/shared. Selected (or marked
 * after a save): `secondaryContainer`, every part of it
 * `onSecondaryContainer`, its inset focus ring too.
 */
export function LineRow({
  row,
  group,
  month,
  current,
  instalment,
  oneLineGroup = false,
  as,
  id,
  selected = false,
  marked = false,
  tabIndex,
  ref,
  onClick,
  onKeyDown,
  onContextMenu,
}: LineRowProps) {
  const { line } = row;
  const { meta, label } = withInstalmentMeta(
    rowText(
      row,
      { month, current },
      oneLineGroup ? { groupName: group.name } : {},
    ),
    instalment,
  );
  const metaRef = useRef<HTMLSpanElement>(null);
  const most = maxDrop(meta);
  const drop = useFitDrop(metaRef, most, meta.text);
  // Already in the balances: nothing to log or confirm, so no mode icon.
  const pieces = metaPieces(meta, drop).filter(
    (piece) => typeof row.ignored !== "number" || piece.kind === "text",
  );
  // Nothing left to drop: on a small phone what is still too long wraps.
  const wraps = drop === most;
  const filled = selected || marked;
  const onFill = filled && "text-on-secondary-container!";

  // Named from its content (WCAG 2.5.3, label in name): what is seen is
  // hidden from the tree and the spoken sentence, starting with the name,
  // is read instead.
  const content = (
    <>
      <span aria-hidden="true" className="contents">
        <GroupAvatar color={group.color} icon={group.icon} size="dense" />
        {/* Below 600px the name over the meta; from 600px three columns, the
            names' one width, the metas, the amounts (P9). */}
        <span className="flex min-w-0 flex-1 flex-col max-[18.75rem]:basis-[calc(100%-2.75rem)] medium:flex-row medium:items-center medium:gap-3">
          <span
            className={cx(
              "max-medium:truncate max-[24.375rem]:wrap-break-word max-[24.375rem]:whitespace-normal text-body-large medium:w-52 medium:shrink-0 large:w-40 medium:line-clamp-2",
              filled
                ? "text-on-secondary-container"
                : row.archived
                  ? "text-on-surface-variant"
                  : "text-on-surface",
            )}
          >
            {oneLineGroup ? group.name : line.name}
          </span>
          <span
            ref={metaRef}
            className={cx(
              "flex min-w-0 items-center gap-1 overflow-hidden whitespace-nowrap text-body-medium max-[18.75rem]:block max-[18.75rem]:whitespace-normal medium:flex-1",
              wraps && "max-[24.375rem]:wrap-break-word",
              filled ? "text-on-secondary-container" : "text-pencil",
            )}
          >
            {pieces.map((piece, i) =>
              piece.kind === "text" ? (
                <span
                  // biome-ignore lint/suspicious/noArrayIndexKey: pieces keep their order
                  key={i}
                  // Joined to the icon before it: no space before its comma (S11).
                  className={cx(
                    "shrink-0 whitespace-pre max-[18.75rem]:whitespace-normal",
                    wraps &&
                      "max-[24.375rem]:min-w-0 max-[24.375rem]:shrink max-[24.375rem]:whitespace-pre-wrap",
                    piece.joined && "-ms-1",
                  )}
                >
                  {piece.text}
                </span>
              ) : (
                <Icon
                  key={piece.icon}
                  name={piece.icon}
                  size={18}
                  // The bolt's ink is about half its box, the clock's nearly
                  // all of it: trimmed to its ink, _automatique ⚡, jusqu’à_
                  // spaces as _à valider ⏲, jusqu’à_ does (S11).
                  className={cx(
                    "shrink-0 max-[18.75rem]:mx-1 max-[18.75rem]:inline-block max-[18.75rem]:align-[-0.25em]",
                    piece.icon === "bolt" && "-mx-[0.15em]",
                  )}
                />
              ),
            )}
          </span>
        </span>
        {row.notDue ? (
          // Counted nowhere: the amount of the month it falls in, and that month.
          <span
            className={cx(
              // Under 390px _en juillet_ may go under its amount, so the
              // schedule's icons beside it aren't cut.
              "shrink-0 whitespace-nowrap text-body-medium max-[24.375rem]:max-w-20 max-[24.375rem]:whitespace-normal max-[24.375rem]:text-end max-[18.75rem]:ms-11 max-[18.75rem]:max-w-none max-[18.75rem]:shrink max-[18.75rem]:text-start",
              filled ? "text-on-secondary-container" : "text-pencil",
            )}
          >
            <MoneyInText
              text={notDueAmountText(row.notDue.amount, row.notDue.dueMonth)}
              pencil
            />
          </span>
        ) : typeof row.ignored === "number" ? (
          // Counted nowhere: the balances given at the start hold it already.
          <span
            className={cx(
              "flex shrink-0 flex-col items-end whitespace-nowrap text-body-medium max-[18.75rem]:ms-11 max-[18.75rem]:items-start",
              filled ? "text-on-secondary-container" : "text-pencil",
            )}
          >
            <MoneyInText text={formatMoney(row.ignored)} pencil />
            <span className="text-body-small">{FIRST_MONTH_COPY.ignored}</span>
          </span>
        ) : (
          <MoneyText
            cents={row.amount}
            style="pencil"
            inRow
            className={cx("shrink-0 max-[18.75rem]:ms-11", onFill)}
          />
        )}
      </span>
      <span className="sr-only">{label}</span>
    </>
  );

  const classes = cx(
    "state-layer flex min-h-list-two-line w-full cursor-pointer items-center gap-3 rounded-small px-4 py-2 max-[18.75rem]:flex-wrap max-[18.75rem]:gap-y-0 text-start outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 medium:min-h-list-one-line medium:py-0",
    "transition-[background-color] duration-(--duration-effects-slow) ease-effects-slow",
    filled
      ? "bg-secondary-container focus-visible:outline-on-secondary-container"
      : "focus-visible:outline-primary",
  );

  if (as === "option") {
    return (
      <div
        ref={ref as Ref<HTMLDivElement>}
        id={id}
        role="option"
        aria-selected={selected}
        tabIndex={tabIndex ?? -1}
        onClick={onClick}
        onKeyDown={onKeyDown}
        onContextMenu={onContextMenu}
        className={classes}
      >
        {content}
      </div>
    );
  }
  return (
    <li>
      <button
        ref={ref as Ref<HTMLButtonElement>}
        id={id}
        type="button"
        onClick={onClick}
        onKeyDown={onKeyDown}
        onContextMenu={onContextMenu}
        className={classes}
      >
        {content}
      </button>
    </li>
  );
}
