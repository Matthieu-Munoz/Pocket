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
 * transfers neutral). Below medium a transfer's name takes the line alone,
 * on two lines if it must, over its accounts: _Virement vers Livret A_ and
 * _Virement vers Voyage_ never both read _Virement vers…_ (G-14). One focus
 * stop that says one sentence; selected or
 * marked: `secondaryContainer`, every part `onSecondaryContainer`.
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
  const transfer = view.avatar.kind === "transfer";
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
        "state-layer flex w-full cursor-pointer items-center gap-3 rounded-small ps-4 pe-12 text-start outline-none focus-visible:outline-2 focus-visible:-outline-offset-2",
        transfer
          ? "min-h-touch-target max-medium:py-1 medium:h-touch-target"
          : "h-touch-target",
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
        <span
          className={
            transfer
              ? "flex min-w-0 flex-1 flex-col medium:contents"
              : "contents"
          }
        >
          <span
            className={cx(
              "text-body-large",
              transfer
                ? "wrap-break-word max-medium:line-clamp-2 medium:max-w-2/5 medium:shrink-0 medium:truncate"
                : "max-w-2/5 shrink-0 truncate",
              filled
                ? "text-on-secondary-container"
                : lit
                  ? "text-on-highlight"
                  : "text-on-surface",
            )}
          >
            <Highlighted text={view.primary} query={query} />
          </span>
          <span
            className={cx(
              "flex min-w-0 items-center overflow-hidden whitespace-nowrap text-body-medium",
              transfer ? "medium:flex-1" : "flex-1",
              quiet,
            )}
          >
            {view.secondary.map((segment, i) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: segments keep their order
                key={i}
                className={cx(
                  "inline-flex min-w-0 items-center gap-1",
                  i === view.secondary.length - 1 ? "truncate" : "shrink-0",
                )}
              >
                {segment.icon && segment.iconBefore ? (
                  <Icon name={segment.icon} size={18} className="shrink-0" />
                ) : null}
                <span className="truncate whitespace-pre">
                  <Highlighted text={segment.text} query={query} />
                  {i < view.secondary.length - 1 && !segment.icon ? ", " : ""}
                </span>
                {segment.icon && !segment.iconBefore ? (
                  <Icon name={segment.icon} size={18} className="shrink-0" />
                ) : null}
                {i < view.secondary.length - 1 && segment.icon ? (
                  <span className="whitespace-pre">, </span>
                ) : null}
              </span>
            ))}
          </span>
        </span>
        <MoneyText
          cents={view.amount.cents}
          sign={view.amount.sign}
          inRow
          className={cx(
            "shrink-0",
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
