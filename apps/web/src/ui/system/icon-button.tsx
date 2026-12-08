import Link from "next/link";
import type { ButtonHTMLAttributes } from "react";
import { cx } from "./cx";
import { Icon } from "./icon";
import type { IconName } from "./icon-names";

export type IconButtonProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "children" | "aria-label"
> & {
  icon: IconName;
  /** French accessible name, also its plain tooltip (system-components § Icon buttons). */
  label: string;
  variant?: "standard" | "tonal";
  href?: string;
  /** Hides the plain tooltip (when a visible label already says it). */
  noTooltip?: boolean;
};

export function iconButtonClasses(
  variant: "standard" | "tonal",
  className?: string,
) {
  return cx(
    "group/icon-button state-layer morph relative inline-flex size-10 shrink-0 items-center justify-center rounded-full",
    variant === "tonal"
      ? "bg-secondary-container text-on-secondary-container"
      : "text-on-surface-variant",
    "disabled:text-on-surface/38 disabled:bg-transparent",
    className,
  );
}

function Tooltip({ label }: { label: string }) {
  return (
    <span
      aria-hidden
      className="pointer-events-none absolute top-full z-20 mt-1 max-w-tooltip-plain-max-width rounded-extra-small bg-inverse-surface px-2 py-1 text-body-small whitespace-nowrap text-inverse-on-surface opacity-0 shadow-level2 transition-opacity group-hover/icon-button:opacity-100 group-hover/icon-button:delay-500 group-focus-visible/icon-button:opacity-100"
    >
      {label}
    </span>
  );
}

/** Icon-only action with a French label and a plain tooltip. */
export function IconButton({
  icon,
  label,
  variant = "standard",
  href,
  noTooltip = false,
  className,
  type = "button",
  ...rest
}: IconButtonProps) {
  const classes = iconButtonClasses(variant, className);
  const content = (
    <>
      <Icon name={icon} />
      {noTooltip ? null : <Tooltip label={label} />}
    </>
  );
  if (href && !rest.disabled) {
    return (
      <Link href={href} aria-label={label} className={classes}>
        {content}
      </Link>
    );
  }
  return (
    <button type={type} aria-label={label} className={classes} {...rest}>
      {content}
    </button>
  );
}
