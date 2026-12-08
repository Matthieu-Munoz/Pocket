import { motion } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { springFor } from "./motion";

describe("springFor", () => {
  it("turns a token spring into Reanimated's stiffness and damping (mass 1)", () => {
    const s = springFor(motion.expressive.spatialFast);
    expect(s.stiffness).toBe(800);
    expect(s.mass).toBe(1);
    // damping = ratio × 2√(stiffness × mass)
    expect(s.damping).toBeCloseTo(0.6 * 2 * Math.sqrt(800), 6);
  });

  it("keeps the standard scheme critically damped enough not to overshoot much", () => {
    const s = springFor(motion.standard.spatialFast);
    expect(s.stiffness).toBe(1400);
    expect(s.damping).toBeCloseTo(0.9 * 2 * Math.sqrt(1400), 6);
  });
});
