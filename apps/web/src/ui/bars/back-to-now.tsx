"use client";

import { backToNowLabel } from "@pocket/shared";
import Link from "next/link";
import { type Ref, useLayoutEffect, useRef } from "react";
import { Button } from "@/ui/system/button";
import { cx } from "@/ui/system/cx";
import { Icon } from "@/ui/system/icon";
import { Reveal } from "@/ui/system/reveal";
import { cameBack } from "@/ui/system/screen-arrival-logic";
import { useShownMark } from "@/ui/system/use-shown-mark";
import type { MonthNav } from "./month-heading";

/** Where the current month is: a link, or the kit's button. */
function toNow(
  nav: MonthNav,
):
  | { href: string; onClick?: undefined }
  | { href?: undefined; onClick: () => void } {
  return nav.hrefFor
    ? { href: nav.hrefFor(nav.current) }
    : { onClick: () => nav.onChange?.(nav.current) };
}

/**
 * The back-to-now accessory (bars spec § Back-to-now accessory): below
 * 600px, a 40px tonal pill centred 12px above the dock, _Revenir à
 * décembre_, while the page shows another month. It rises in (fade, 10px up)
 * and goes back the same way: it stays mounted on the current month, hidden
 * and inert, so it can leave. `data-back-to-now` (only while it shows) makes
 * room for it: the page's bottom padding and the snackbar's place
 * (navigation-shell, snackbar). Where the browser's Back leads, all of it is
 * in its place at once (M6).
 */
export function BackToNowAccessory({ nav }: { nav: MonthNav }) {
  const shown = nav.month !== nav.current;
  const ref = useRef<HTMLElement>(null);
  useShownMark(ref, "data-back-to-now", shown);
  const was = useRef(shown);
  useLayoutEffect(() => {
    if (was.current === shown) return;
    was.current = shown;
    if (!cameBack()) return;
    const moved = [ref.current, document.querySelector(".pocket-snacks")];
    for (const el of moved)
      if (el instanceof HTMLElement) {
        el.style.transition = "none";
        void el.offsetWidth;
        el.style.removeProperty("transition");
      }
  }, [shown]);
  const state = shown
    ? { "data-back-to-now": "" }
    : { "aria-hidden": true, inert: true, tabIndex: -1 };
  const label = backToNowLabel(nav.today, nav.rules);
  const classes =
    "pocket-accessory state-layer fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+--spacing(4)+var(--spacing-dock)+--spacing(3)+var(--dock-lift))] z-(--z-dock) mx-auto flex min-h-month-capsule w-fit max-w-[calc(100%_-_--spacing(8))] items-center gap-1.5 rounded-full bg-primary-container ps-3 pe-4 text-label-large text-on-primary-container shadow-level1 medium:hidden";
  const content = (
    <>
      <Icon name="undo" size={20} />
      {label}
    </>
  );
  const to = toNow(nav);
  return to.href !== undefined ? (
    <Link
      {...state}
      ref={ref as Ref<HTMLAnchorElement>}
      href={to.href}
      className={classes}
    >
      {content}
    </Link>
  ) : (
    <button
      type="button"
      {...state}
      ref={ref as Ref<HTMLButtonElement>}
      onClick={to.onClick}
      className={classes}
    >
      {content}
    </button>
  );
}

/**
 * From 600px there is no dock to carry the accessory: the month row ends
 * with the text button _Revenir à décembre_ (bars spec § Web). It fades as
 * its room opens, so the capsule before it glides rather than jumps.
 */
export function BackToNowButton({
  nav,
  className,
}: {
  nav: MonthNav;
  className?: string;
}) {
  return (
    <Reveal
      as="span"
      across
      atOnce={cameBack() && "both"}
      show={nav.month !== nav.current}
      className={cx(
        "whitespace-nowrap [--reveal-gap:--spacing(2)] max-medium:hidden!",
        className,
      )}
    >
      <Button variant="text" {...toNow(nav)}>
        {backToNowLabel(nav.today, nav.rules)}
      </Button>
    </Reveal>
  );
}
