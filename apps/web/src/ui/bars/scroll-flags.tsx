"use client";

import { useEffect, useRef } from "react";

/** Accueil's header eases to 56px past 12px of scroll (the lab's threshold). */
export const COMPACT_AFTER_PX = 12;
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
  useEffect(() => {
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
      el.toggleAttribute("data-compact", y > COMPACT_AFTER_PX);
      el.toggleAttribute("data-collapsed", y > COLLAPSE_AFTER_PX);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return <span ref={ref} hidden data-scroll-flags="" />;
}
