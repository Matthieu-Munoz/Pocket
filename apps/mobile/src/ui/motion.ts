// Token springs (06-motion-haptics § Springs) in Reanimated's terms.
//
// Every spring passes mass 1 explicitly. Reanimated 4 takes mass 4 when a
// config leaves it out, which halves the damping ratio (round 2 item 11, the
// splash's flash); and a layout builder told `.dampingRatio()` switches to
// duration mode (550 ms, the stiffness ignored). `motion.test.ts` reads the
// whole app for both, and for a curve or a length written by hand.
//
// What to use:
//   withSpring(x, springFor(motion.standard.spatialDefault))   a movement
//   withSpring(1, fadeFor(motion.expressive.effectsDefault))   a fade
//   withTiming(0, EXIT_FADE) / withTiming(y, EXIT)             leaving
//   withTiming(x, timingFor(motion.budget.plan))               a timed one
import { motion } from "@pocket/tokens";
import {
  Easing,
  type EasingFunctionFactory,
  ReduceMotion,
} from "react-native-reanimated";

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

/**
 * An opacity (or colour) on a token spring. Android's _Remove animations_
 * drops movement and keeps fades (06 § Reduced motion), while Reanimated
 * jumps to the end of any animation that doesn't ask to be kept. Never for a
 * position or a size.
 */
export function fadeFor(
  token: SpringToken,
): SpringConfig & { readonly reduceMotion: ReduceMotion } {
  return {
    ...springFor(token),
    get reduceMotion() {
      return ReduceMotion.Never;
    },
  };
}

type TimingToken = { readonly duration: number; readonly easing: string };

export type TimingConfig = {
  readonly duration: number;
  readonly easing: EasingFunctionFactory;
};

/** The four points of a token's `cubic-bezier(…)`. */
function bezierPoints(easing: string): [number, number, number, number] {
  const points = /^cubic-bezier\(([^)]*)\)$/.exec(easing)?.[1]?.split(",");
  const [x1, y1, x2, y2] = (points ?? []).map(Number);
  if (
    x1 === undefined ||
    y1 === undefined ||
    x2 === undefined ||
    y2 === undefined
  )
    throw new Error(
      `not a curve, a spring's samples: use springFor: ${easing}`,
    );
  return [x1, y1, x2, y2];
}

/** The curve of a move with a length but no spring (a projection, a budget). */
const EMPHASIZED = motion.webStandard.spatialDefault.fallback;

/**
 * A timed animation from a token with a curve (`motion.web.exit`), or from a
 * length alone (`motion.budget.plan`), which plays on the emphasized curve.
 * The curve is made when it is first read, so a config can sit at the top of
 * a file.
 */
export function timingFor(token: TimingToken | number): TimingConfig {
  const { duration, easing } =
    typeof token === "number" ? { duration: token, easing: EMPHASIZED } : token;
  return {
    duration,
    get easing() {
      return Easing.bezier(...bezierPoints(easing));
    },
  };
}

/** Anything leaving: 150 ms, accelerating (06 § Budgets). */
export const EXIT: TimingConfig = timingFor(motion.web.exit);

/** A slip goes down behind the pocket, and the pocket moves up over it (M7). */
export const SLIP_FALL: TimingConfig = timingFor({
  duration: motion.budget.slipFall,
  easing: motion.web.exit.easing,
});
export const SLIP_LIFT: TimingConfig = timingFor(motion.budget.slipLift);

/** One turn of an icon that shows work under way: even, for as long as it lasts. */
export const TURN = {
  duration: motion.loader.spin,
  get easing() {
    return Easing.linear;
  },
};

/** An opacity on `timingFor`, kept by _Remove animations_ like `fadeFor`'s. */
export function timedFadeFor(
  token: TimingToken | number,
): TimingConfig & { readonly reduceMotion: ReduceMotion } {
  const timing = timingFor(token);
  return {
    duration: timing.duration,
    get easing() {
      return timing.easing;
    },
    get reduceMotion() {
      return ReduceMotion.Never;
    },
  };
}

/** The opacity of anything leaving, _Remove animations_ or not. */
export const EXIT_FADE = timedFadeFor(motion.web.exit);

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
