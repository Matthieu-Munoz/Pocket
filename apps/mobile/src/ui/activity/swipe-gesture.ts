// Which touches move a row, and which releases act (owner round 4 § 2). The
// library's swipeable took a touch after 10 dp sideways whatever it did
// vertically, and added the finger's speed to the distance on release: a fast
// diagonal scroll deleted an expense. Here a row moves only for a clearly
// sideways finger, and acts only where that finger is.
import { SWIPE_THRESHOLD } from "./detail";

/** How far sideways (dp) before a row moves. */
export const SWIPE_SLOP = 16;

/** Android's touch slop (dp): past it, up, down or to the right, it's a scroll. */
const SCROLL_SLOP = 8;

/**
 * Whose the touch is, from how far the finger went (dp, negative: end to
 * start, up). "row": the row takes it; "scroll": the list keeps it for good;
 * null: not decided yet.
 */
export function claimOf(dx: number, dy: number): "row" | "scroll" | null {
  "worklet";
  const down = Math.abs(dy);
  if (dx <= -SWIPE_SLOP && -dx >= 2 * down) return "row";
  if (down >= SCROLL_SLOP || dx >= SCROLL_SLOP || dx <= -SWIPE_SLOP)
    return "scroll";
  return null;
}

/** The row's offset for a finger at `dx`: 0 or to the left, never past the width. */
export function offsetOf(dx: number, width: number): number {
  "worklet";
  return Math.max(-width, Math.min(0, dx));
}

/**
 * Whether a release acts: the finger is past 40 % of the width, where the
 * icon grew (`swipeCrossing`). Its speed never counts.
 */
export function actsAt(dx: number, width: number): boolean {
  "worklet";
  return width > 0 && dx <= -SWIPE_THRESHOLD * width;
}
