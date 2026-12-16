"use client";

import { useEffect, useRef } from "react";

/**
 * Sets `data-scrolled` on its parent (the compact top app bar) while content
 * is under it: the page has scrolled (system-components § Top app bars; 06 §
 * App bar: a toggled state, the fade under it easing on effects-default).
 */
export function AppBarFlag() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const bar = ref.current?.parentElement;
    if (!bar) return;
    const update = () =>
      bar.toggleAttribute("data-scrolled", window.scrollY > 0);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return <span ref={ref} hidden data-app-bar-flag="" />;
}
