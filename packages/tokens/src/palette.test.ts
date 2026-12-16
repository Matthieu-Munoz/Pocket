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

  // 02-color § Object colors: 17 % of the fill in #ECEAF6, 14 % in #181B38.
  it("washes every group's fill into its track", () => {
    for (const g of GROUPS) {
      const group = tokens.color.group[g];
      expect(group.light.track.$value, g).toBe(
        mix(group.light.fill.$value, "#ECEAF6", 0.17),
      );
      expect(group.dark.track.$value, g).toBe(
        mix(group.dark.fill.$value, "#181B38", 0.14),
      );
      for (const m of ["lightHighContrast", "darkHighContrast"])
        expect(group[m].track.$value, g).toBe("{color.role.surface}");
    }
  });
});

/** `share` of `top` over `base`, channel by channel in sRGB. */
function mix(top: string, base: string, share: number): string {
  return `#${[1, 3, 5]
    .map((i) => {
      const at = (hex: string) => Number.parseInt(hex.slice(i, i + 2), 16);
      return Math.round(at(top) * share + at(base) * (1 - share))
        .toString(16)
        .padStart(2, "0");
    })
    .join("")
    .toUpperCase()}`;
}
