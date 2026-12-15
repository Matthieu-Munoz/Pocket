"use client";

import type {
  CSSProperties,
  KeyboardEvent,
  MouseEvent,
  ReactNode,
  Ref,
} from "react";
import { MoneyText } from "@/ui/pocket/money-text";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { amountMatches, splitMatches } from "./highlight";
import { RowAvatarView } from "./row-avatar";
import type { RowView } from "./rows";

/** The highlighter on a search match (patterns § Results): weight +100. */
const MARK = "rounded-[0.125rem] bg-highlight font-medium text-on-highlight";

/** `text` with the matches of `query` marked. */
export function Highlighted({
  text,
  query,
}: {
  text: string;
  query: string;
}): ReactNode {
  if (!query) return text;
  return splitMatches(text, query).map((part, i) =>
    part.match ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: parts keep their order
      <mark key={i} className={MARK}>
        {part.text}
      </mark>
    ) : (
      part.text
    ),
  );
}

export type TransactionRowProps = {
  view: RowView;
  /** The search, for the highlighter (none in the month view). */
  query?: string;
  id?: string;
  selected?: boolean;
  /** The row you come back to, or one restored by _Annuler_. */
  marked?: boolean;
  /** Logged by itself and seen for the first time: the highlighter for 2 s. */
  highlighted?: boolean;
  /** Roving focus: 0 on the active row, −1 on the others. */
  tabIndex?: number;
  ref?: Ref<HTMLDivElement>;
  onClick?: (event: MouseEvent<HTMLDivElement>) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLDivElement>) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  /** Its anchor name, for the `more_vert` placed beside the listbox. */
  style?: CSSProperties;
};

/**
 * One operation in Activity's listbox, the dense web row (activity.md § Web
 * layout): 48px, one line: the avatar, the line name, the description or
 * account with its meta words and icons, the amount (spending sign mode;
 * transfers neutral). What doesn't fit beside the name goes under it, whole,
 * on two lines if it must (more under 390px), and the row grows: _Compte courant_ is never
 * _Compte cou…_ (audit V4), _Virement vers Livret A_ and _Virement vers
 * Voyage_ never both read _Virement vers…_ (G-14). One focus stop that says
 * one sentence; selected or marked: `secondaryContainer`, every part
 * `onSecondaryContainer`. A phone at 200 % (under 300px): the amount under
 * the words, on their edge.
 */
export function TransactionRow({
  view,
  query = "",
  id,
  selected = false,
  marked = false,
  highlighted = false,
  tabIndex = -1,
  ref,
  onClick,
  onKeyDown,
  onFocus,
  onBlur,
  style,
}: TransactionRowProps) {
  const filled = selected || marked;
  const lit = highlighted && !filled;
  const quiet = filled
    ? "text-on-secondary-container"
    : lit
      ? "text-on-highlight"
      : "text-on-surface-variant";
  const amountHit = query !== "" && amountMatches(view.amount.cents, query);
  return (
    <div
      ref={ref}
      id={id}
      role="option"
      aria-selected={selected}
      aria-keyshortcuts="Delete"
      tabIndex={tabIndex}
      onClick={onClick}
      onKeyDown={onKeyDown}
      onFocus={onFocus}
      onBlur={onBlur}
      style={style}
      className={cx(
        "state-layer flex w-full cursor-pointer items-center gap-3 rounded-small ps-4 pe-12 max-[18.75rem]:flex-wrap max-[18.75rem]:gap-x-2 max-[18.75rem]:gap-y-0 max-[18.75rem]:ps-0 max-[18.75rem]:pe-9 text-start outline-none focus-visible:outline-2 focus-visible:-outline-offset-2",
        "min-h-touch-target py-1",
        "transition-[background-color] duration-(--duration-effects-slow) ease-effects-slow",
        filled
          ? "bg-secondary-container focus-visible:outline-on-secondary-container"
          : lit
            ? "bg-highlight focus-visible:outline-primary"
            : "focus-visible:outline-primary",
      )}
    >
      {/* Seen once, said once: the visible parts are hidden from the tree
          and the row's sentence is read instead. */}
      <span aria-hidden="true" className="contents">
        <RowAvatarView avatar={view.avatar} />
        <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 max-[18.75rem]:basis-[calc(100%-2.5rem)]">
          <span
            className={cx(
              "line-clamp-2 max-[24.375rem]:line-clamp-none min-w-0 wrap-break-word text-body-large",
              filled
                ? "text-on-secondary-container"
                : lit
                  ? "text-on-highlight"
                  : "text-on-surface",
            )}
          >
            <Highlighted text={view.primary} query={query} />
          </span>
          {view.secondary.length > 0 ? (
            <span
              className={cx(
                "line-clamp-2 max-[24.375rem]:line-clamp-none min-w-0 wrap-break-word text-body-medium",
                quiet,
              )}
              data-meta=""
            >
              {view.secondary.map((segment, i) => {
                const icon = segment.icon ? (
                  <Icon
                    name={segment.icon}
                    size={18}
                    className="inline-block align-text-bottom"
                  />
                ) : null;
                return (
                  // biome-ignore lint/suspicious/noArrayIndexKey: segments keep their order
                  <span key={i}>
                    {segment.iconBefore && icon ? (
                      <>
                        {icon}
                        {"\u00a0"}
                      </>
                    ) : null}
                    <Highlighted text={segment.text} query={query} />
                    {!segment.iconBefore && icon ? (
                      <>
                        {"\u00a0"}
                        {icon}
                      </>
                    ) : null}
                    {i < view.secondary.length - 1 ? ", " : null}
                  </span>
                );
              })}
            </span>
          ) : null}
        </span>
        <MoneyText
          cents={view.amount.cents}
          sign={view.amount.sign}
          inRow
          className={cx(
            "shrink-0 max-[18.75rem]:ms-10",
            amountHit && MARK,
            filled
              ? "text-on-secondary-container!"
              : amountHit || lit
                ? "text-on-highlight!"
                : view.amount.neutral && "text-on-surface-variant!",
          )}
        />
      </span>
      <span className="sr-only">{view.label}</span>
    </div>
  );
}
