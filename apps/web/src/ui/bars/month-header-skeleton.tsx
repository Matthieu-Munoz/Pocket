"use client";

import {
  type IsoDate,
  type MonthKey,
  monthOf,
  monthSwitcherText,
} from "@pocket/shared";
import { useToday } from "@/local/react";
import { cx } from "@/ui/system/cx";
import {
  HEADER_ACTIONS,
  HEADER_CAPSULE,
  HEADER_GRID,
  HEADER_ROW,
  HEADER_TITLE,
} from "./month-header";

const BLOCK = "rounded-medium bg-surface-container-high";

/** One action the loaded header ends with: an icon button, or a labelled one (`wide`, Plan's _+ Ligne_). */
export type HeaderActionBlock = { wide?: boolean; className?: string };

/**
 * The month header while a month screen loads (findings ledger WS-11,
 * RC12; patterns § Loading: the header is real from the first frame): the
 * same row and grid as `HomeHeader`, the month's name from the clock (or
 * `month`), in the heading's own type, then the capsule's two keys and the
 * actions as still blocks. Nothing in it can be pressed yet.
 */
export function MonthHeaderSkeleton({
  month,
  actions = [],
}: {
  /** Else the calendar month of today (Paris, or the E2E pinned day). */
  month?: MonthKey;
  actions?: readonly HeaderActionBlock[];
}) {
  const today = useToday();
  const shown = month ?? monthOf(today);
  const { title } = monthSwitcherText(
    shown,
    month ? (`${month}-01` as IsoDate) : today,
    // The calendar month: the start day comes with the data.
    [{ fromMonth: shown, startDay: 1 }],
  );
  return (
    <header className={HEADER_ROW}>
      <div className={HEADER_GRID}>
        <h1 className={HEADER_TITLE}>
          <span
            suppressHydrationWarning
            className="truncate text-headline-small text-on-surface medium:text-headline-large"
          >
            {title}
          </span>
        </h1>
        <div aria-hidden className={cx(HEADER_CAPSULE, "gap-1.5")}>
          {[0, 1].map((key) => (
            <span
              key={key}
              className={cx(
                "w-month-capsule-button-width h-month-capsule-button-height",
                BLOCK,
              )}
            />
          ))}
        </div>
        {actions.length > 0 ? (
          <div aria-hidden className={HEADER_ACTIONS}>
            {actions.map((action, i) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: still blocks
                key={i}
                data-action-block=""
                className={cx(
                  "rounded-full bg-surface-container-high",
                  action.wide
                    ? "me-2 h-button w-24 medium:me-0"
                    : "size-button",
                  action.className,
                )}
              />
            ))}
          </div>
        ) : null}
      </div>
    </header>
  );
}
