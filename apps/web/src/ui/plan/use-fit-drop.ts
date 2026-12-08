"use client";

import { type RefObject, useLayoutEffect, useState } from "react";

/**
 * How many schedule segments to drop so the text fits its box on one line
 * (pocket-components § Schedule summary: whole segments drop, no ellipsis).
 * Starts from none, drops one more while the box overflows, and starts over
 * when the box's width changes.
 */
export function useFitDrop(
  ref: RefObject<HTMLElement | null>,
  max: number,
  /** What the text is made of: a change starts the fitting over. */
  key: string,
): number {
  const [state, setState] = useState({ key, drop: 0, width: -1 });
  const current = state.key === key ? state : { key, drop: 0, width: -1 };

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (state.key !== key) {
      setState({ key, drop: 0, width: el.clientWidth });
      return;
    }
    if (el.scrollWidth > el.clientWidth && state.drop < max) {
      setState((s) => ({ ...s, drop: s.drop + 1 }));
    }
  });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => {
      setState((s) =>
        s.width === el.clientWidth
          ? s
          : { key: s.key, drop: 0, width: el.clientWidth },
      );
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);

  return Math.min(current.drop, max);
}
