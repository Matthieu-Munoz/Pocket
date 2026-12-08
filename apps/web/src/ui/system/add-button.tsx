"use client";

import { pressLook } from "@pocket/shared";
import Link from "next/link";
import { cx } from "./cx";
import { Icon } from "./icon";
import { pocketRadius } from "./pocket-shape";
import { pressClasses } from "./press";

export type AddButtonProps = {
  /** _Ajouter_ in the sidebar; _Ajouter une dépense_ on the FAB (09-content). */
  label: string;
  href?: string;
  onClick?: () => void;
  /** `fab`: the 56px pocket (compact and rail); `sidebar`: the full-width pocket with its label. */
  placement: "fab" | "sidebar";
  className?: string;
};

const SHAPE = {
  fab: { topRadius: 8, depth: 28 },
  sidebar: { topRadius: 12, depth: 18 },
} as const;

/**
 * The app icon as a button (rebrand § Buttons, Add): an Encre pocket with the
 * Surligneur bar across its top and a white `add`, on the primary base.
 * Without `href` or `onClick` it is disabled, and flat.
 */
export function AddButton({
  label,
  href,
  onClick,
  placement,
  className,
}: AddButtonProps) {
  const disabled = !href && !onClick;
  const fab = placement === "fab";
  const classes = cx(
    "state-layer inline-flex shrink-0 select-none items-center justify-center gap-2 font-medium",
    disabled
      ? "bg-on-surface/12 text-on-surface/38"
      : "bg-primary text-on-primary",
    pressClasses(
      pressLook({
        variant: "add",
        pressed: false,
        disabled,
        reducedMotion: false,
      }),
    ),
    fab ? "size-fab" : "h-button-medium w-full px-6 text-label-large",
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
          disabled ? "bg-on-surface/12" : "bg-tertiary-fixed",
        )}
      />
      <Icon name="add" weight={500} />
      {fab ? null : label}
    </>
  );

  if (href) {
    return (
      <Link
        href={href}
        aria-label={fab ? label : undefined}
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
      aria-label={fab ? label : undefined}
      disabled={disabled}
      onClick={onClick}
      className={classes}
      style={style}
    >
      {content}
    </button>
  );
}
