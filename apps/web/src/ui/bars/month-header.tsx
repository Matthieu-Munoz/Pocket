"use client";

import type { ReactNode } from "react";
import { afterCloseHref } from "@/ui/activity/query";
import { cx } from "@/ui/system/cx";
import { TOOLTIPS_END } from "@/ui/system/tooltip";
import { BackToNowAccessory, BackToNowButton } from "./back-to-now";
import { ClosedMonthNote } from "./closed-month-note";
import { MonthCapsule } from "./month-capsule";
import {
  MonthHeading,
  type MonthNav,
  monthSteps,
  useMonthWords,
} from "./month-heading";
import { ScrollFlags } from "./scroll-flags";

export type { MonthNav } from "./month-heading";

/**
 * Below 600px the header bleeds to the window's edges over the page's 16px
 * padding; from 600px it is the page header, in the page's column.
 */
const BLEED = "-mx-4 medium:mx-0";

/**
 * The month header's row and its grid (bars spec § Header), shared with
 * `MonthHeaderSkeleton` so the loading frame is the same row. Below the
 * narrow container (300px: a 360 phone's 340px row splits only from 115 %
 * text, WT1) the capsule and the actions go to a second row.
 */
export const HEADER_ROW = cx(
  "month-header group/mh @container sticky top-0 z-(--z-sticky) flex min-h-month-header items-center bg-surface ps-4 pe-1 max-medium:data-compact:min-h-month-header-compact medium:static medium:bg-transparent medium:px-0 medium:pt-10 medium:pb-6",
  BLEED,
);
export const HEADER_GRID =
  "grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center @max-narrow:grid-cols-[minmax(0,1fr)_auto] @max-narrow:gap-y-2 @max-narrow:py-1";
export const HEADER_TITLE =
  "col-start-1 row-start-1 flex min-w-0 @max-narrow:col-span-2";
export const HEADER_CAPSULE =
  "col-start-2 row-start-1 ms-1 flex items-center gap-2 compact-small:ms-1.5 @max-narrow:col-start-1 @max-narrow:row-start-2 @max-narrow:justify-self-end";
/**
 * 6px before the action (4 under 390px, where _Novembre_ needs the room): one
 * hidden at this width leaves none, so the capsule ends on the column (FX-04).
 */
export const HEADER_ACTIONS =
  "col-start-3 row-start-1 flex items-center *:first:ms-1 compact-small:*:first:ms-1.5 @max-narrow:col-start-2 @max-narrow:row-start-2";

/**
 * With two actions, a phone under 390 has no room left for _Septembre_ and
 * its closed mark: the second row starts there, as large text makes it.
 */
const CROWDED = {
  grid: "max-compact-small:grid-cols-[minmax(0,1fr)_auto] max-compact-small:gap-y-2 max-compact-small:py-1",
  title: "max-compact-small:col-span-2",
  capsule:
    "max-compact-small:col-start-1 max-compact-small:row-start-2 max-compact-small:justify-self-end",
  actions: "max-compact-small:col-start-2 max-compact-small:row-start-2",
};

/**
 * The line under the header, first in the content: _Mois à venir :
 * seulement le plan._, or _Modifié après clôture : −12 €_ (pocket-components
 * § Month switcher), a link to the operations added after the close
 * (_Ajoutée après clôture_, wave 5d decision 1).
 */
function MonthNote({ nav }: { nav: MonthNav }) {
  const { text } = useMonthWords(nav);
  if (!text.note) return null;
  if (text.isFuture) {
    if (nav.started) return null;
    return (
      <p className="flex items-center gap-1 pb-2 text-label-small text-on-surface-variant medium:-mt-4 medium:pb-4">
        {text.note}
      </p>
    );
  }
  return (
    <ClosedMonthNote
      href={afterCloseHref(nav.month)}
      text={text.note}
      className="pb-2 medium:-mt-4 medium:pb-4"
    />
  );
}

function Capsule({ nav, className }: { nav: MonthNav; className?: string }) {
  return (
    <MonthCapsule
      {...monthSteps(nav)}
      hrefFor={nav.hrefFor}
      onChange={nav.onChange}
      className={cx(TOOLTIPS_END, className)}
    />
  );
}

/**
 * Accueil's header (bars spec § Header, Accueil). Below 600px: a sticky
 * 66px row (16px start, 4px end, 6px gaps) with the month heading, the
 * capsule and the actions; once content is under it, it eases to 58px, the
 * name to 21/26 and the range hides, its sync state staying as an icon
 * beside the name. It keeps the page's colour, over a short fade. When
 * the text is large (the row narrower than the narrow container, 300px:
 * from 115 % text on a 360 phone), the capsule goes to a
 * second row with the actions, so the name keeps the whole first row.
 * From 600px: the page header, name in headlineLarge, the
 * capsule at the end of the row before the actions, then _Revenir à
 * décembre_ while away (no dock there to carry the accessory).
 */
export function HomeHeader({
  nav,
  actions,
  showMonthNote = false,
  search,
  searching,
  swaps,
  crowded = false,
}: {
  nav: MonthNav;
  actions?: ReactNode;
  /** Plan keeps its month note here. Home has its own closed-month summary. */
  showMonthNote?: boolean;
  search?: ReactNode;
  searching?: boolean;
  /**
   * On a phone a search bar takes its place, and gives it back: under a
   * `RowFades`, the two cross-fade.
   */
  swaps?: boolean;
  /** Two actions rather than one on a phone. */
  crowded?: boolean;
}) {
  return (
    <>
      <header
        data-row-part={swaps === undefined ? undefined : ""}
        data-row-swap={swaps ? "" : undefined}
        className={HEADER_ROW}
      >
        <ScrollFlags />
        <div className={cx(HEADER_GRID, crowded && CROWDED.grid)}>
          <h1 className={cx(HEADER_TITLE, crowded && CROWDED.title)}>
            {searching ? (
              <span className="text-headline-large">Tous les mois</span>
            ) : (
              <MonthHeading nav={nav} variant="home" />
            )}
          </h1>
          <div className={cx(HEADER_CAPSULE, crowded && CROWDED.capsule)}>
            {search}
            <Capsule
              nav={searching ? { ...nav, min: nav.month, max: nav.month } : nav}
            />
            {!searching && <BackToNowButton nav={nav} />}
          </div>
          {actions ? (
            <div
              className={cx(
                HEADER_ACTIONS,
                TOOLTIPS_END,
                crowded && CROWDED.actions,
              )}
            >
              {actions}
            </div>
          ) : null}
        </div>
      </header>
      {showMonthNote && !searching ? <MonthNote nav={nav} /> : null}
      {!searching && <BackToNowAccessory nav={nav} />}
    </>
  );
}
