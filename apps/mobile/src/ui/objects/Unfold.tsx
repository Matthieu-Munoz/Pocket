// What opens under an object, in place (`home.lines.open`): its height goes
// to the content's on the standard spring, with no overshoot over the lines
// below, and the content fades in. Closed again on the way, it leaves from
// the height it had. What it holds changing height, its place follows at once.
// Reduced motion: the height at once, and the fade. `Reveal`'s engine
// (system/fold), with a panel's slower close.
import { motion } from "@pocket/tokens";
import type { ReactNode } from "react";
import { withSpring } from "react-native-reanimated";
import { fadeFor, springFor } from "../motion";
import { Fold, type FoldHow } from "../system/fold";

const HEIGHT = {
  ...springFor(motion.standard.spatialDefault),
  overshootClamping: true,
};
const FADE = fadeFor(motion.standard.effectsDefault);

const UNFOLD: FoldHow = {
  fadeIn: () => withSpring(1, FADE),
  fadeOut: () => withSpring(0, FADE),
  close: () => withSpring(0, HEIGHT),
  outMs: motion.webStandard.spatialDefault.duration,
  fadesWhenReduced: true,
  relayoutSprings: false,
};

export function Unfold(props: {
  open: boolean;
  /** The parent's `gap`, which opens and closes with it. */
  gap?: number;
  /**
   * Once per opening by a tap, with the height it opens to (Home's reveal
   * above the dock, D14.4); never for content drawn open.
   */
  onOpened?: (height: number) => void;
  /** Laid out but shut, until the one it takes over from can close with it. */
  waits?: boolean;
  /** It waits, and has its size. */
  onReady?: () => void;
  children: ReactNode;
}) {
  return <Fold how={UNFOLD} {...props} />;
}
