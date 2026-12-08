"use client";

import { useEffect, useState } from "react";

/** The compact FAB folds after a scroll down of more than 8dp (pocket-controls § Add button). */
export const COLLAPSE_AFTER_PX = 8;

export type ScrollFold = {
  collapsed: boolean;
  lastY: number;
  /** Where the current scroll down started. */
  anchorY: number;
};

/** The fold after the page scrolled to `y`. */
export function scrollFold(state: ScrollFold, y: number): ScrollFold {
  if (y <= 0) return { collapsed: false, lastY: y, anchorY: 0 };
  if (y < state.lastY) return { collapsed: false, lastY: y, anchorY: y };
  return {
    collapsed: state.collapsed || y - state.anchorY > COLLAPSE_AFTER_PX,
    lastY: y,
    anchorY: state.anchorY,
  };
}

/** True once the page has scrolled down more than 8px; false on any scroll up and at the top. */
export function useCollapseOnScroll(enabled = true): boolean {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let state: ScrollFold = {
      collapsed: false,
      lastY: window.scrollY,
      anchorY: window.scrollY,
    };
    const onScroll = () => {
      state = scrollFold(state, window.scrollY);
      setCollapsed(state.collapsed);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [enabled]);
  return collapsed;
}
