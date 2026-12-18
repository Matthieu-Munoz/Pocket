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
  // Pocket objects (02-color § Object colors): ink and pencil on paper, on
  // the slips behind, on the account path's card; white on a past month.
  ["onSurface", "slip"],
  ["onSurfaceVariant", "slip"],
  ["onSurface", "slipBehind"],
  ["onSurfaceVariant", "slipBehind"],
  ["onSurface", "slipFar"],
  ["onSurfaceVariant", "slipFar"],
  ["onPast", "past"],
  ["onSurface", "path"],
  ["onSurfaceVariant", "path"],
];

/** Control boundaries and focus indicators: 3:1 (WCAG 1.4.11). */
const NON_TEXT: [Name, Name][] = [
  ["fieldBorder", "field"],
  ["fieldBorder", "surface"],
  ["primary", "surface"],
  ["primary", "field"],
  ["pathLine", "path"],
];

/**
 * The polish round's roles (02-color § Plan and À venir colours): each holds
 * 3:1 where it is the only carrier, and in high contrast everywhere.
 */
const HC: readonly Scheme[] = ["highContrastLight", "highContrastDark"];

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

    it(`objects in a group color hold ink and pencil (${scheme})`, () => {
      // A bar's name runs over its level and its track; a level card's name
      // is ink and its planned balance pencil, on the container.
      const ink = color(scheme, "onSurface");
      const pencil = color(scheme, "onSurfaceVariant");
      for (const [name, g] of Object.entries(groups)) {
        const c = g[scheme] as Record<string, string>;
        for (const [what, fg, bg] of [
          ["ink on track", ink, c.track],
          ["ink on fill", ink, c.fill],
          ["ink on container", ink, c.container],
          ["pencil on container", pencil, c.container],
        ] as const)
          expect(
            contrast(fg, bg as string),
            `${name} ${what}`,
          ).toBeGreaterThanOrEqual(4.5);
      }
    });
  }

  for (const scheme of SCHEMES) {
    const hc = HC.includes(scheme);
    it(`Plan's split and month bars hold their marks (${scheme})`, () => {
      // On the brand pocket: fixed bills and everyday spending always 3:1;
      // savings, the palest, is named by its caption (in high contrast 3:1).
      const onBrand = [
        "planSegmentBill",
        "planSegmentSpending",
        ...(hc ? ["planSegmentSavings"] : []),
      ];
      for (const fg of onBrand)
        expect(
          contrast(color(scheme, fg), color(scheme, "brand")),
          `${fg} on brand`,
        ).toBeGreaterThanOrEqual(3);
      // On the page (a future month, the month list): named by their
      // captions and months, like a group's track; 3:1 in high contrast.
      if (hc)
        for (const fg of [
          "planSegmentBillFuture",
          "planSegmentSpendingFuture",
          "planSegmentSavingsFuture",
          "monthBar",
          "monthBarHover",
          "rule",
        ])
          expect(
            contrast(color(scheme, fg), color(scheme, "surface")),
            `${fg} on the page`,
          ).toBeGreaterThanOrEqual(3);
      // The current month's bar stands out from the others.
      expect(
        contrast(color(scheme, "primary"), color(scheme, "monthBar")),
        "current month against the others",
      ).toBeGreaterThanOrEqual(hc ? 3 : 2);
    });

    it(`Mois après mois' level holds its ink (${scheme})`, () => {
      for (const bg of ["monthLevel", "monthLevelTrack"])
        expect(
          contrast(color(scheme, "onSurface"), color(scheme, bg)),
          `ink on ${bg}`,
        ).toBeGreaterThanOrEqual(4.5);
    });
  }

  it("object pairs are as 02-color § Object colors writes them", () => {
    for (const [fg, bg, light, dark] of [
      ["onSurface", "slip", 17.1, 11.1],
      ["onSurfaceVariant", "slipBehind", 7.5, 9.7],
      ["onSurfaceVariant", "slipFar", 6.8, 10.3],
      ["onPast", "past", 12.8, 15.8],
      ["pathLine", "path", 5.0, 6.5],
    ] as const) {
      expect(
        contrast(color("light", fg), color("light", bg)),
        `${fg} on ${bg}, light`,
      ).toBeCloseTo(light, 1);
      expect(
        contrast(color("dark", fg), color("dark", bg)),
        `${fg} on ${bg}, dark`,
      ).toBeCloseTo(dark, 1);
    }
  });
});
