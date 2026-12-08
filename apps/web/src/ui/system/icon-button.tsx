import Link from "next/link";
import type { ButtonHTMLAttributes, Ref } from "react";
import { cx } from "./cx";
import { Icon } from "./icon";
import type { IconName } from "./icon-names";
import { PlainTooltip, TOOLTIP_TRIGGER } from "./tooltip";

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
  ref?: Ref<HTMLButtonElement>;
};

export function iconButtonClasses(
  variant: "standard" | "tonal",
  className?: string,
) {
  return cx(
    `${TOOLTIP_TRIGGER} state-layer touch-target relative inline-flex size-button shrink-0 items-center justify-center rounded-full`,
    variant === "tonal"
      ? "bg-primary-container text-on-primary-container"
      : "text-on-surface-variant",
    "disabled:text-on-surface/38 disabled:bg-transparent",
    className,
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
      {noTooltip ? null : <PlainTooltip label={label} />}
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
