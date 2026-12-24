"use client";

import { pressLook } from "@pocket/shared";
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useOnline } from "@/ui/pocket/use-online";
import { cx } from "./cx";
import { Icon } from "./icon";
import type { IconName } from "./icon-names";
import { pressClasses } from "./press";
import { usePressKey } from "./press-key";
import { ButtonProgress } from "./progress";
import { webSpring } from "./web-motion";

/** The saving state's announcement (09-content § Forms). */
export const SAVING = "Enregistrement…";

export type ButtonVariant = "primary" | "secondary" | "tonal" | "text";

// Rebrand § Buttons: pills; primary and secondary sit on a press base.
const VARIANTS: Record<ButtonVariant, string> = {
  primary: "bg-primary text-on-primary",
  secondary:
    "border-(length:--spacing-field-border) border-primary bg-field text-primary",
  tonal: "bg-primary-container text-on-primary-container",
  text: "text-primary",
};

const DISABLED: Record<ButtonVariant, string> = {
  primary: "disabled:bg-on-surface/12 disabled:text-on-surface/38",
  secondary:
    "disabled:border-on-surface/12 disabled:bg-transparent disabled:text-on-surface/38",
  tonal: "disabled:bg-on-surface/12 disabled:text-on-surface/38",
  text: "disabled:text-on-surface/38",
};

/**
 * The text button's colour: `onBrand` on the Home hero card, its label, icon,
 * state layer and focus ring in `pocket.onBrand` (pocket-controls § On a
 * brand surface). Pills ignore it: they never sit on the brand card.
 */
export type ButtonTone = "default" | "onBrand" | "muted";

const ON_BRAND =
  "text-on-brand focus-visible:outline-on-brand disabled:text-on-brand/38";

/** `muted`: a secondary text button in `onSurfaceVariant` (a pending row's _Ignorer_). */
const MUTED = "text-on-surface-variant disabled:text-on-surface/38";

export type ButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> & {
  variant?: ButtonVariant;
  /** `onBrand`: a text button on the hero card. */
  tone?: ButtonTone;
  /**
   * Medium (56dp): the single bottom action of a full-screen flow. `object`:
   * on a slip, in an opened bar or in an object's sheet (pocket-objects).
   */
  size?: "small" | "medium" | "object";
  icon?: IconName;
  children: ReactNode;
  /** Shows the progress in place of the icon, or of the label when there is
   * no icon; the button keeps its width either way. A button given this prop
   * (true or false) also carries a polite live region that says
   * _Enregistrement…_ once while it saves (patterns § Saving states). */
  loading?: boolean;
  /** Disabled while the browser is offline (patterns § Web: online only). */
  writes?: boolean;
  /** Destructive label in `error`: text buttons in dialogs only. */
  destructive?: boolean;
  fullWidth?: boolean;
  /**
   * A text button whose label sits on the column edge: its start (or end)
   * margin is minus its own padding, at every width (RC19).
   */
  flush?: ButtonFlush;
  /** Renders a link styled as the button. */
  href?: string;
};

export type ButtonFlush = "start" | "end";

const FLUSH: Record<
  NonNullable<ButtonProps["size"]> | "objectPill",
  Record<ButtonFlush, string>
> = {
  small: { start: "-ms-4 max-narrow:-ms-3", end: "-me-4 max-narrow:-me-3" },
  medium: { start: "-ms-6 max-narrow:-ms-3", end: "-me-6 max-narrow:-me-3" },
  object: { start: "-ms-2.5", end: "-me-2.5" },
  objectPill: { start: "-ms-4.5", end: "-me-4.5" },
};

/**
 * The margin that puts a button's label on the column edge: minus its
 * inline padding (the same at a phone at 200 %, where it narrows). For a
 * row of text buttons that wraps, put it on the row.
 */
export function flushClasses(
  side: ButtonFlush,
  size: NonNullable<ButtonProps["size"]> = "small",
  variant: ButtonVariant = "text",
): string {
  const key = size === "object" && variant !== "text" ? "objectPill" : size;
  return FLUSH[key][side];
}

/**
 * The classes of a button (or a link drawn as one). A disabled button is
 * flat: no base, no travel (pressLook).
 */
export function buttonClasses({
  variant = "primary",
  tone = "default",
  size = "small",
  destructive = false,
  fullWidth = false,
  flush,
  disabled = false,
  pressed = false,
  className,
}: Pick<
  ButtonProps,
  | "variant"
  | "tone"
  | "size"
  | "destructive"
  | "fullWidth"
  | "flush"
  | "disabled"
  | "className"
> & {
  /** Held down from the keyboard (Enter): the pressed look. */
  pressed?: boolean;
}) {
  const press = pressClasses(
    pressLook({ variant, pressed, disabled, reducedMotion: false }),
  );
  return cx(
    "state-layer inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-full whitespace-nowrap",
    size === "medium"
      ? "h-button-medium px-6 text-title-medium font-medium in-[.pocket-dialog]:min-h-button-medium"
      : "h-button in-[.pocket-dialog]:min-h-button",
    size === "small" && "px-4 text-label-large font-medium",
    size === "object" &&
      cx("text-object-label", variant === "text" ? "px-2.5" : "px-4.5"),
    // In a dialog a label too long for the row wraps, and the pill grows
    // (_Prendre 20 € sur_ a long line name; system-components § Dialogs).
    "in-[.pocket-dialog]:h-auto in-[.pocket-dialog]:max-w-full in-[.pocket-dialog]:py-2 in-[.pocket-dialog]:whitespace-normal",
    // A phone at 200 % (under 300px): the same, anywhere.
    size === "medium"
      ? "max-narrow:min-h-button-medium"
      : "max-narrow:min-h-button",
    "max-narrow:h-auto max-narrow:max-w-full max-narrow:shrink max-narrow:px-3 max-narrow:py-1 max-narrow:whitespace-normal",
    variant === "text" && tone === "onBrand"
      ? ON_BRAND
      : variant === "text" && tone === "muted" && !destructive
        ? MUTED
        : cx(
            destructive && variant === "text"
              ? "text-error"
              : VARIANTS[variant],
            size === "object" ? "disabled:opacity-42" : DISABLED[variant],
            // Its base's room stays, so nothing moves as it comes alive.
            size === "object" &&
              disabled &&
              variant === "primary" &&
              "mb-press-depth",
          ),
    // The press base carries the 48px touch target; the rest get their own.
    press || "touch-target",
    // Coming alive, or not: the colours fade; the travel is the press's.
    !press.includes("press-animate") && "become",
    fullWidth && "w-full",
    flush && flushClasses(flush, size, variant),
    className,
  );
}

/**
 * React focuses an `autoFocus` button as it mounts and writes no attribute:
 * in a dialog still closed, nothing happens then, and `showModal()` has
 * nothing to look for. It finds this one.
 */
const markAutoFocus = (button: HTMLButtonElement | null) => {
  button?.setAttribute("autofocus", "");
  return () => button?.removeAttribute("autofocus");
};

/**
 * Pocket's button: primary (Encre pill on its base), secondary (white pill,
 * Encre border, on the Encre base), tonal, text (rebrand § Buttons). Fires
 * on release; sliding off cancels.
 */
export function Button({
  variant = "primary",
  tone = "default",
  size = "small",
  icon,
  children,
  loading: loadingProp,
  writes = false,
  destructive = false,
  fullWidth = false,
  flush,
  href,
  className,
  disabled,
  type = "button",
  onClick,
  onKeyDown,
  onKeyUp,
  onBlur,
  ...rest
}: ButtonProps) {
  const loading = loadingProp ?? false;
  const online = useOnline();
  const offlineBlocked = writes && !online;
  const flat = Boolean(disabled) || offlineBlocked;
  const keys = usePressKey();
  const classes = buttonClasses({
    variant,
    tone,
    size,
    destructive,
    fullWidth,
    flush,
    disabled: href ? Boolean(disabled) : flat,
    pressed: !loading && keys.pressed,
    className,
  });
  const iconSize = size === "medium" ? 24 : 20;
  const lead =
    loading && icon ? (
      <span className="pending-slot">
        <Icon name={icon} size={iconSize} />
        <span className="pending-cover">
          <ButtonProgress />
        </span>
      </span>
    ) : icon ? (
      <Icon name={icon} size={iconSize} />
    ) : null;
  // Without an icon the progress replaces the label, which stays in the
  // layout and accessible name even when the arc covers it.
  const label =
    loading && !icon ? (
      <>
        <span className="pending-content">{children}</span>
        <span className="pending-cover">
          <ButtonProgress />
        </span>
      </>
    ) : (
      children
    );

  if (href && !disabled) {
    return (
      <Link
        href={href}
        className={classes}
        onKeyDown={keys.onKeyDown}
        onKeyUp={keys.onKeyUp}
        onBlur={keys.onBlur}
      >
        {lead}
        {children}
      </Link>
    );
  }

  const button = (
    <button
      ref={rest.autoFocus ? markAutoFocus : undefined}
      type={type}
      className={classes}
      disabled={flat}
      data-writes={writes || undefined}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      // A loading submit button must not submit again.
      onClick={(event) => {
        if (loading) return event.preventDefault();
        const face = event.currentTarget;
        onClick?.(event);
        // Only a completed activation earns the edge light. Leave the base,
        // focus outline and hover layer under their existing owners.
        if (
          variant === "primary" &&
          !event.defaultPrevented &&
          window.matchMedia("(prefers-reduced-motion: no-preference)").matches
        ) {
          face.animate?.(
            {
              boxShadow: [
                "none",
                "inset 0 1px 0 color-mix(in srgb, currentColor 24%, transparent)",
                "none",
              ],
            },
            {
              pseudoElement: "::after",
              ...webSpring("effects-default"),
            },
          );
        }
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        keys.onKeyDown(event);
      }}
      onKeyUp={(event) => {
        onKeyUp?.(event);
        keys.onKeyUp(event);
      }}
      onBlur={(event) => {
        onBlur?.(event);
        keys.onBlur();
      }}
      {...rest}
    >
      {lead}
      {label}
    </button>
  );
  if (loadingProp === undefined) return button;
  return (
    <>
      {button}
      <span aria-live="polite" className="sr-only">
        {loading ? SAVING : ""}
      </span>
    </>
  );
}
