// home.lines.reveal-above-the-dock (D14.4): a line opened near the bottom
// comes into the room the floating dock leaves. Pure; `SpendingBars` with
// `reveal` measures and scrolls. The same rule as Android's `revealBy`.

/**
 * How far to scroll so the opened line, `top`..`bottom` in window pixels,
 * ends `margin` (space.4) above the dock. `clearance` is what the dock
 * covers at the window's bottom (the main column's bottom padding); 0 means
 * no dock. Never so far that the bar's top goes past `margin` under the
 * window's top, and never back up.
 */
export function revealBy(at: {
  top: number;
  bottom: number;
  viewHeight: number;
  clearance: number;
  margin: number;
}): number {
  if (at.clearance <= 0) return 0;
  const room = at.viewHeight - at.clearance - at.margin;
  const under = at.bottom - room;
  const headroom = at.top - at.margin;
  return Math.max(0, Math.min(under, headroom));
}

/** What the dock covers: the main column's bottom padding (navigation-shell). */
export function dockClearance(): number {
  const main = document.getElementById("contenu");
  return main
    ? Number.parseFloat(getComputedStyle(main).paddingBottom) || 0
    : 0;
}

/** space.4, in pixels at the reader's text size. */
export function revealMargin(): number {
  return (
    Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  );
}
