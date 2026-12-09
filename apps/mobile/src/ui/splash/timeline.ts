// The animated splash's loop as pure functions of time (rebrand spec § The
// animated splash). Worklets: AnimatedSplash runs them on the UI thread, so the
// loop keeps going while JavaScript is busy starting the app.
//
//   0–150     the coin fades in above the opening
//   150–750   it falls (ease-in) through the opening, behind the pocket's front
//   600–950   the bar draws in from the left; its tip reaches the coin's path
//             only once the coin is inside (about 100 ms after)
//   750–950   the pocket dips 3 units and springs back with one small overshoot
//   950–1600  the closed mark
//   1600–1900 the bar wipes away to the right
//   1900–2200 the open pocket, then the loop starts again
//
// The static splash is the open pocket, the loop's first frame. Every launch
// plays the first drop (0–950) before the splash may leave; after that it
// loops only while the app is still loading.
import { SPLASH_MARK } from "@pocket/shared";

export const LOOP_MS = 2200;
export const SETTLE_MAX_MS = 200;
/** When the loop shows the closed mark. */
const CLOSED_FROM = 950;
const CLOSED_TO = 1600;
const WIPE_END = 1900;

const COIN_FROM = SPLASH_MARK.coinFromY;
const COIN_TO = SPLASH_MARK.coinToY;

export type SplashFrame = {
  /** null once the coin is inside the pocket. `cy` in mark units. */
  coin: { opacity: number; cy: number } | null;
  /** Fractions 0..1 along the bar, from its left end. Hidden when to <= from. */
  bar: { from: number; to: number };
  /** How far the pocket and bar sit below rest, in mark units (+ is down). */
  dip: number;
};

/** The static splash's picture: the open pocket, no coin, no bar. */
export const OPEN: SplashFrame = {
  coin: null,
  bar: { from: 0, to: 0 },
  dip: 0,
};

/** The end of the first drop: the closed mark, where the splash may leave. */
export const FIRST_DROP_MS = CLOSED_FROM;

/** Whether the splash may start leaving `elapsedMs` after its loop began. */
export function mayLeave(elapsedMs: number): boolean {
  "worklet";
  return elapsedMs >= FIRST_DROP_MS;
}

export const CLOSED: SplashFrame = {
  coin: null,
  bar: { from: 0, to: 1 },
  dip: 0,
};

function closed(): SplashFrame {
  "worklet";
  return { coin: null, bar: { from: 0, to: 1 }, dip: 0 };
}

function easeInOut(p: number): number {
  "worklet";
  return p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
}

function clamp01(p: number): number {
  "worklet";
  return Math.max(0, Math.min(p, 1));
}

/** The frame `t` ms into the loop (any t ≥ 0; it repeats every LOOP_MS). */
export function frameAt(time: number): SplashFrame {
  "worklet";
  const t = time % LOOP_MS;
  if (t >= CLOSED_FROM && t < CLOSED_TO) return closed();

  let coin: SplashFrame["coin"] = null;
  if (t < 150) coin = { opacity: t / 150, cy: COIN_FROM };
  else if (t < 750) {
    const p = (t - 150) / 600;
    coin = { opacity: 1, cy: COIN_FROM + (COIN_TO - COIN_FROM) * p * p };
  }

  let dip = 0;
  if (t >= 750 && t < CLOSED_FROM) {
    const u = (t - 750) / 200;
    dip =
      u < 0.6
        ? 3 * Math.sin((Math.PI * u) / 0.6)
        : -0.8 * Math.sin((Math.PI * (u - 0.6)) / 0.4);
  }

  if (t < CLOSED_FROM)
    return {
      coin,
      bar: { from: 0, to: easeInOut(clamp01((t - 600) / 350)) },
      dip,
    };
  if (t < WIPE_END)
    return {
      coin: null,
      bar: { from: easeInOut((t - CLOSED_TO) / (WIPE_END - CLOSED_TO)), to: 1 },
      dip: 0,
    };
  return { coin: null, bar: { from: 1, to: 1 }, dip: 0 };
}

/** How long settling from loop time `t0` to the closed mark takes (ms). */
export function settleDuration(t0: number): number {
  "worklet";
  const t = t0 % LOOP_MS;
  if (t >= CLOSED_FROM && t < CLOSED_TO) return 0;
  if (t < CLOSED_FROM) return Math.min(SETTLE_MAX_MS, CLOSED_FROM - t);
  return Math.min(SETTLE_MAX_MS, Math.min(t, WIPE_END) - CLOSED_TO);
}

/**
 * The frame `s` ms after the app became ready at loop time `t0`. Before the
 * closed mark, the loop plays on faster (a coin in flight finishes its fall);
 * during or after the wipe, the bar draws back in.
 */
export function settleFrame(t0: number, s: number): SplashFrame {
  "worklet";
  const t = t0 % LOOP_MS;
  const d = settleDuration(t);
  if (s >= d) return closed();
  if (s <= 0) return frameAt(t);
  const p = s / d;
  if (t < CLOSED_FROM) return frameAt(t + (CLOSED_FROM - t) * p);
  const from = Math.min(t, WIPE_END);
  return frameAt(from - (from - CLOSED_TO) * p);
}

/** Settling from `t0`, for callers on the JS thread (and tests). */
export function settle(t0: number): {
  durationMs: number;
  frame: (s: number) => SplashFrame;
} {
  return { durationMs: settleDuration(t0), frame: (s) => settleFrame(t0, s) };
}
