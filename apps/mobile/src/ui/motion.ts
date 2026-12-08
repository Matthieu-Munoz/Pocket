// Token springs (06-motion-haptics § Springs) in Reanimated's terms.
type SpringToken = {
  readonly dampingRatio: number;
  readonly stiffness: number;
};

export type SpringConfig = { stiffness: number; damping: number; mass: 1 };

/** damping = ratio × 2√(stiffness × mass), mass 1. */
export function springFor(token: SpringToken): SpringConfig {
  return {
    stiffness: token.stiffness,
    damping: token.dampingRatio * 2 * Math.sqrt(token.stiffness),
    mass: 1,
  };
}
