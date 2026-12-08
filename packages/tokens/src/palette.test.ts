import { readFileSync } from "node:fs";
import { argbFromHex, Hct } from "@material/material-color-utilities";
import { describe, expect, it } from "vitest";

const tokens = JSON.parse(
  readFileSync(
    new URL("../../../docs/design/tokens.json", import.meta.url),
    "utf8",
  ),
);
const MODES = ["light", "dark", "lightHighContrast", "darkHighContrast"];
const GROUPS = Object.keys(tokens.color.group).filter(
  (k) => !k.startsWith("$"),
);

const role = (name: string, mode: string): string =>
  tokens.color.role[name][mode].$value;
const hct = (hex: string) => Hct.fromInt(argbFromHex(hex));

describe("generated palette (rebrand)", () => {
  it("keeps the brand colors", () => {
    expect(role("primary", "light")).toBe("#3A47E7");
    expect(role("tertiaryFixed", "dark")).toBe("#FFE255");
  });

  it("tints the light page with Encre's hue", () => {
    const page = hct(role("surface", "light"));
    expect(page.hue).toBeGreaterThan(270);
    expect(page.hue).toBeLessThan(295);
    expect(page.chroma).toBeGreaterThanOrEqual(3);
    expect(Math.round(page.tone)).toBe(96);
    expect(role("surfaceContainerLowest", "light")).toBe("#FFFFFF");
  });

  it("makes the dark page a deep ink navy", () => {
    const night = hct(role("surface", "dark"));
    expect(night.chroma).toBeGreaterThanOrEqual(8);
    expect(night.tone).toBeLessThanOrEqual(10);
  });

  it("has a Nuit palette", () => {
    expect(tokens.color.palette.night.T6.$value).toMatch(/^#[0-9A-F]{6}$/);
  });

  it("gives every group a fill and an on-fill in every mode", () => {
    for (const g of GROUPS)
      for (const m of MODES)
        for (const r of ["fill", "onFill"])
          expect(tokens.color.group[g][m][r].$value).toMatch(
            /^(#[0-9A-F]{6}|\{.+\})$/,
          );
  });
});
