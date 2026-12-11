// Token springs (06-motion-haptics § Springs) in Reanimated's terms.
//
// Every spring passes mass 1 explicitly. Reanimated 4 takes mass 4 when a
// config leaves it out, which halves the damping ratio (round 2 item 11, the
// splash's flash); and a layout builder told `.dampingRatio()` switches to
// duration mode (550 ms, the stiffness ignored). `motion.test.ts` reads the
// whole app for both.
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

/** What springLayout needs of a Reanimated layout animation builder. */
type SpringBuilder<B> = {
  damping(value: number): B;
  stiffness(value: number): B;
  mass(value: number): B;
};

/**
 * A layout animation (`FadeIn`, `LinearTransition`, `ZoomIn`…) on a token
 * spring: `springify()` with the token's damping and stiffness, mass 1.
 */
export function springLayout<B extends SpringBuilder<B>>(
  builder: { springify(): B },
  token: SpringToken,
): B {
  const s = springFor(token);
  return builder
    .springify()
    .damping(s.damping)
    .stiffness(s.stiffness)
    .mass(s.mass);
}
