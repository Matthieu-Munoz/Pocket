import { type RefObject, useLayoutEffect, useSyncExternalStore } from "react";

/** What the shell reads from the page on screen (globals.css, navigation-shell). */
type Mark =
  | "data-plan-detail"
  | "data-activity-full"
  | "data-back-to-now"
  | "data-no-add";

const never = () => () => {};

/**
 * A mark the shell reads with `:has()`: no dock under a full-screen page, room
 * for back-to-now. Next keeps a page that was left mounted, `display: none`,
 * where `:has()` still finds its mark: the next page lost its dock. So an
 * effect sets it: it goes with the page and comes back with it, and a page
 * that finishes loading once left never has it. Spread what it returns on the
 * element: the mark in the server's markup, for the first paint.
 */
export function useShownMark(
  ref: RefObject<HTMLElement | null>,
  mark: Mark,
  on = true,
): { [key in Mark]?: "" } {
  const served = useSyncExternalStore(
    never,
    () => false,
    () => true,
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: set again once the markup's own is dropped
  useLayoutEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    el.setAttribute(mark, "");
    return () => el.removeAttribute(mark);
  }, [ref, mark, on, served]);
  return served && on ? { [mark]: "" } : {};
}
