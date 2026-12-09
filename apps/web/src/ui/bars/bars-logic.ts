// The bars' decisions that hold no markup (bars spec: month states, the
// heading's swipe, the dock's reselect, where Add shows).
import type { MonthKey } from "@pocket/shared";

/**
 * How a month's name is marked (bars spec § Month states): the current one
 * with the highlighter swipe, a closed one with `task_alt`, a future one in
 * pencil; an open past month carries no mark.
 */
export type MonthMark = "current" | "closed" | "future" | "past";

export function monthMark(
  month: MonthKey,
  current: MonthKey,
  closed: boolean,
): MonthMark {
  if (month === current) return "current";
  if (closed) return "closed";
  return month > current ? "future" : "past";
}

/** A horizontal swipe on the month heading steps the month from 40px. */
export const SWIPE_MIN_PX = 40;

/**
 * The month step for a swipe of `dx` (and `dy`) px: right (dx > 0) is the
 * previous month (−1), left the next (+1); short or mostly vertical moves
 * are not swipes (0).
 */
export function swipeStep(dx: number, dy = 0): -1 | 0 | 1 {
  if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dy) > Math.abs(dx)) return 0;
  return dx > 0 ? -1 : 1;
}

/**
 * Tapping the current tab (bars spec § Dock, Reselect): scroll to the top;
 * already there, Accueil away from the current month goes back to it (`/`,
 * which has no `?month=`).
 */
export function reselectAction(at: {
  href: string;
  scrollY: number;
  search: string;
}): "scroll" | "navigate" | "none" {
  if (at.scrollY > 0) return "scroll";
  if (at.href === "/" && new URLSearchParams(at.search).has("month"))
    return "navigate";
  return "none";
}

/** Add shows beside the dock everywhere but where Add is already open. */
export function showsAdd(pathname: string): boolean {
  return pathname !== "/add";
}
