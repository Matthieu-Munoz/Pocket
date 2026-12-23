import { type RefObject, useLayoutEffect } from "react";

/** What the shell reads from the page on screen (globals.css, navigation-shell). */
type Mark =
  | "data-plan-detail"
  | "data-activity-full"
  | "data-back-to-now"
  | "data-no-add";

/**
 * A mark the shell reads with `:has()`: no dock under a full-screen page, room
 * for back-to-now. Next keeps a page that was left mounted, `display: none`,
 * where `:has()` still finds its mark: the next page lost its dock. It goes
 * with the page, and comes back with it. The attribute stays in the markup
 * too, for the server's first paint.
 */
export function useShownMark(
  ref: RefObject<HTMLElement | null>,
  mark: Mark,
  on = true,
): void {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!on || !el) return;
    el.setAttribute(mark, "");
    return () => el.removeAttribute(mark);
  }, [ref, mark, on]);
}
