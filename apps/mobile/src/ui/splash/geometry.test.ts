import { readFileSync } from "node:fs";
import { SPLASH_MARK } from "@pocket/shared";
import { describe, expect, it } from "vitest";
import { barPath, SPLASH_COLORS } from "./geometry";

const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
const asset = (name: string) =>
  readFileSync(
    new URL(`../../../assets/brand/${name}`, import.meta.url),
    "utf8",
  );
const appJson = JSON.parse(
  readFileSync(new URL("../../../app.json", import.meta.url), "utf8"),
);
const splashPlugin = appJson.expo.plugins.find(
  (p: unknown) => Array.isArray(p) && p[0] === "expo-splash-screen",
)[1];

describe("splash geometry", () => {
  it("draws the whole bar exactly as the static splash", () => {
    const ours = numbers(barPath(0, 1));
    const theirs = numbers(SPLASH_MARK.bar);
    expect(ours).toHaveLength(theirs.length);
    for (const [i, v] of ours.entries())
      expect(v, `number ${i}`).toBeCloseTo(theirs[i] as number, 2);
  });

  it("draws nothing for an empty bar and stays inside the bar when cut", () => {
    expect(barPath(0, 0)).toBe("");
    expect(barPath(1, 1)).toBe("");
    // x of every M/L point (the arcs end on the next L or on M).
    const lineXs = (d: string) =>
      [...d.matchAll(/[ML](-?[\d.]+) /g)].map((m) => Number(m[1]));
    const xs = lineXs(barPath(0, 1));
    const half = lineXs(barPath(0.25, 0.75));
    expect(Math.min(...half)).toBeGreaterThan(Math.min(...xs));
    expect(Math.max(...half)).toBeLessThan(Math.max(...xs));
  });

  it("uses the colors of the static splash", () => {
    expect(splashPlugin.backgroundColor).toBe(SPLASH_COLORS.background.light);
    expect(splashPlugin.dark.backgroundColor).toBe(
      SPLASH_COLORS.background.dark,
    );
    // The static splash is the open pocket, the loop's first frame; the bar
    // it draws in is the app icon's.
    const svg = asset("splash-icon.svg");
    expect(svg).toContain(
      `fill="${SPLASH_COLORS.pocket}" d="${SPLASH_MARK.body}"`,
    );
    expect(svg).not.toContain(SPLASH_MARK.bar);
    expect(asset("splash-icon-dark.svg")).toBe(svg);
    expect(asset("app-icon-foreground.svg")).toContain(
      `fill="${SPLASH_COLORS.highlight}" d="${SPLASH_MARK.bar}"`,
    );
  });

  it("is drawn where the native splash puts its 96 dp image", () => {
    expect(splashPlugin.imageWidth).toBe(96);
    const [, , markSize] = SPLASH_MARK.markBox
      .split(" ")
      .map(Number) as number[];
    const [vx, vy, vs] = SPLASH_MARK.viewBox.split(" ").map(Number) as number[];
    const [mx, my] = SPLASH_MARK.markBox.split(" ").map(Number) as number[];
    // Same centre, so the mark stays put when the drawing grows around it.
    expect((vx as number) + (vs as number) / 2).toBeCloseTo(
      (mx as number) + (markSize as number) / 2,
      2,
    );
    expect((vy as number) + (vs as number) / 2).toBeCloseTo(
      (my as number) + (markSize as number) / 2,
      2,
    );
  });
});
