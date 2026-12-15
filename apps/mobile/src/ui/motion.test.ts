import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { motion } from "@pocket/tokens";
import { describe, expect, it } from "vitest";
import { springFor, springLayout } from "./motion";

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

/** A layout animation builder that records what it is told. */
function recorder() {
  const calls: [string, number | undefined][] = [];
  const builder = {
    calls,
    springify(duration?: number) {
      calls.push(["springify", duration]);
      return builder;
    },
    damping(v: number) {
      calls.push(["damping", v]);
      return builder;
    },
    dampingRatio(v: number) {
      calls.push(["dampingRatio", v]);
      return builder;
    },
    stiffness(v: number) {
      calls.push(["stiffness", v]);
      return builder;
    },
    mass(v: number) {
      calls.push(["mass", v]);
      return builder;
    },
  };
  return builder;
}

describe("springLayout", () => {
  // Gaps after round 2: a builder given `.dampingRatio()` puts Reanimated 4
  // in duration mode (550 ms, mass 4, the stiffness ignored); a bare
  // `.springify()` takes its default spring (mass 4). Either way the token
  // isn't the spring that plays.
  it("gives the builder the token's damping, stiffness and mass 1, never a ratio", () => {
    const b = recorder();
    springLayout(b, motion.standard.spatialDefault);
    const s = springFor(motion.standard.spatialDefault);
    expect(b.calls).toEqual(
      expect.arrayContaining([
        ["springify", undefined],
        ["damping", s.damping],
        ["stiffness", s.stiffness],
        ["mass", 1],
      ]),
    );
    expect(b.calls.map(([name]) => name)).not.toContain("dampingRatio");
  });
});

// Every spring in the app, by reading the source: the splash's springs had
// no mass (round 2 item 11), and the layout builders after it.
const SRC = join(import.meta.dirname, "..");
const MOTION = join(import.meta.dirname, "motion.ts");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

/** The top-level arguments of each `withSpring(…)` call in `code`. */
function withSpringCalls(code: string): string[][] {
  const calls: string[][] = [];
  for (const m of code.matchAll(/\bwithSpring\(/g)) {
    let depth = 0;
    let arg = "";
    const args: string[] = [];
    for (let i = (m.index ?? 0) + m[0].length; i < code.length; i++) {
      const c = code[i];
      if (c === "(" || c === "[" || c === "{") depth++;
      if (c === ")" || c === "]" || c === "}") {
        if (depth === 0) break;
        depth--;
      }
      if (c === "," && depth === 0) {
        args.push(arg.trim());
        arg = "";
      } else arg += c;
    }
    if (arg.trim()) args.push(arg.trim());
    calls.push(args);
  }
  return calls;
}

describe("every spring in apps/mobile/src", () => {
  const files = sources(SRC).filter((f) => f !== MOTION);
  const read = (f: string) => [relative(SRC, f), readFileSync(f, "utf8")];

  it("is a layout builder only through springLayout", () => {
    const bare = files
      .map(read)
      .filter(([, code]) =>
        /\.springify\(|\.dampingRatio\(|\.mass\(/.test(code),
      )
      .map(([f]) => f);
    expect(bare).toEqual([]);
  });

  it("passes withSpring a named config (springFor's), never Reanimated's default", () => {
    const wrong: string[] = [];
    for (const [f, code] of files.map(read))
      for (const args of withSpringCalls(code)) {
        const config = args[1];
        // One argument: Reanimated's default spring, mass 4. An inline
        // object: a hand-written config that can leave mass out.
        if (!config || config.startsWith("{"))
          wrong.push(`${f}: withSpring(${args.join(", ")})`);
      }
    expect(wrong).toEqual([]);
  });

  // Phase 7 MK2: motion tokens on every kit component. A timed animation
  // (the snackbar's exit) takes its duration from the tokens too.
  it("times nothing by hand: a duration comes from the motion tokens", () => {
    const hand = files
      .map(read)
      .filter(([, code]) => /\bduration\s*:\s*\d/.test(code))
      .map(([f]) => f);
    expect(hand).toEqual([]);
  });

  it("writes no damping or stiffness by hand: they come from springFor", () => {
    const hand = files
      .map(read)
      .filter(([, code]) => /\b(damping|stiffness|mass)\s*:/.test(code))
      .map(([f]) => f);
    expect(hand).toEqual([]);
  });
});
