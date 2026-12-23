// The splash's exit into the hero card (round 2 item 11: the card flashed
// twice at launch). The card must appear once: the splash fades out only
// when it is nearly the card, and never comes back.
import { motion } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";
import { EXIT_FADE_FROM, exitFrame, FADE, SHRINK } from "./exit";

// ui/motion reads its curves there; the splash's springs need none.
vi.mock("react-native-reanimated", () => ({}));

const W = { width: 412, height: 915 };
const CARD = { x: 16, y: 230, width: 380, height: 190 };

/** Reanimated 4's withSpring takes mass 4 when a config leaves it out. */
const REANIMATED_DEFAULT_MASS = 4;

/** Progress of withSpring(1) from 0, sampled every 4 ms for `ms`. */
function springPath(
  c: { stiffness: number; damping: number; mass?: number },
  ms = 1500,
) {
  const m = c.mass ?? REANIMATED_DEFAULT_MASS;
  let x = 0;
  let v = 0;
  const out: number[] = [];
  const dt = 0.0005;
  for (let i = 0; i * dt * 1000 < ms; i++) {
    const a = (-c.stiffness * (x - 1) - c.damping * v) / m;
    v += a * dt;
    x += v * dt;
    if (i % 8 === 0) out.push(x);
  }
  return out;
}

describe("the exit springs", () => {
  it("carry mass 1, so the token's damping ratio is the real one", () => {
    for (const [config, token] of [
      [SHRINK, motion.expressive.spatialDefault],
      [FADE, motion.standard.effectsDefault],
    ] as const) {
      expect(config.mass).toBe(1);
      const ratio =
        config.damping / (2 * Math.sqrt(config.stiffness * config.mass));
      expect(ratio).toBeCloseTo(token.dampingRatio, 6);
    }
  });

  it("never brings the splash back once it has faded (the second flash)", () => {
    const path = springPath(SHRINK);
    const gone = path.findIndex((p) => exitFrame(p, W, CARD).opacity === 0);
    expect(gone).toBeGreaterThan(0);
    // ζ 0.8 settles with a 0.02 % ripple: under 1 % opacity, unseen.
    for (const p of path.slice(gone))
      expect(exitFrame(p, W, CARD).opacity).toBeLessThan(0.01);
  });

  it("would with mass left out: the spring's undershoot re-entered the fade", () => {
    const { mass: _, ...withoutMass } = SHRINK;
    const path = springPath(withoutMass);
    const gone = path.findIndex((p) => p >= 1);
    expect(Math.min(...path.slice(gone))).toBeLessThan(EXIT_FADE_FROM);
  });
});

describe("exitFrame", () => {
  /** The rectangle a frame draws, from the full-window view's transform. */
  function rect(p: number) {
    const f = exitFrame(p, W, CARD);
    const width = W.width * f.scaleX;
    const height = W.height * f.scaleY;
    return {
      x: W.width / 2 + f.translateX - width / 2,
      y: W.height / 2 + f.translateY - height / 2,
      width,
      height,
      opacity: f.opacity,
    };
  }

  it("starts as the whole window, opaque", () => {
    const r = rect(0);
    expect(r.x).toBeCloseTo(0);
    expect(r.y).toBeCloseTo(0);
    expect(r.width).toBeCloseTo(W.width);
    expect(r.height).toBeCloseTo(W.height);
    expect(r.opacity).toBe(1);
  });

  it("ends as the card, gone", () => {
    const r = rect(1);
    expect(r.x).toBeCloseTo(CARD.x);
    expect(r.y).toBeCloseTo(CARD.y);
    expect(r.width).toBeCloseTo(CARD.width);
    expect(r.height).toBeCloseTo(CARD.height);
    expect(r.opacity).toBe(0);
  });

  it("moves each edge in a straight line, as the layout version did", () => {
    const r = rect(0.4);
    expect(r.x).toBeCloseTo(0.4 * CARD.x);
    expect(r.y).toBeCloseTo(0.4 * CARD.y);
    expect(r.width).toBeCloseTo(W.width + 0.4 * (CARD.width - W.width));
    expect(r.height).toBeCloseTo(W.height + 0.4 * (CARD.height - W.height));
  });

  it("stays opaque while it is still much bigger than the card (the first flash)", () => {
    expect(rect(0.9).opacity).toBe(1);
    expect(rect(EXIT_FADE_FROM).opacity).toBe(1);
    expect(EXIT_FADE_FROM).toBeGreaterThanOrEqual(0.95);
  });

  it("is gone past the card on an overshoot", () => {
    expect(rect(1.02).opacity).toBe(0);
  });
});
