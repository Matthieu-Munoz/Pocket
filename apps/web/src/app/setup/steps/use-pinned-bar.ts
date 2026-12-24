import { type RefObject, useLayoutEffect } from "react";

/**
 * A bar pinned to the window's foot (setup's steps 5 and 6): the snackbars
 * show above it, so they never cover what it says, wherever the end of the
 * page leaves it.
 */
export function usePinnedBar(ref: RefObject<HTMLElement | null>, on: boolean) {
  useLayoutEffect(() => {
    const bar = ref.current;
    if (!on || !bar) return;
    const { style } = document.documentElement;
    const place = () =>
      style.setProperty(
        "--pinned-bar",
        `${Math.max(0, window.innerHeight - bar.getBoundingClientRect().top)}px`,
      );
    place();
    const observer = new ResizeObserver(place);
    observer.observe(bar);
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      style.removeProperty("--pinned-bar");
    };
  }, [ref, on]);
}
