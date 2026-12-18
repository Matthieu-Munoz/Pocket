"use client";

import {
  type IsoDate,
  type MonthKey,
  monthOf,
  monthSwitcherText,
  POCKET_TIME_ZONE,
  todayIn,
} from "@pocket/shared";
import { useSyncExternalStore } from "react";
import { usePinnedToday } from "@/local/react";
import { cx } from "@/ui/system/cx";
import { BAR_BUTTON_END, BAR_ICON_END } from "@/ui/system/header-end";
import {
  HEADER_ACTIONS,
  HEADER_CAPSULE,
  HEADER_GRID,
  HEADER_ROW,
  HEADER_TITLE,
} from "./month-header";

const BLOCK = "rounded-medium bg-surface-container-high";

const still = () => () => {};
/** The browser's day; on the server (a prerender reads no clock) none. */
const browserToday = () => todayIn(POCKET_TIME_ZONE, new Date());
const serverToday = () => null;

/** One action the loaded header ends with: an icon button, or a labelled one (`wide`, Plan's _+ Ligne_). */
export type HeaderActionBlock = { wide?: boolean; className?: string };

/**
 * The month header while a month screen loads (findings ledger WS-11,
 * RC12; patterns § Loading: the header is real from the first frame): the
 * same row and grid as `HomeHeader`, the month's name from the clock (or
 * `month`; a prerender has no clock, so the server draws a block the name's
 * size until the browser hydrates), in the heading's own type, then the capsule's two keys and the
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
  // The E2E suite's pinned day, else the browser's clock once hydrated.
  const pinned = usePinnedToday();
  const clock = useSyncExternalStore(still, browserToday, serverToday);
  const today = pinned ?? clock;
  const shown = month ?? (today ? monthOf(today) : null);
  const title = shown
    ? monthSwitcherText(
        shown,
        month ? (`${month}-01` as IsoDate) : (today as IsoDate),
        // The calendar month: the start day comes with the data.
        [{ fromMonth: shown, startDay: 1 }],
      ).title
    : null;
  return (
    <header className={HEADER_ROW}>
      <div className={HEADER_GRID}>
        <h1 className={HEADER_TITLE}>
          {title ? (
            <span className="truncate text-headline-small text-on-surface medium:text-headline-large">
              {title}
            </span>
          ) : (
            // Before the clock: a block the name's size.
            <span
              aria-hidden
              className={cx("my-1 h-8 w-36 max-w-full", BLOCK)}
            />
          )}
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
                    ? cx(BAR_BUTTON_END, "h-button w-24")
                    : cx(BAR_ICON_END, "size-button"),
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
