// WCAG contrast of the color pairs Pocket draws, in all four schemes
// (rebrand spec § Accessibility; docs/design/10-accessibility.md).
import { describe, expect, it } from "vitest";
import { colors, groups, pocket, SCHEMES, type Scheme } from "./theme";

type Name = string;

function color(scheme: Scheme, name: Name): string {
  const roles = colors[scheme] as Record<string, string>;
  const layer = pocket[scheme] as Record<string, string>;
  const v = roles[name] ?? layer[name];
  if (!v) throw new Error(`no color ${name} in ${scheme}`);
  return v;
}

function luminance(hex: string): number {
  const c = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return (
    0.2126 * (c[0] as number) +
    0.7152 * (c[1] as number) +
    0.0722 * (c[2] as number)
  );
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

/** Text on a background: 4.5:1. */
const TEXT: [Name, Name][] = [
  ["onSurface", "surface"],
  ["onSurfaceVariant", "surface"],
  ["primary", "surface"],
  ["onSurface", "field"],
  ["onSurfaceVariant", "field"],
  ["primary", "field"],
  ["error", "field"],
  ["onBrand", "brand"],
  ["brandPencil", "brand"],
  ["onHeroSwipe", "heroSwipe"],
  ["onPrimary", "primary"],
  ["onPrimaryContainer", "primaryContainer"],
  ["onNavIndicator", "navIndicator"],
  ["onSurface", "object"],
  // The highlighter (02-color § The highlighter; 10-accessibility § Color
  // and contrast): its high-contrast values are a hand-written exception.
  ["onHighlight", "highlight"],
];

/** Control boundaries and focus indicators: 3:1 (WCAG 1.4.11). */
const NON_TEXT: [Name, Name][] = [
  ["fieldBorder", "field"],
  ["fieldBorder", "surface"],
  ["primary", "surface"],
  ["primary", "field"],
];

describe("contrast", () => {
  it("computes WCAG ratios", () => {
    expect(contrast("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrast("#3A47E7", "#FFFFFF")).toBeCloseTo(6.48, 1);
  });

  for (const scheme of SCHEMES) {
    it(`text pairs reach 4.5:1 (${scheme})`, () => {
      for (const [fg, bg] of TEXT) {
        const ratio = contrast(color(scheme, fg), color(scheme, bg));
        expect(ratio, `${fg} on ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    });

    it(`boundaries reach 3:1 (${scheme})`, () => {
      for (const [fg, bg] of NON_TEXT) {
        const ratio = contrast(color(scheme, fg), color(scheme, bg));
        expect(ratio, `${fg} against ${bg}`).toBeGreaterThanOrEqual(3);
      }
    });

    it(`group accents read against the page and the progress track (${scheme})`, () => {
      // WCAG 1.4.11: bar fills and chart segments are non-text, 3:1.
      for (const [name, g] of Object.entries(groups)) {
        const accent = (g[scheme] as Record<string, string>).accent as string;
        for (const bg of ["surface", "surfaceContainerHigh"])
          expect(
            contrast(accent, color(scheme, bg)),
            `${name} accent on ${bg}`,
          ).toBeGreaterThanOrEqual(3);
      }
    });

    it(`group colors hold their text (${scheme})`, () => {
      for (const [name, g] of Object.entries(groups)) {
        const c = g[scheme] as Record<string, string>;
        expect(
          contrast(c.onFill as string, c.fill as string),
          `${name} onFill`,
        ).toBeGreaterThanOrEqual(4.5);
        expect(
          contrast(c.onContainer as string, c.container as string),
          `${name} onContainer`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});
