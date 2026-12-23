"use client";

import { brandPocket, OBJECTS_COPY, pressLook } from "@pocket/shared";
import Link from "next/link";
import { type ReactNode, useRef } from "react";
import { type AddOffer, SecondAction } from "./add-button-second";
import { cx } from "./cx";
import { Icon } from "./icon";
import { pocketRadius } from "./pocket-shape";
import { pressClasses } from "./press";
import { usePressKey } from "./press-key";
import {
  PlainTooltip,
  TOOLTIP_TRIGGER,
  type TooltipPlacement,
} from "./tooltip";

/** The accessible name in every placement (pocket-controls § Add button). */
export const ADD_BUTTON_NAME = "Ajouter une dépense";
export type AddButtonProps = {
  /**
   * The visible label of the sidebar button, _Ajouter_ (09-content). The
   * FAB has none. The accessible name is always _Ajouter une dépense_.
   */
  label?: string;
  href?: string;
  onClick?: () => void;
  /**
   * What else Add does, behind it: a hold, a hover or arrow up shows them
   * (pocket-objects § Add's shortcuts). They take the tooltip's place.
   */
  offers?: readonly AddOffer[];
  /** `fab`: the 56px pocket (compact and rail); `sidebar`: the full-width 48px pocket with its label. */
  placement: "fab" | "sidebar";
  /**
   * The compact FAB (Home, Activity): the wide pocket with `add` and
   * _Dépense_, which folds to the 56px brand pocket when `collapsed`.
   */
  extended?: boolean;
  /** Folded after a scroll down (see `useCollapseOnScroll`). */
  collapsed?: boolean;
  /** Where the plain tooltip opens: `below` (default), `end` (rail), `aboveEnd` (compact FAB). */
  tooltip?: TooltipPlacement;
  className?: string;
};

// 05-shape-elevation § Drawing it: the FAB is the brand pocket; the sidebar
// button the pocket card at 48px, top corners 12, arc a quarter of its height.
// The extended FAB is the pocket card at 56px: top corners 16, arc a quarter
// of its height (pocket-controls § Add button).
const SHAPE = {
  fab: brandPocket(56),
  extended: { topRadius: 16, depth: 56 / 4 },
  sidebar: { topRadius: 12, depth: 48 / 4 },
} as const;

/** The extended FAB's label (pocket-controls § Add button). */
export const ADD_BUTTON_EXTENDED_LABEL = "Dépense";

/**
 * The app icon as a button (rebrand § Buttons, Add): an Encre pocket with the
 * Surligneur bar across its top and a white `add`, on the primary base.
 * Disabled, and flat, only without `href` or `onClick`. Never disabled
 * offline: Add's save lands in this browser's store and is sent later
 * (pocket-controls § Add button, local-first). The icon-only pocket's
 * tooltip names it.
 */
export function AddButton({
  label = "Ajouter",
  href,
  onClick,
  offers,
  placement,
  extended = false,
  collapsed = false,
  tooltip = "below",
  className,
}: AddButtonProps) {
  const keys = usePressKey();
  const ref = useRef<HTMLAnchorElement & HTMLButtonElement>(null);
  const disabled = !href && !onClick;
  const flat = disabled;
  const second = !flat && offers !== undefined && offers.length > 0;
  const fab = placement === "fab";
  const wide = fab && extended && !collapsed;
  const iconOnly = fab && !wide;
  const classes = cx(
    TOOLTIP_TRIGGER,
    !flat && "group/add",
    "state-layer inline-flex shrink-0 select-none items-center justify-center gap-3 font-medium",
    // The brand fill in both schemes, as the Home lock's dark dock (D16.5).
    flat ? "bg-on-surface/12 text-on-surface/38" : "bg-brand text-on-brand",
    pressClasses(
      pressLook({
        variant: "add",
        pressed: keys.pressed,
        disabled: flat,
        reducedMotion: false,
      }),
    ),
    fab && !extended && "size-fab",
    fab &&
      extended &&
      "h-fab min-w-fab gap-0 px-4 text-label-large motion-safe:transition-[border-radius] motion-safe:duration-(--duration-spatial-default) motion-safe:ease-(--easing-spatial-default)",
    !fab && "h-touch-target w-full px-4 text-label-large",
    // Room for the bar above the pocket.
    "mt-3",
    // The hold is ours: no callout, no page zoom, no link to drag.
    second && "touch-manipulation [-webkit-touch-callout:none]",
    className,
  );
  const style = {
    borderRadius: pocketRadius(
      SHAPE[wide ? "extended" : fab ? "fab" : "sidebar"],
    ),
  };
  const content = (
    <>
      {/* The highlighter bar, tilted as on the app icon, a 2dp seam above the pocket. */}
      <span
        aria-hidden
        className={cx(
          "pointer-events-none absolute inset-x-[6%] -top-3 h-2 rounded-full",
          !flat &&
            "motion-safe:transition-[translate] motion-safe:duration-(--duration-standard-spatial-fast) motion-safe:ease-(--easing-standard-spatial-fast) motion-safe:group-active/add:-translate-y-press-depth motion-safe:group-[.press-down]/add:-translate-y-press-depth",
          // It lifts while the shortcuts show.
          "motion-safe:in-data-second-open:-translate-y-1",
          fab ? "-rotate-4" : "-rotate-1",
          flat ? "bg-on-surface/12" : "bg-hero-swipe",
        )}
      />
      <Icon
        name="add"
        weight="navigation"
        className={
          flat
            ? undefined
            : "motion-safe:rotate-0 motion-safe:transition-[rotate] motion-safe:duration-(--duration-spatial-fast) motion-safe:ease-(--easing-spatial-fast) motion-safe:group-active/add:rotate-12 motion-safe:group-[.press-down]/add:rotate-12"
        }
      />
      {fab && extended ? (
        // The label folds away with the width (spatial-default) and fades
        // (effects-fast); the pocket is redrawn at each width.
        <span
          aria-hidden
          className={cx(
            "grid motion-safe:transition-[grid-template-columns] motion-safe:duration-(--duration-spatial-default) motion-safe:ease-(--easing-spatial-default)",
            wide ? "grid-cols-[1fr]" : "grid-cols-[0fr]",
          )}
        >
          <span
            className={cx(
              "overflow-hidden whitespace-nowrap transition-opacity duration-(--duration-effects-fast) ease-(--easing-effects-fast)",
              wide ? "opacity-100" : "opacity-0",
            )}
          >
            <span className="ps-3">{ADD_BUTTON_EXTENDED_LABEL}</span>
          </span>
        </span>
      ) : fab ? null : (
        label
      )}
      {iconOnly && !second ? (
        <PlainTooltip label={ADD_BUTTON_NAME} placement={tooltip} />
      ) : null}
    </>
  );

  // What a screen reader and a keyboard learn of it: arrow up.
  const hint = second
    ? ({
        "aria-description": OBJECTS_COPY.addMoreHint,
        "aria-keyshortcuts": "ArrowUp",
      } as const)
    : undefined;
  const withSecond = (button: ReactNode) =>
    second ? (
      <SecondAction
        side={fab && tooltip !== "end" ? "above" : "end"}
        addRef={ref}
        offers={offers}
      >
        {button}
      </SecondAction>
    ) : (
      button
    );

  if (href && !flat) {
    // Add must open offline. Ask for the full dialog, even when the
    // surrounding page uses partial prefetching.
    return withSecond(
      <Link
        ref={ref}
        href={href}
        draggable={second ? false : undefined}
        {...hint}
        prefetch={true}
        onNavigate={(event) => {
          // A route prefetched for one page need not be available from
          // the next. The shell can open the same dialog locally.
          if (!onClick || navigator.onLine) return;
          event.preventDefault();
          onClick();
        }}
        aria-label={ADD_BUTTON_NAME}
        data-add-button=""
        className={classes}
        style={style}
        onKeyDown={keys.onKeyDown}
        onKeyUp={keys.onKeyUp}
        onBlur={keys.onBlur}
      >
        {content}
      </Link>,
    );
  }
  return withSecond(
    <button
      ref={ref}
      {...hint}
      type="button"
      aria-label={ADD_BUTTON_NAME}
      disabled={disabled}
      onClick={flat ? undefined : onClick}
      onKeyDown={flat ? undefined : keys.onKeyDown}
      onKeyUp={flat ? undefined : keys.onKeyUp}
      onBlur={keys.onBlur}
      data-add-button=""
      className={classes}
      style={style}
    >
      {content}
    </button>,
  );
}
