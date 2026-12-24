import { type RefObject, useLayoutEffect } from "react";

/**
 * A bar pinned to the window's foot (setup's steps 5 and 6): the snackbars
 * show above it, so they never cover what it says. On a step shorter than the
 * window it stands at the end of the content, and moves with all that grows or
 * shrinks above it (a line that goes, the offline banner): no scroll says so.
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
    const page = bar.closest("main")?.parentElement;
    for (const part of page?.children ?? []) observer.observe(part);
    window.addEventListener("scroll", place, { passive: true });
    window.addEventListener("resize", place);
    // The first step shown rises into place: measured again once there.
    window.addEventListener("animationend", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", place);
      window.removeEventListener("resize", place);
      window.removeEventListener("animationend", place);
      style.removeProperty("--pinned-bar");
    };
  }, [ref, on]);
}
