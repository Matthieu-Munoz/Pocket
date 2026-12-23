"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { reducedMotion } from "./web-motion";

/**
 * A list of bars where one is open at a time: pressed under an open one, a
 * bar holds its place in the window. The one above closes at once (`still`,
 * for its DisclosurePanel) and the page scrolls by what it took. Each item
 * carries `data-bar={id}`; call `press(id)` before opening it.
 */
export function useBarHold<E extends HTMLElement>(open: string | null) {
  const list = useRef<E>(null);
  const [still, setStill] = useState<string | null>(null);
  const hold = useRef<{ id: string; top: number } | null>(null);
  const barOf = (id: string) =>
    list.current?.querySelector<HTMLElement>(
      `[data-bar="${CSS.escape(id)}"]`,
    ) ?? null;

  const press = (id: string) => {
    const bar = barOf(id);
    const above = open !== null && open !== id ? barOf(open) : null;
    hold.current = null;
    setStill(null);
    if (!bar || !above) return;
    const { top } = bar.getBoundingClientRect();
    const height =
      above.querySelector<HTMLElement>(".obj-panel")?.offsetHeight ?? 0;
    // Only where the page can scroll back by that much; else it glides.
    // Reduced motion: it closes as the other opens, no second jump after a fade.
    if (reducedMotion()) setStill(open);
    if (
      above.getBoundingClientRect().top < top &&
      document.documentElement.scrollTop >= height
    ) {
      hold.current = { id, top };
      setStill(open);
    }
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: once per opening
  useLayoutEffect(() => {
    const held = hold.current;
    if (!held || open !== held.id) return;
    // Measured, so a browser that anchors its scroll isn't corrected twice.
    const keep = () => {
      const now = barOf(held.id)?.getBoundingClientRect().top ?? held.top;
      if (Math.abs(now - held.top) > 0.5)
        window.scrollBy({ top: now - held.top, behavior: "instant" });
    };
    keep();
    const frame = requestAnimationFrame(keep);
    return () => cancelAnimationFrame(frame);
  }, [open]);

  return { list, still, press, barOf };
}
