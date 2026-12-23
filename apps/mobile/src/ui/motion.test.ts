import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { motion } from "@pocket/tokens";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-native-reanimated", () => ({
  Easing: { bezier: (...points: number[]) => ({ bezier: points }) },
  ReduceMotion: { Never: "never" },
}));

const { EXIT, EXIT_FADE, fadeFor, springFor, springLayout, timingFor } =
  await import("./motion");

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

describe("timingFor", () => {
  it("reads a token's duration and its curve", () => {
    expect(timingFor(motion.web.exit)).toEqual({
      duration: 150,
      easing: { bezier: [0.3, 0, 0.8, 0.15] },
    });
  });

  it("plays a duration alone on the emphasized curve", () => {
    expect(timingFor(motion.budget.plan)).toEqual({
      duration: 450,
      easing: { bezier: [0.2, 0, 0, 1] },
    });
  });

  it("refuses a spring's sampled curve: that motion is a spring here", () => {
    expect(() => timingFor(motion.web.spatialFast).easing).toThrow(/spring/);
  });

  it("EXIT is the exit token, and EXIT_FADE its opacity, kept by Remove animations", () => {
    expect(EXIT).toEqual(timingFor(motion.web.exit));
    expect(EXIT_FADE).toEqual({ ...EXIT, reduceMotion: "never" });
  });
});

describe("fadeFor", () => {
  it("is the token's spring, and plays with Remove animations on", () => {
    const token = motion.expressive.effectsDefault;
    expect(fadeFor(token)).toEqual({
      ...springFor(token),
      reduceMotion: "never",
    });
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

/** Curves still written in a screen; the round's second task empties this. */
const OWN_CURVES: string[] = [
  "ui/activity/ActivityPocketView.tsx",
  "ui/activity/SwipeRow.tsx",
  "ui/add/AmountEntry.tsx",
  "ui/ahead/Forecast.tsx",
  "ui/close/CloseParts.tsx",
  "ui/close/PocketSlips.tsx",
  "ui/objects/FilledPocket.tsx",
  "ui/objects/SlantedLevel.tsx",
  "ui/objects/SlipStack.tsx",
  "ui/plan/PlanBoard.tsx",
  "ui/plan/PlanSplit.tsx",
  "ui/system/AddButtonSecond.tsx",
  "ui/system/snackbar/SnackbarHost.tsx",
];
/** Lengths still written in a screen; the same. */
const OWN_LENGTHS: string[] = [
  "ui/close/CloseParts.tsx",
  "ui/close/PocketSlips.tsx",
];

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

  // One author for every curve and length (motion round, M1). The files
  // below still write their own; the list only ever gets shorter.
  it("writes no curve by hand: they come from EXIT and timingFor", () => {
    const hand = files
      .map(read)
      .filter(([, code]) => /\bEasing\.\w+\(/.test(code))
      .map(([f]) => f);
    expect(hand).toEqual(OWN_CURVES);
  });

  it("names no length by hand either", () => {
    const hand = files
      .map(read)
      .filter(([, code]) => handTimed(code))
      .map(([f]) => f);
    expect(hand).toEqual(OWN_LENGTHS);
  });
});

/** Whether a duration in `code` is a number, or a constant that is one. */
function handTimed(code = ""): boolean {
  if (/(\.duration|\btimingFor)\(\s*\d/.test(code)) return true;
  return [
    ...code.matchAll(/\bduration\s*:\s*([A-Za-z_]\w*)\b(?!\s*[.(])/g),
  ].some(([, name]) => new RegExp(`\\bconst ${name}\\s*=\\s*\\d`).test(code));
}

describe("handTimed", () => {
  it.each([
    ["withTiming(0, { duration: RISE_MS });\nconst RISE_MS = 350;", true],
    ["FadeIn.duration(200)", true],
    ["timingFor(450)", true],
    ["const HALF = motion.web.exit.duration / 2; x({ duration: HALF })", false],
    ["withTiming(0, { duration: motion.budget.plan })", false],
    ["timingFor(motion.budget.plan)", false],
  ])("%s: %s", (code, wrong) => {
    expect(handTimed(code)).toBe(wrong);
  });
});
