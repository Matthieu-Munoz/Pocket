// The splash's exit (rebrand spec § The animated splash): it shrinks into the
// next screen's brand surface, then fades so the surface takes over.
//
// Round 2 item 11, the hero card flashed twice at launch:
// - The springs had no mass. Reanimated 4's withSpring then takes mass 4,
//   which halves the damping ratio (0.8 became 0.4): the shrink overshot
//   by 25 % and its undershoot came back into the fade, a second translucent
//   card over the real one about 0.7 s later. springFor gives mass 1.
// - The fade began at 85 % of the flight, while the splash was still much
//   bigger than the card: a translucent block over the card and the first
//   rows. It begins at 95 % now.
// - The shrink moved left, top, width and height, a layout pass on every
//   frame while Home draws for the first time: few frames made it to the
//   screen. It moves by transform now; each edge follows the same line.
import { motion } from "@pocket/tokens";
import { fadeFor, springFor } from "../motion";

export const SHRINK = springFor(motion.expressive.spatialDefault);
export const FADE = fadeFor(motion.standard.effectsDefault);

/** Where in the flight the splash starts fading into the surface. */
export const EXIT_FADE_FROM = 0.95;

type Size = { width: number; height: number };
type Rect = Size & { x: number; y: number };

/**
 * The full-window splash at flight progress `p` (0 the window, 1 the
 * surface), as a transform about its centre and an opacity.
 */
export function exitFrame(
  p: number,
  window: Size,
  to: Rect,
): {
  translateX: number;
  translateY: number;
  scaleX: number;
  scaleY: number;
  opacity: number;
} {
  "worklet";
  const fade = (p - EXIT_FADE_FROM) / (1 - EXIT_FADE_FROM);
  return {
    translateX: p * (to.x + to.width / 2 - window.width / 2),
    translateY: p * (to.y + to.height / 2 - window.height / 2),
    scaleX: 1 + p * (to.width / window.width - 1),
    scaleY: 1 + p * (to.height / window.height - 1),
    opacity: Math.min(1, Math.max(0, 1 - fade)),
  };
}
