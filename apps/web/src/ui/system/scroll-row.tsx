"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { cx } from "./cx";
import { IconButton } from "./icon-button";

/** What a sideways scroller still holds past each edge, a rounding pixel aside. */
export function scrollHints(box: {
  scrollLeft: number;
  scrollWidth: number;
  clientWidth: number;
}): { start: boolean; end: boolean } {
  return {
    start: box.scrollLeft > 1,
    end: box.scrollLeft + box.clientWidth < box.scrollWidth - 1,
  };
}

/**
 * A row that scrolls sideways and shows it (ledger G-2): while something is
 * past an edge, the row fades into the page there under a chevron that
 * scrolls it. The chevrons are for the eye and the pointer only: the
 * keyboard and screen readers reach every item in the row itself.
 */
export function ScrollRow({
  className,
  children,
}: {
  /** The row's own layout: gap and padding. */
  className?: string;
  children: ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [hints, setHints] = useState({ start: false, end: false });

  useEffect(() => {
    const el = row.current;
    if (!el) return;
    const measure = () =>
      setHints((was) => {
        const now = scrollHints(el);
        return was.start === now.start && was.end === now.end ? was : now;
      });
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    // The row's width, and its items' (a chip that takes a value grows).
    const sizes = new ResizeObserver(measure);
    sizes.observe(el);
    for (const item of el.children) sizes.observe(item);
    const items = new MutationObserver(() => {
      for (const item of el.children) sizes.observe(item);
      measure();
    });
    items.observe(el, { childList: true });
    return () => {
      el.removeEventListener("scroll", measure);
      sizes.disconnect();
      items.disconnect();
    };
  }, []);

  const scroll = (direction: 1 | -1) => {
    const el = row.current;
    if (!el) return;
    el.scrollBy({
      left: direction * el.clientWidth * 0.8,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  };

  const edge = (side: "start" | "end") => (
    <div
      aria-hidden
      className={cx(
        "pointer-events-none absolute inset-y-0 flex w-16 items-center from-surface from-60% to-transparent",
        side === "end"
          ? "end-0 justify-end bg-linear-to-l"
          : "start-0 justify-start bg-linear-to-r",
      )}
    >
      <IconButton
        icon={side === "end" ? "chevron_right" : "chevron_left"}
        label={side === "end" ? "Suivant" : "Précédent"}
        noTooltip
        tabIndex={-1}
        className="pointer-events-auto"
        onClick={() => scroll(side === "end" ? 1 : -1)}
      />
    </div>
  );

  return (
    <div className="relative">
      <div
        ref={row}
        className={cx("flex items-center overflow-x-auto", className)}
      >
        {children}
      </div>
      {hints.start ? edge("start") : null}
      {hints.end ? edge("end") : null}
    </div>
  );
}
