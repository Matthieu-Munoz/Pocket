"use client";

import { size } from "@pocket/tokens";
import { useLayoutEffect, useRef } from "react";

/** How a person scrolls. */
const INPUTS = ["wheel", "touchmove", "keydown", "pointerdown"];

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

/**
 * Sets the scroll state on its parent, for CSS to read (toggled states, not
 * scroll-linked): `data-scrolled` while content is under it (the page has
 * scrolled and the parent is stuck at the top), `data-compact` past 12px.
 *
 * It eases only as the person scrolls. A page that comes back where it was
 * (before any gesture, or its header shown again: a detail had its place)
 * has its header as it should be at once, so its list isn't moved. Hidden,
 * the header keeps the state it had.
 */
export function ScrollFlags() {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current?.parentElement;
    if (!el) return;
    let frame = 0;
    let gone = true;
    let still = true;
    const update = () => {
      frame = 0;
      const was = gone;
      gone = !el.getClientRects().length;
      if (gone) return;
      el.toggleAttribute("data-still", still || was);
      const y = window.scrollY;
      el.toggleAttribute(
        "data-scrolled",
        y > 0 && el.getBoundingClientRect().top <= 0,
      );
      el.toggleAttribute(
        "data-compact",
        compactHeader(y, el.hasAttribute("data-compact")),
      );
      // Drawn without its transitions, then given them back.
      void el.offsetHeight;
      el.removeAttribute("data-still");
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onInput = () => {
      still = false;
    };
    // Hidden, or shown again.
    const shown = new ResizeObserver(() => {
      if (gone || !el.getClientRects().length) update();
    });
    update();
    shown.observe(el);
    for (const input of INPUTS)
      window.addEventListener(input, onInput, { capture: true, passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      shown.disconnect();
      for (const input of INPUTS)
        window.removeEventListener(input, onInput, true);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return <span ref={ref} hidden data-scroll-flags="" />;
}
