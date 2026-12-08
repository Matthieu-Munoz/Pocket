import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");

describe("globals.css", () => {
  it("imports Tailwind, then the Pocket tokens", () => {
    const tailwind = css.indexOf('@import "tailwindcss"');
    const tokens = css.indexOf('@import "@pocket/tokens/css"');
    expect(tailwind).toBeGreaterThanOrEqual(0);
    expect(tokens).toBeGreaterThan(tailwind);
  });

  it("has no raw hex color (colors come from @pocket/tokens only)", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it("has no raw rgb/hsl/oklch color either", () => {
    expect(css).not.toMatch(/\b(rgb|rgba|hsl|hsla|oklch|oklab)\(/);
  });

  it("sets the page colors and font from tokens", () => {
    expect(css).toMatch(/bg-background/);
    expect(css).toMatch(/text-on-background/);
    expect(css).toMatch(/font-sans/);
  });
});
