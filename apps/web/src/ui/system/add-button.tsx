"use client";

import { brandPocket, pressLook } from "@pocket/shared";
import Link from "next/link";
import { useId } from "react";
import { useOnline } from "@/ui/pocket/use-online";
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
/** Why it is disabled offline (09-content: a feature that needs a connection). */
export const ADD_BUTTON_OFFLINE = "Disponible en ligne";

export type AddButtonProps = {
  /**
   * The visible label of the sidebar button, _Ajouter_ (09-content). The
   * FAB has none. The accessible name is always _Ajouter une dépense_.
   */
  label?: string;
  href?: string;
  onClick?: () => void;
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
 * Disabled, and flat, without `href` or `onClick`, and while the browser is
 * offline: the web saves nothing offline (patterns § Web: online only).
 * Offline it stays focusable (`aria-disabled`) so its tooltip, _Disponible
 * en ligne_, can say why. The icon-only pocket's tooltip names it.
 */
export function AddButton({
  label = "Ajouter",
  href,
  onClick,
  placement,
  extended = false,
  collapsed = false,
  tooltip = "below",
  className,
}: AddButtonProps) {
  const online = useOnline();
  const keys = usePressKey();
  const tipId = useId();
  const offline = !online;
  const disabled = !href && !onClick;
  const flat = disabled || offline;
  const fab = placement === "fab";
  const wide = fab && extended && !collapsed;
  const iconOnly = fab && !wide;
  const classes = cx(
    TOOLTIP_TRIGGER,
    "state-layer inline-flex shrink-0 select-none items-center justify-center gap-3 font-medium",
    flat ? "bg-on-surface/12 text-on-surface/38" : "bg-primary text-on-primary",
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
          fab ? "-rotate-4" : "-rotate-1",
          flat ? "bg-on-surface/12" : "bg-hero-swipe",
        )}
      />
      <Icon name="add" weight="navigation" />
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
      {offline ? (
        <PlainTooltip
          id={tipId}
          label={ADD_BUTTON_OFFLINE}
          placement={tooltip}
        />
      ) : iconOnly ? (
        <PlainTooltip label={ADD_BUTTON_NAME} placement={tooltip} />
      ) : null}
    </>
  );

  if (href && !flat) {
    return (
      <Link
        href={href}
        aria-label={ADD_BUTTON_NAME}
        data-add-button=""
        className={classes}
        style={style}
        onKeyDown={keys.onKeyDown}
        onKeyUp={keys.onKeyUp}
        onBlur={keys.onBlur}
      >
        {content}
      </Link>
    );
  }
  return (
    <button
      type="button"
      aria-label={ADD_BUTTON_NAME}
      disabled={disabled && !offline}
      aria-disabled={offline || undefined}
      aria-describedby={offline ? tipId : undefined}
      onClick={flat ? undefined : onClick}
      onKeyDown={flat ? undefined : keys.onKeyDown}
      onKeyUp={flat ? undefined : keys.onKeyUp}
      onBlur={keys.onBlur}
      data-add-button=""
      className={classes}
      style={style}
    >
      {content}
    </button>
  );
}
