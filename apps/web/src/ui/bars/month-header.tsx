"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { afterCloseHref } from "@/ui/activity/query";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { TOOLTIPS_END } from "@/ui/system/tooltip";
import { BackToNowAccessory, BackToNowButton } from "./back-to-now";
import { MonthCapsule } from "./month-capsule";
import {
  MonthHeading,
  type MonthNav,
  monthSteps,
  useMonthWords,
  useRangeSync,
} from "./month-heading";
import { ScrollFlags } from "./scroll-flags";

export type { MonthNav } from "./month-heading";

/**
 * Below 600px the header bleeds to the window's edges over the page's 16px
 * padding; from 600px it is the page header, in the page's column.
 */
const BLEED = "-mx-4 medium:mx-0";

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
    <p className="flex pb-2 medium:-mt-4 medium:pb-4">
      <Link
        href={afterCloseHref(nav.month)}
        className="state-layer -mx-1 flex min-h-6 items-center gap-1 rounded-small px-1 text-label-small text-on-surface-variant underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-primary"
      >
        <Icon name="edit_calendar" size={18} />
        {text.note}
      </Link>
    </p>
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
 * the text is large (the row narrower than 22rem), the capsule goes to a
 * second row with the actions, so the name keeps the whole first row.
 * From 600px: the page header, name in headlineLarge, the
 * capsule at the end of the row before the actions, then _Revenir à
 * décembre_ while away (no dock there to carry the accessory).
 */
export function HomeHeader({
  nav,
  actions,
}: {
  nav: MonthNav;
  actions?: ReactNode;
}) {
  return (
    <>
      <header
        className={cx(
          "month-header group/mh @container sticky top-0 z-30 flex min-h-month-header items-center bg-surface ps-4 pe-1 max-medium:data-compact:min-h-month-header-compact medium:static medium:bg-transparent medium:px-0 medium:pt-10 medium:pb-6",
          BLEED,
        )}
      >
        <ScrollFlags />
        <div className="grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-x-1.5 @max-[22rem]:grid-cols-[minmax(0,1fr)_auto] @max-[22rem]:gap-y-2 @max-[22rem]:py-1">
          <h1 className="col-start-1 row-start-1 flex min-w-0 @max-[22rem]:col-span-2">
            <MonthHeading nav={nav} variant="home" />
          </h1>
          <div className="col-start-2 row-start-1 flex items-center gap-2 @max-[22rem]:col-start-1 @max-[22rem]:row-start-2 @max-[22rem]:justify-self-end">
            <Capsule nav={nav} />
            <BackToNowButton nav={nav} />
          </div>
          {actions ? (
            <div
              className={cx(
                "col-start-3 row-start-1 flex items-center @max-[22rem]:col-start-2 @max-[22rem]:row-start-2",
                TOOLTIPS_END,
              )}
            >
              {actions}
            </div>
          ) : null}
        </div>
      </header>
      <MonthNote nav={nav} />
      <BackToNowAccessory nav={nav} />
    </>
  );
}

/**
 * Activité's and Plan's header (bars spec § Header, Activité and Plan):
 * the 56px title row (headlineSmall, no swipe; headlineLarge from 600px),
 * which scrolls away and fades past 24px, then the sticky month strip (54px
 * minimum): the heading (titleMedium; titleLarge from 600px), which grows,
 * and the capsule, which wraps under the name only when they don't fit.
 * From 600px the row ends with _Revenir à décembre_ while away. Without
 * `nav` (Activité while searching) there is no strip.
 *
 * Both rows are children of the page's column (a fragment), so the strip
 * stays stuck the whole way down.
 */
export function PageMonthHeader({
  title,
  actions,
  nav,
}: {
  title: string;
  actions?: ReactNode;
  nav?: MonthNav;
}) {
  return (
    <>
      <div
        className={cx(
          "title-row flex h-top-app-bar-compact items-center gap-1 ps-4 pe-1 max-[18.75rem]:h-auto max-[18.75rem]:min-h-top-app-bar-compact max-[18.75rem]:flex-wrap medium:h-auto medium:px-0 medium:pt-10",
          nav ? "medium:pb-2" : "medium:pb-6",
          BLEED,
        )}
      >
        <ScrollFlags />
        <h1 className="min-w-0 flex-1 truncate max-[18.75rem]:flex-auto max-[18.75rem]:whitespace-normal text-headline-small text-on-surface medium:text-headline-large">
          {title}
        </h1>
        {actions ? (
          <div className={cx("flex shrink-0 items-center", TOOLTIPS_END)}>
            {actions}
          </div>
        ) : null}
      </div>
      {nav ? (
        <>
          <div
            className={cx(
              "month-header group/mh sticky top-0 z-30 flex min-h-month-strip flex-wrap items-center gap-x-2 bg-surface ps-4 pe-4 pb-1.5 medium:static medium:bg-transparent medium:px-0 medium:pb-6",
              BLEED,
            )}
          >
            <ScrollFlags />
            <div className="flex min-w-0 flex-[1_1_auto]">
              <MonthHeading nav={nav} variant="strip" />
            </div>
            <Capsule nav={nav} className="ms-auto" />
            <BackToNowButton nav={nav} />
          </div>
          <MonthNote nav={nav} />
          <BackToNowAccessory nav={nav} />
        </>
      ) : null}
    </>
  );
}

/**
 * A title with a line under it and no month (bars spec § Header, Comptes):
 * one 66px row, the title in headlineSmall (headlineLarge from 600px) with
 * _Soldes au 10 déc._ under it, then the range line's sync segment
 * (_· hors ligne_, _· envoi…_; `useRangeSync`).
 */
export function TitleHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle: string;
  actions?: ReactNode;
}) {
  const status = useRangeSync();
  return (
    <header
      className={cx(
        "flex min-h-month-header items-center gap-1.5 ps-4 pe-1 max-[18.75rem]:flex-wrap medium:px-0 medium:pt-10 medium:pb-6",
        BLEED,
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col max-[18.75rem]:flex-auto">
        <h1 className="truncate max-[24.375rem]:whitespace-normal text-headline-small text-on-surface medium:text-headline-large">
          {title}
        </h1>
        <p className="truncate max-[24.375rem]:whitespace-normal text-body-small text-on-surface-variant medium:text-body-medium">
          {status ? `${subtitle} · ${status}` : subtitle}
        </p>
      </div>
      {actions ? (
        <div className={cx("flex shrink-0 items-center", TOOLTIPS_END)}>
          {actions}
        </div>
      ) : null}
    </header>
  );
}
