"use client";

import { POCKET_STAR, STAR_COPY } from "@pocket/shared";
import { motion } from "@pocket/tokens";
import { useLayoutEffect, useRef } from "react";
import { iconButtonClasses } from "@/ui/system/icon-button";
import { PlainTooltip } from "@/ui/system/tooltip";

/** The pocket and its star (07-iconography § The star), 24px. */
function PocketStar({ on }: { on: boolean }) {
  const mark = useRef<SVGSVGElement>(null);
  const previous = useRef(on);
  useLayoutEffect(() => {
    const joined = on && !previous.current;
    previous.current = on;
    const node = mark.current;
    if (!node || !joined) return;
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    if (preference.matches) return;
    const { duration, easing } = motion.web.spatialFast;
    const play = node.animate(
      [{ scale: 1 }, { scale: 0.88, offset: 0.3 }, { scale: 1 }],
      { duration, easing },
    );
    const cancel = () => play.cancel();
    preference.addEventListener("change", cancel);
    return () => {
      preference.removeEventListener("change", cancel);
      cancel();
    };
  }, [on]);
  return (
    <svg
      ref={mark}
      viewBox={POCKET_STAR.viewBox}
      aria-hidden="true"
      className="size-6 overflow-visible [&>path]:transition-[fill,stroke] [&>path]:duration-(--duration-effects-fast) [&>path]:ease-(--easing-effects-fast)"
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
  const label = main ? STAR_COPY.main(name) : STAR_COPY.star(name);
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
