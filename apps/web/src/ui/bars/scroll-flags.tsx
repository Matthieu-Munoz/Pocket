"use client";

import { size } from "@pocket/tokens";
import { useLayoutEffect, useRef } from "react";

/** Accueil's header eases to 58px past 12px of scroll (the lab's threshold). */
export const COMPACT_AFTER_PX = 12;
// Shrinking the sticky row can reduce scrollY by its height difference.
// Reopen only after crossing that band, avoiding a resize feedback loop.
export function compactHeader(y: number, compact: boolean) {
  const band = size.monthHeader - size.monthHeaderCompact;
  return (
    y > (compact ? Math.max(0, COMPACT_AFTER_PX - band) : COMPACT_AFTER_PX)
  );
}
/** Activité's and Plan's title row fades past 24px (bars spec § Header, Activité and Plan). */
export const COLLAPSE_AFTER_PX = 24;

/**
 * Sets the scroll state on its parent, for CSS to read (toggled states, not
 * scroll-linked): `data-scrolled` while content is under it (the page has
 * scrolled and the parent is stuck at the top), `data-compact` past 12px,
 * `data-collapsed` past 24px.
 */
export function ScrollFlags() {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      el.toggleAttribute(
        "data-scrolled",
        y > 0 && el.getBoundingClientRect().top <= 0,
      );
      el.toggleAttribute(
        "data-compact",
        compactHeader(y, el.hasAttribute("data-compact")),
      );
      el.toggleAttribute("data-collapsed", y > COLLAPSE_AFTER_PX);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("resize", onScroll);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return <span ref={ref} hidden data-scroll-flags="" />;
}
