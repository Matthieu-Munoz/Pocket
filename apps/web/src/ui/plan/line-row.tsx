"use client";

import { type Group, type MonthKey, maxDrop } from "@pocket/shared";
import { type KeyboardEvent, type MouseEvent, type Ref, useRef } from "react";
import { MoneyText } from "@/ui/pocket/money-text";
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
};

/**
 * A line in the Plan list, the _Plan, web_ dense variant (pocket-components
 * § Line row; R11): one 56px line, the 32px group avatar, the name then the
 * schedule summary inline in pencil, dropping whole segments to fit, the
 * month's amount in pencil. The mode icon follows the mode words. One focus
 * stop, one spoken sentence from @pocket/shared. Selected (or marked after a
 * save): `secondaryContainer`, every part of it `onSecondaryContainer`,
 * its inset focus ring too.
 */
export function LineRow({
  row,
  group,
  month,
  current,
  instalment,
  as,
  id,
  selected = false,
  marked = false,
  tabIndex,
  ref,
  onClick,
  onKeyDown,
}: LineRowProps) {
  const { line } = row;
  const { meta, label } = withInstalmentMeta(
    rowText(row, { month, current }),
    instalment,
  );
  const metaRef = useRef<HTMLSpanElement>(null);
  const drop = useFitDrop(metaRef, maxDrop(meta), meta.text);
  const filled = selected || marked;
  const onFill = filled && "text-on-secondary-container!";

  // Named from its content (WCAG 2.5.3, label in name): what is seen is
  // hidden from the tree and the spoken sentence, starting with the name,
  // is read instead.
  const content = (
    <>
      <span aria-hidden="true" className="contents">
        <GroupAvatar color={group.color} icon={group.icon} size="dense" />
        <span
          className={cx(
            "max-w-1/2 shrink-0 truncate text-body-large",
            filled
              ? "text-on-secondary-container"
              : row.archived
                ? "text-on-surface-variant"
                : "text-on-surface",
          )}
        >
          {line.name}
        </span>
        <span
          ref={metaRef}
          className={cx(
            "flex min-w-0 flex-1 items-center gap-1 overflow-hidden whitespace-nowrap text-body-medium",
            filled ? "text-on-secondary-container" : "text-pencil",
          )}
        >
          {metaPieces(meta, drop).map((piece, i) =>
            piece.kind === "text" ? (
              // biome-ignore lint/suspicious/noArrayIndexKey: pieces keep their order
              <span key={i} className="shrink-0 whitespace-pre">
                {piece.text}
              </span>
            ) : (
              <Icon
                key={piece.icon}
                name={piece.icon}
                size={18}
                className="shrink-0"
              />
            ),
          )}
        </span>
        <MoneyText
          cents={row.amount}
          style="pencil"
          inRow
          className={cx("shrink-0", onFill)}
        />
      </span>
      <span className="sr-only">{label}</span>
    </>
  );

  const classes = cx(
    "state-layer flex min-h-list-one-line w-full cursor-pointer items-center gap-3 rounded-small px-4 text-start outline-none focus-visible:outline-2 focus-visible:-outline-offset-2",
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
        className={classes}
      >
        {content}
      </button>
    </li>
  );
}
