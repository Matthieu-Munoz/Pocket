// The 130 % threshold (03-typography § Scaling) as the device reports it:
// Android's font scale is a float, so 130 % reads 1.2999999523162842 in
// JavaScript, under 1.3; it must still count as 130 %.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import {
  FONT_SCALE_RELAYOUT_MS,
  fontScaleChanged,
  fontScaleKey,
  scaleAtLeast,
  stacksAt,
} from "./font-scale";

describe("stacksAt", () => {
  it("counts the device's 130 % (a float under 1.3)", () => {
    expect(stacksAt(Math.fround(1.3))).toBe(true);
    expect(stacksAt(1.3)).toBe(true);
    expect(stacksAt(Math.fround(1.5))).toBe(true);
    expect(stacksAt(2)).toBe(true);
  });

  it("leaves 115 % and below alone", () => {
    expect(stacksAt(Math.fround(1.15))).toBe(false);
    expect(stacksAt(1)).toBe(false);
    expect(stacksAt(Math.fround(0.85))).toBe(false);
  });
});

// Phase 7, MK2: rows restack in place after a font size change. The main
// activity has React Native's root view measure again (plugins/font-scale.js);
// a commit after it lays the tree out at the new scale. The root layout
// makes that commit (a nudge) a moment after the scale changes.
describe("the relayout after a font size change", () => {
  it("counts a change to the hundredth, not a float's noise", () => {
    expect(fontScaleChanged(1, 2)).toBe(true);
    expect(fontScaleChanged(2, 1)).toBe(true);
    expect(fontScaleChanged(1.3, Math.fround(1.3))).toBe(false);
    expect(fontScaleChanged(1, 1)).toBe(false);
  });

  it("nudges twice: after the root view's next frame, and once more later", () => {
    expect(FONT_SCALE_RELAYOUT_MS).toHaveLength(2);
    const [first, second] = FONT_SCALE_RELAYOUT_MS;
    expect(first).toBeGreaterThanOrEqual(50);
    expect(second).toBeGreaterThan(first ?? 0);
    expect(second).toBeLessThanOrEqual(1000);
  });
});

describe("fontScaleKey (the Compose top bar's remount, MF-1)", () => {
  it("changes with the font size, to the hundredth", () => {
    expect(fontScaleKey(1)).not.toBe(fontScaleKey(Math.fround(1.15)));
    expect(fontScaleKey(Math.fround(1.3))).toBe(fontScaleKey(1.3));
  });
});

describe("font scale thresholds (AS-04)", () => {
  it("reads a threshold to the hundredth, as the device hands it", () => {
    expect(scaleAtLeast(Math.fround(1.7), 1.7)).toBe(true);
    expect(scaleAtLeast(1.6999999, 1.7)).toBe(true);
    expect(scaleAtLeast(Math.fround(1.5), 1.7)).toBe(false);
  });

  it("compares no font scale to a number outside font-scale.ts", () => {
    const SRC = decodeURIComponent(new URL("../", import.meta.url).pathname);
    const files = (dir: string): string[] =>
      readdirSync(dir).flatMap((entry) => {
        const path = join(dir, entry);
        if (statSync(path).isDirectory()) return files(path);
        return /\.tsx?$/.test(entry) && !/\.test\.tsx?$/.test(entry)
          ? [path]
          : [];
      });
    // `width / fontScale < 360` is a width, not a scale; `<= 0` a guard.
    const RAW =
      /(?<![/*]\s*)\bfontScale\s*(?:>=|>|<=|<)\s*(?!0\b)\d+(?:\.\d+)?/g;
    const found = files(SRC)
      .map((path) => relative(SRC, path))
      .filter((file) => file !== "ui/font-scale.ts")
      .flatMap((file) =>
        [...readFileSync(join(SRC, file), "utf8").matchAll(RAW)].map(
          (m) => `${file}: ${m[0]}`,
        ),
      );
    expect(found).toEqual([]);
  });
});
