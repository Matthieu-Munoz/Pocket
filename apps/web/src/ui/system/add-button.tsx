"use client";

import { brandPocket, pressLook } from "@pocket/shared";
import Link from "next/link";
import { useId } from "react";
import { useOnline } from "@/ui/pocket/use-online";
import { cx } from "./cx";
import { Icon } from "./icon";
import { pocketRadius } from "./pocket-shape";
import { pressClasses } from "./press";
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
  /** Where the plain tooltip opens: `below` (default), `end` (rail), `aboveEnd` (compact FAB). */
  tooltip?: TooltipPlacement;
  className?: string;
};

// 05-shape-elevation § Drawing it: the FAB is the brand pocket; the sidebar
// button the pocket card at 48px, top corners 12, arc a quarter of its height.
const SHAPE = {
  fab: brandPocket(56),
  sidebar: { topRadius: 12, depth: 48 / 4 },
} as const;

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
  tooltip = "below",
  className,
}: AddButtonProps) {
  const online = useOnline();
  const tipId = useId();
  const offline = !online;
  const disabled = !href && !onClick;
  const flat = disabled || offline;
  const fab = placement === "fab";
  const classes = cx(
    TOOLTIP_TRIGGER,
    "state-layer inline-flex shrink-0 select-none items-center justify-center gap-3 font-medium",
    flat ? "bg-on-surface/12 text-on-surface/38" : "bg-primary text-on-primary",
    pressClasses(
      pressLook({
        variant: "add",
        pressed: false,
        disabled: flat,
        reducedMotion: false,
      }),
    ),
    fab ? "size-fab" : "h-touch-target w-full px-4 text-label-large",
    // Room for the bar above the pocket.
    "mt-3",
    className,
  );
  const style = { borderRadius: pocketRadius(SHAPE[placement]) };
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
      {fab ? null : label}
      {offline ? (
        <PlainTooltip
          id={tipId}
          label={ADD_BUTTON_OFFLINE}
          placement={tooltip}
        />
      ) : fab ? (
        <PlainTooltip label={ADD_BUTTON_NAME} placement={tooltip} />
      ) : null}
    </>
  );

  if (href && !flat) {
    return (
      <Link
        href={href}
        aria-label={ADD_BUTTON_NAME}
        className={classes}
        style={style}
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
      className={classes}
      style={style}
    >
      {content}
    </button>
  );
}
