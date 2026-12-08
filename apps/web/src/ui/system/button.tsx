"use client";

import { pressLook } from "@pocket/shared";
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useOnline } from "@/ui/pocket/use-online";
import { cx } from "./cx";
import { Icon } from "./icon";
import type { IconName } from "./icon-names";
import { pressClasses } from "./press";
import { ButtonProgress } from "./progress";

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

export type ButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> & {
  variant?: ButtonVariant;
  /** Medium (56dp): the single bottom action of a full-screen flow. */
  size?: "small" | "medium";
  icon?: IconName;
  children: ReactNode;
  /** Shows the progress in place of the icon, or of the label when there is
   * no icon; the button keeps its width either way. */
  loading?: boolean;
  /** Disabled while the browser is offline (patterns § Web: online only). */
  writes?: boolean;
  /** Destructive label in `error`: text buttons in dialogs only. */
  destructive?: boolean;
  fullWidth?: boolean;
  /** Renders a link styled as the button. */
  href?: string;
};

/**
 * The classes of a button (or a link drawn as one). A disabled button is
 * flat: no base, no travel (pressLook).
 */
export function buttonClasses({
  variant = "primary",
  size = "small",
  destructive = false,
  fullWidth = false,
  disabled = false,
  className,
}: Pick<
  ButtonProps,
  "variant" | "size" | "destructive" | "fullWidth" | "disabled" | "className"
>) {
  return cx(
    "state-layer inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap",
    size === "medium"
      ? "h-button-medium px-6 text-title-medium"
      : "h-button px-4 text-label-large",
    destructive && variant === "text" ? "text-error" : VARIANTS[variant],
    DISABLED[variant],
    pressClasses(
      pressLook({ variant, pressed: false, disabled, reducedMotion: false }),
    ),
    fullWidth && "w-full",
    className,
  );
}

/**
 * Pocket's button: primary (Encre pill on its base), secondary (white pill,
 * Encre border, on the Encre base), tonal, text (rebrand § Buttons). Fires
 * on release; sliding off cancels.
 */
export function Button({
  variant = "primary",
  size = "small",
  icon,
  children,
  loading = false,
  writes = false,
  destructive = false,
  fullWidth = false,
  href,
  className,
  disabled,
  type = "button",
  onClick,
  ...rest
}: ButtonProps) {
  const online = useOnline();
  const offlineBlocked = writes && !online;
  const flat = Boolean(disabled) || offlineBlocked;
  const classes = buttonClasses({
    variant,
    size,
    destructive,
    fullWidth,
    disabled: href ? Boolean(disabled) : flat,
    className,
  });
  const iconSize = size === "medium" ? 24 : 20;
  const lead =
    loading && icon ? (
      <ButtonProgress />
    ) : icon ? (
      <Icon name={icon} size={iconSize} />
    ) : null;
  // Without an icon the progress replaces the label, which stays in the
  // layout (invisible) so the width doesn't change.
  const label =
    loading && !icon ? (
      <>
        <span className="invisible">{children}</span>
        <span className="absolute inset-0 grid place-items-center">
          <ButtonProgress />
        </span>
      </>
    ) : (
      children
    );

  if (href && !disabled) {
    return (
      <Link href={href} className={classes}>
        {lead}
        {children}
      </Link>
    );
  }

  return (
    <button
      type={type}
      className={classes}
      disabled={flat}
      data-writes={writes || undefined}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      // A loading submit button must not submit again.
      onClick={loading ? (event) => event.preventDefault() : onClick}
      {...rest}
    >
      {lead}
      {label}
    </button>
  );
}
