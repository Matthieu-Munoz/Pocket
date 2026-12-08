"use client";

import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useOnline } from "@/ui/pocket/use-online";
import { cx } from "./cx";
import { Icon } from "./icon";
import type { IconName } from "./icon-names";
import { ButtonProgress } from "./progress";

export type ButtonVariant = "filled" | "tonal" | "outlined" | "text";

const VARIANTS: Record<ButtonVariant, string> = {
  filled: "bg-primary text-on-primary",
  tonal: "bg-secondary-container text-on-secondary-container",
  outlined: "border border-outline text-primary",
  text: "text-primary",
};

const DISABLED: Record<ButtonVariant, string> = {
  filled: "disabled:bg-on-surface/12 disabled:text-on-surface/38",
  tonal: "disabled:bg-on-surface/12 disabled:text-on-surface/38",
  outlined: "disabled:border-on-surface/12 disabled:text-on-surface/38",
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

export function buttonClasses({
  variant = "filled",
  size = "small",
  destructive = false,
  fullWidth = false,
  className,
}: Pick<
  ButtonProps,
  "variant" | "size" | "destructive" | "fullWidth" | "className"
>) {
  return cx(
    "state-layer morph inline-flex shrink-0 select-none items-center justify-center gap-2 rounded-full whitespace-nowrap",
    size === "medium"
      ? "h-button-medium px-6 text-title-medium [--morph-radius:var(--radius-large-increased)]"
      : "h-button px-4 text-label-large",
    destructive && variant === "text" ? "text-error" : VARIANTS[variant],
    DISABLED[variant],
    fullWidth && "w-full",
    className,
  );
}

/** M3 button: filled, filled tonal, outlined or text (system-components § Buttons). */
export function Button({
  variant = "filled",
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
  const classes = buttonClasses({
    variant,
    size,
    destructive,
    fullWidth,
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

  const offlineBlocked = writes && !online;
  return (
    <button
      type={type}
      className={classes}
      disabled={disabled || offlineBlocked}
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
