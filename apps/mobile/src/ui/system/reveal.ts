// Something opened in place near the bottom (Home's line, `home.lines.open`)
// comes into the room the floating dock leaves. Pure; the React side is
// `useRevealAboveDock` in Screen.tsx.
import { space } from "@pocket/tokens";

/**
 * How far to scroll so `top`..`top + height` ends `space.4` above the dock.
 * Window coordinates (`measureInWindow`); `clearance` is what the dock
 * covers at the view's bottom (the tab's content padding). Never so far
 * that the top goes past `space.4` under the view's top, and never back up.
 */
export function revealBy(at: {
  top: number;
  height: number;
  viewTop: number;
  viewHeight: number;
  clearance: number;
}): number {
  const room = at.viewTop + at.viewHeight - at.clearance - space[4];
  const under = at.top + at.height - room;
  const headroom = at.top - at.viewTop - space[4];
  return Math.max(0, Math.min(under, headroom));
}
