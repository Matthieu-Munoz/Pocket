"use client";

import { HOME_PAGES_COPY, POCKET_STAR } from "@pocket/shared";
import { iconButtonClasses } from "@/ui/system/icon-button";
import { PlainTooltip } from "@/ui/system/tooltip";

/** The pocket and its star (07-iconography § The star), 24px. */
function PocketStar({ on }: { on: boolean }) {
  return (
    <svg
      viewBox={POCKET_STAR.viewBox}
      aria-hidden="true"
      className="size-6 overflow-visible"
    >
      <path
        d={POCKET_STAR.bar}
        className={on ? "fill-hero-swipe" : "fill-current"}
      />
      <path
        d={POCKET_STAR.body}
        className={on ? "fill-primary" : "fill-none stroke-current"}
        strokeWidth={on ? 0 : POCKET_STAR.stroke}
      />
      <path
        d={POCKET_STAR.star}
        className={on ? "fill-hero-swipe" : "fill-current"}
      />
    </svg>
  );
}

/**
 * Puts an account on Home, or takes it off (accounts.md § The star): a
 * toggle. The main account's is on and says why it can't change.
 */
export function StarButton({
  name,
  starred,
  main,
  onChange,
  className,
}: {
  name: string;
  starred: boolean;
  /** The default account: always on Home. */
  main: boolean;
  onChange: (starred: boolean) => void;
  className?: string;
}) {
  const on = main || starred;
  const label = main
    ? HOME_PAGES_COPY.starMain(name)
    : HOME_PAGES_COPY.star(name);
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      aria-disabled={main || undefined}
      className={iconButtonClasses("standard", className)}
      onClick={() => {
        if (!main) onChange(!starred);
      }}
    >
      <PocketStar on={on} />
      <PlainTooltip label={label} />
    </button>
  );
}
