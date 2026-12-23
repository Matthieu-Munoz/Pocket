import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  breakpoint,
  colors,
  corner,
  elevation,
  google,
  groups,
  hatch,
  icon,
  lock,
  motion,
  objectType,
  opacity,
  pocket,
  SCHEMES,
  shadow,
  size,
  space,
  type,
} from "./theme";

const css = readFileSync(new URL("../css/tokens.css", import.meta.url), "utf8");

/** The declarations inside the first block that follows `selector`. */
function block(selector: string): string {
  const start = css.indexOf(selector);
  if (start === -1) throw new Error(`no block for ${selector}`);
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  throw new Error(`unclosed block for ${selector}`);
}

function declarations(body: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    out.set(m[1] as string, (m[2] as string).trim());
  }
  return out;
}

describe("lock: Android's off-grid lock values, named (AS-10b, D14.8)", () => {
  it("keeps every lock value exact, so nothing moves on screen", () => {
    expect(lock.space).toEqual({
      gap: 7,
      cardTop: 13,
      card: 14,
      rowGap: 11,
      tight: 3,
      inner: 10,
      pathBottom: 9,
      rowPadV: 5,
      sheetCaption: 18,
      detailIndent: 26,
      ticketGap: 13,
    });
    expect(lock.size).toMatchObject({
      objectRow: 44,
      pocketBelowOverlap: -38,
      sheetRow: 50,
      sheetMonth: 36,
      slipMore: 46,
      sheetKey: 46,
      slipHidden: 38,
      slipChosenFrom: 18,
      objectIcon: 22,
      ticketStatusIcon: 15,
      spendingColumn: 54,
      spendingPanel: 92,
      spendingRow: 34,
      ticketBody: 104,
      ticketTall: 160,
      filledPocketWidth: 113,
      filledPocketHeight: 84,
      filledPocketWide: 150,
      potLidLift: -9,
      pathStroke: 2.5,
      ticketHole: 4,
      figureTravel: 5,
      figureMargin: 30,
      figurePad: 17,
      fitStep: 2,
      centsPull: 3,
      amountMin: 16,
      outOfSight: 500,
      skeletonTiny: 88,
      skeletonShort: 120,
      skeletonLong: 220,
      kitPage: 200,
    });
    expect(lock.corner).toEqual({
      figure: 10,
      key: 13,
      chipTight: 3,
      chipLoose: 5,
    });
    expect(lock.fontSize).toEqual({
      figureUnder: 15,
      ticketName: 15,
      note: 13,
      sheetTotal: 24,
    });
    expect(lock.lineHeight).toEqual({
      tight: 18,
      slipTitle: 21,
      figureUnder: 21,
      ticketName: 19,
      note: 18,
      sheetTotal: 26,
    });
    expect(lock.opacity).toEqual({
      chevron: 0.75,
      figureChevron: 0.7,
      ticketIcon: 0.8,
      hatchHighContrast: 0.6,
    });
    expect(lock.ratio).toEqual({
      twoARowAt: 1.6,
      captionCap: 1.4,
      digit: 0.75,
      odometerSide: 0.15,
      centsLine: 1.2,
    });
  });
});

describe("mobile theme", () => {
  it("has the pinned role values", () => {
    expect(colors.light.primary).toBe("#3A47E7");
    expect(colors.dark.primary).toBe("#BEC2FF");
    expect(colors.light.surface).toBe("#F4F2FF");
    expect(colors.dark.surface).toBe("#0D102E");
    expect(pocket.light.brand).toBe("#3A47E7");
    expect(pocket.dark.heroSwipe).toBe("#FFE255");
    expect(colors.dark.tertiaryContainer).toBe("#534600");
    expect(colors.highContrastLight.primary).toBe("#000A99");
    expect(colors.highContrastDark.primary).toBe("#F0EEFF");
  });

  it("has every light role in the three other maps", () => {
    const roles = Object.keys(colors.light).sort();
    expect(roles.length).toBe(49);
    for (const scheme of SCHEMES) {
      expect(Object.keys(colors[scheme]).sort()).toEqual(roles);
    }
  });

  it("resolves Pocket tokens per scheme", () => {
    expect(pocket.light.pencil).toBe(colors.light.onSurfaceVariant);
    expect(pocket.dark.ink).toBe(colors.dark.onSurface);
    expect(pocket.highContrastLight.highlight).toBe("#FFE255");
    expect(pocket.highContrastDark.highlight).toBe("#534600");
    expect(pocket.highContrastDark.pencilHatch).toBe(
      colors.highContrastDark.outline,
    );
    const tokens = Object.keys(pocket.light).sort();
    for (const scheme of SCHEMES) {
      expect(Object.keys(pocket[scheme]).sort()).toEqual(tokens);
    }
  });

  it("resolves group colors per scheme", () => {
    // T50 since the repass (foundations-04): 3:1 on the progress track.
    expect(groups.menthe.light.accent).toBe("#488360");
    expect(groups.menthe.highContrastLight.accent).toBe("#125133");
    expect(groups.menthe.highContrastDark.container).toBe(
      groups.menthe.dark.container,
    );
    expect(Object.keys(groups)).toHaveLength(15);
  });

  it("contains only resolved hex colors", () => {
    const all = [
      ...SCHEMES.flatMap((s) => Object.values(colors[s])),
      ...SCHEMES.flatMap((s) => Object.values(pocket[s])),
      ...Object.values(groups).flatMap((g) =>
        SCHEMES.flatMap((s) => Object.values(g[s])),
      ),
    ];
    for (const value of all) expect(value).toMatch(/^#[0-9A-F]{6}$/);
  });

  it("converts type, space, corners and sizes to numbers", () => {
    expect(type.bodyLarge).toEqual({
      fontSize: 16,
      lineHeight: 24,
      fontWeight: 400,
      letterSpacing: 0,
    });
    expect(type.amount.hero.fontSize).toBe(64);
    expect(type.amount.hero.minFontSize).toBe(44);
    expect(type.amount.heroCents.fontSize).toBe(32);
    expect(type.amount.pencilModifier.color).toBe("pencil");
    expect(space[4]).toBe(16);
    expect(space.half).toBe(2);
    expect(corner.medium).toBe(12);
    expect(size.button).toBe(40);
    expect(size.textField).toBe(52);
    expect(size.pressDepth).toBe(3);
    expect(type.headlineSmall.fontWeight).toBe(550);
    expect(motion.expressive.spatialFast).toEqual({
      dampingRatio: 0.6,
      stiffness: 800,
    });
    expect(motion.budget).toEqual({
      arrival: 400,
      balance: 700,
      pending: 300,
      plan: 450,
      slipFall: 260,
      slipLift: 350,
    });
    expect(motion.stagger.list).toBe(20);
  });
});

describe("web CSS", () => {
  const theme = declarations(block("@theme"));
  const dark = declarations(
    block("@media (prefers-color-scheme: dark) {\n  :root"),
  );
  const hcLight = declarations(
    block(
      "@media (prefers-contrast: more) and (prefers-color-scheme: light) {\n  :root",
    ),
  );
  const hcDark = declarations(
    block(
      "@media (prefers-contrast: more) and (prefers-color-scheme: dark) {\n  :root",
    ),
  );

  it("puts the light theme in an @theme block", () => {
    expect(css).toContain("--color-primary: #3A47E7");
    expect(theme.get("--color-primary")).toBe("#3A47E7");
    expect(theme.get("--color-on-primary")).toBe("#FFFFFF");
    expect(theme.get("--color-surface-container-high")).toBe(
      colors.light.surfaceContainerHigh,
    );
    expect(theme.get("--color-pencil")).toBe(colors.light.onSurfaceVariant);
    expect(theme.get("--color-group-menthe-accent")).toBe("#488360");
  });

  it("names type, radii and sizes per the naming table", () => {
    expect(theme.get("--text-body-large")).toBe("1rem");
    expect(theme.get("--text-body-large--line-height")).toBe("1.5rem");
    expect(theme.get("--text-body-large--font-weight")).toBe("400");
    expect(theme.get("--text-body-medium--letter-spacing")).toBe("0.0071em");
    expect(theme.get("--text-amount-hero")).toBe("5.5rem");
    // −0.96sp at 64sp: tracking −1.5 % (03-typography.md), whatever the size
    expect(theme.get("--text-amount-hero--letter-spacing")).toBe("-0.015em");
    expect(theme.get("--text-amount-hero-cents")).toBe("2.75rem");
    expect(theme.get("--elevation-shadow-level1")).toContain(
      "rgb(0 0 0 / 0.06)",
    );
    expect(theme.get("--radius-medium")).toBe("0.75rem");
    expect(theme.get("--spacing-button")).toBe("2.5rem");
    expect(theme.get("--duration-spatial-fast")).toBe("221ms");
    expect(theme.get("--easing-spatial-fast")).toMatch(/^linear\(/);
  });

  it("overrides every color in dark and both high-contrast schemes", () => {
    const colorNames = [...theme.keys()].filter((n) =>
      n.startsWith("--color-"),
    );
    expect(colorNames.length).toBe(49 + 44 + 15 * 7);
    for (const scheme of [dark, hcLight, hcDark]) {
      for (const name of colorNames) expect(scheme.has(name)).toBe(true);
    }
    expect(dark.get("--color-primary")).toBe("#BEC2FF");
    expect(dark.get("--color-tertiary-container")).toBe("#534600");
    expect(hcLight.get("--color-primary")).toBe("#000A99");
    expect(hcDark.get("--color-primary")).toBe("#F0EEFF");
    // dark shadows: the light values at half opacity (05-shape-elevation.md)
    expect(dark.get("--elevation-shadow-level1")).toBe(
      "0 1px 2px rgb(0 0 0 / 0.03), 0 1px 3px 1px rgb(0 0 0 / 0.02)",
    );
  });

  it("has no var() inside token values", () => {
    // @utility blocks read the tokens through var(); token values never do
    const tokens = css.replace(/@utility [\w-]+ \{[^}]*\}/g, "");
    expect(tokens).not.toContain("@utility");
    for (const m of tokens.matchAll(/--[\w-]+\s*:\s*([^;]+);/g)) {
      expect(m[1]).not.toContain("var(");
    }
  });

  it("keeps shadows out of Tailwind's --shadow-* namespace", () => {
    // Tailwind would inline a --shadow-* value into its utility, so the dark
    // override would never reach it; only the reset lives in that namespace
    expect(block("@theme")).toContain("--shadow-*: initial;");
    expect([...theme.keys()].filter((n) => n.startsWith("--shadow-"))).toEqual(
      [],
    );
  });
});

describe("tokens added by the design-system repass", () => {
  const theme = () => declarations(block("@theme static"));
  const dark = () => declarations(block("@media (prefers-color-scheme: dark)"));

  it("has the window size classes in dp", () => {
    expect(breakpoint).toEqual({
      compact: 0,
      narrow: 300,
      slim: 350,
      compactSmall: 390,
      medium: 600,
      expanded: 840,
      large: 1200,
      extraLarge: 1600,
    });
    expect(block("@theme static")).toContain("--breakpoint-*: initial;");
    expect(theme().get("--breakpoint-medium")).toBe("37.5rem");
    expect(theme().get("--breakpoint-extra-large")).toBe("100rem");
  });

  it("has the kit's last sizes and the selection's opacity (MK-P10)", () => {
    expect(size).toMatchObject({
      checkbox: 18,
      radio: 20,
      radioDot: 10,
      selectionOutline: 2,
      hairline: 1,
      switchIcon: 16,
      switchThumbOff: 16,
      switchThumbOn: 24,
      switchThumbPressed: 28,
      emptyStateMaxWidth: 320,
      syncIcon: 14,
    });
    expect(opacity.textSelection).toBe(0.4);
  });

  it("has the switch track height and the sidebar Add button size", () => {
    expect(size.switchTrackHeight).toBe(32);
    expect(size.addButtonSidebar).toBe(48);
    expect(theme().get("--spacing-switch-track-height")).toBe("2rem");
    expect(theme().get("--spacing-add-button-sidebar")).toBe("3rem");
  });

  it("emits the icon settings, the grade per scheme", () => {
    expect(icon.grade).toEqual({ light: 0, dark: -25 });
    expect(theme().get("--icon-weight-default")).toBe("400");
    expect(theme().get("--icon-weight-navigation")).toBe("500");
    expect(theme().get("--icon-fill-default")).toBe("0");
    expect(theme().get("--icon-fill-selected")).toBe("1");
    expect(theme().get("--icon-grade")).toBe("0");
    expect(dark().get("--icon-grade")).toBe("-25");
  });

  it("emits each amount style's pencil weight and axes", () => {
    expect(theme().get("--pencil-amount-body-font-weight")).toBe("450");
    expect(theme().get("--pencil-amount-title-font-weight")).toBe("550");
    expect(theme().get("--pencil-amount-body-font-variation-settings")).toBe(
      '"ROND" 60, "slnt" -10',
    );
    expect(theme().get("--pencil-amount-hero-font-variation-settings")).toBe(
      '"wdth" 110, "ROND" 100, "opsz" 144, "slnt" -10',
    );
  });

  it("has a Pocket curve for the loader's turn", () => {
    expect(motion.loader.spin).toBe(1000);
  });
});

// Home redesign: 02-color § Object colors, 03-typography § Amount styles,
// 04-layout § Object sizes.
describe("Pocket objects", () => {
  const theme = () => declarations(block("@theme static"));

  it("has the object colors", () => {
    expect(pocket.light).toMatchObject({
      slip: "#FFFFFF",
      slipBehind: "#E7E5F8",
      slipFar: "#DCD9F2",
      past: "#2B2F57",
      onPast: "#FFFFFF",
      path: "#E0E0FF",
      pathLine: "#3A47E7",
    });
    expect(pocket.dark).toMatchObject({
      slip: "#252746",
      slipBehind: "#191C3A",
      slipFar: "#141733",
      past: "#1B1F45",
      onPast: "#FFFFFF",
      path: "#1B2052",
      pathLine: "#9AA2FF",
    });
    expect(opacity.pathTint).toBe(0.16);
    expect(theme().get("--color-slip-behind")).toBe("#E7E5F8");
  });

  it("falls back to roles in high contrast, where objects are outlined", () => {
    for (const [scheme, paper, past] of [
      ["highContrastLight", "surfaceContainerLowest", "inverseSurface"],
      ["highContrastDark", "surfaceContainerHigh", "surfaceContainerHigh"],
    ] as const) {
      const roles = colors[scheme];
      expect(pocket[scheme]).toMatchObject({
        slip: roles[paper],
        slipBehind: roles[paper],
        slipFar: roles[paper],
        past: roles[past],
        onPast: "#FFFFFF",
        path: roles.surface,
        pathLine: roles.primary,
      });
      expect(groups.menthe[scheme].track).toBe(roles.surface);
    }
  });

  it("has each group's track", () => {
    expect(groups.menthe.light.track).toBe("#DFE9EB");
    expect(groups.menthe.dark.track).toBe("#1B2439");
    expect(theme().get("--color-group-menthe-track")).toBe("#DFE9EB");
  });

  it("drops the raised month key: headers keep the page's colour (D47)", () => {
    expect(pocket.light).not.toHaveProperty("fieldRaised");
    expect(css).not.toContain("field-raised");
  });

  it("has the object sizes", () => {
    expect(corner).toMatchObject({ pocket: 18, slip: 14 });
    expect(size).toMatchObject({
      pocketArc: 42,
      pocketInset: 20,
      slip: 62,
      slipTip: 82,
      slipBehind: 30,
      pagerDot: 8,
      pagerDotCurrent: 20,
      pocketRow: 53,
      spendingBar: 46,
      spendingBarGap: 7,
      barSlant: 5,
      ticket: 134,
      ticketWrapped: 124,
      ticketStub: 56,
      ticketPerforation: 5,
      objectGap: 9,
      pathCard: 176,
      pathLine: 112,
      levelCard: 118,
      level: 12,
      potPocketWidth: 82,
      potPocketHeight: 64,
      secondAction: 52,
      sectionGap: 22,
    });
    expect(theme().get("--radius-pocket")).toBe("1.125rem");
    expect(theme().get("--spacing-spending-bar")).toBe("2.875rem");
  });

  it("has the quiet header's sizes and its compact name", () => {
    expect(size).toMatchObject({ monthHeaderCompact: 58, headerFade: 18 });
    expect(type.headlineSmallCompact).toEqual({
      ...type.headlineSmall,
      fontSize: 21,
      lineHeight: 26,
    });
    expect(theme().get("--spacing-month-header-compact")).toBe("3.625rem");
    expect(theme().get("--spacing-header-fade")).toBe("1.125rem");
  });

  it("has Home's figure: 80 over 58, 64 from 1 000 €, 70 on a narrow screen", () => {
    const { figure, figureLong, figureNarrow } = type.amount;
    expect([figure, figureLong, figureNarrow].map((s) => s.fontSize)).toEqual([
      80, 64, 70,
    ]);
    for (const s of [figure, figureLong, figureNarrow])
      expect(s).toMatchObject({
        lineHeight: 58,
        fontWeight: 600,
        fontVariationSettings: '"wdth" 110, "ROND" 100',
        fontFeatureSettings: '"pnum", "lnum"',
        minFontSize: 22,
      });
    const { figureCents, figureCentsLong, figureCentsNarrow } = type.amount;
    expect(
      [figureCents, figureCentsLong, figureCentsNarrow].map((s) => s.fontSize),
    ).toEqual([36, 30, 31]);
    for (const name of ["figure", "figure-long", "figure-narrow"])
      expect(theme().get(`--text-amount-${name}--letter-spacing`)).toBe("0");
    expect(theme().get("--text-amount-figure--min-font-size")).toBe("3.5rem");
    expect(theme().get("--text-amount-figure-cents--font-weight")).toBe("550");
    expect(theme().get("--text-amount-hero-cents--font-weight")).toBe("550");
  });

  it("has the objects' own amount sizes, weight 600", () => {
    const at = (name: keyof typeof type.amount) => {
      const s = type.amount[name] as {
        fontSize: number;
        lineHeight: number;
        fontWeight: number;
      };
      return [s.fontSize, s.lineHeight, s.fontWeight];
    };
    expect(at("path")).toEqual([30, 36, 600]);
    expect(at("opened")).toEqual([26, 30, 600]);
    expect(at("level")).toEqual([24, 30, 600]);
    expect(at("pace")).toEqual([23, 28, 600]);
    expect(at("account")).toEqual([18, 23, 600]);
    expect(at("ticket")).toEqual([18, 24, 600]);
    expect(at("pot")).toEqual([17, 23, 600]);
    expect(type.amount.pace.fontVariationSettings).toBe('"ROND" 60');
    expect(at("ticketDate")).toEqual([34, 40, 600]);
    expect(type.amount.ticketDate.fontVariationSettings).toBe(
      '"wdth" 108, "ROND" 100',
    );
    // In pencil too: the slant and the colour say it.
    expect(theme().get("--pencil-amount-path-font-weight")).toBe("600");
    expect(theme().get("--pencil-amount-figure-font-weight")).toBe("600");
  });
});

describe("google", () => {
  it("holds the four colours of Google's G, the same in every scheme", () => {
    expect(google).toEqual({
      red: "#EA4335",
      blue: "#4285F4",
      yellow: "#FBBC05",
      green: "#34A853",
    });
  });

  it("stays out of the web's CSS: only Android draws the G", () => {
    expect(css).not.toContain("--color-google");
  });
});

it("keeps the approved Comptes measures identical on the two platforms", () => {
  const theme = declarations(block("@theme static"));
  const sizes = {
    accountLine: 116,
    accountLineShort: 64,
    lineAxis: 26,
    lineDot: 14,
    potPage: 116,
    potLid: 7,
    datedRow: 42,
    datedRowSameDay: 34,
    dayColumn: 76,
    accountsList: 420,
  };
  expect(size).toMatchObject(sizes);
  for (const [key, n] of Object.entries(sizes)) {
    const name = key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    expect(theme.get(`--spacing-${name}`)).toBe(`${n / 16}rem`);
  }
  for (const [name, n, h] of [
    ["balance", 48, 54],
    ["balanceCents", 26, 54],
    ["balanceNarrow", 42, 54],
    ["balancePane", 36, 44],
    ["balancePaneCents", 22, 44],
  ] as const) {
    expect(type.amount[name]).toMatchObject({ fontSize: n, lineHeight: h });
  }
  expect(theme.get("--text-amount-balance--letter-spacing")).toBe("-0.02em");
  expect(motion.duration.potProjection).toBe(250);
  expect(theme.get("--duration-pot-projection")).toBe("250ms");
});

describe("polish round, Wave A (findings ledger RC4 to RC7)", () => {
  const theme = () => declarations(block("@theme static"));
  const dark = () => declarations(block("@media (prefers-color-scheme: dark)"));

  it("has the locks' object type scale (RC4)", () => {
    const at = (name: keyof typeof objectType) => {
      const s = objectType[name];
      return [s.fontSize, s.lineHeight, s.fontWeight];
    };
    expect(at("name")).toEqual([16, 22, 500]);
    expect(at("label")).toEqual([15, 20, 550]);
    expect(at("labelLoose")).toEqual([15, 22, 400]);
    expect(at("detail")).toEqual([14, 19, 400]);
    expect(at("caption")).toEqual([13, 16, 400]);
    expect(at("captionLoose")).toEqual([13, 17, 400]);
    expect(at("sectionTitle")).toEqual([18, 24, 600]);
    expect(at("paneSubhead")).toEqual([16, 22, 600]);
    expect(at("sheetHero")).toEqual([19, 25, 600]);
    for (const s of Object.values(objectType)) expect(s.letterSpacing).toBe(0);
    // text-object-label, text-object-caption… on the web.
    expect(theme().get("--text-object-label")).toBe("0.9375rem");
    expect(theme().get("--text-object-label--line-height")).toBe("1.25rem");
    expect(theme().get("--text-object-label--font-weight")).toBe("550");
    expect(theme().get("--text-object-section-title")).toBe("1.125rem");
    expect(theme().get("--text-object-caption-loose--line-height")).toBe(
      "1.0625rem",
    );
    // The roles stay out of `type`, which holds Material's roles.
    expect("object" in type).toBe(false);
  });

  it("has the sheet's amount and the pocket figure (RC4)", () => {
    expect(type.amount.entrySheet).toMatchObject({
      fontSize: 54,
      lineHeight: 64,
      fontWeight: 600,
      fontVariationSettings: '"wdth" 110, "ROND" 100',
    });
    // plan.css .mar: 52/58 600, −0.02em, proportional figures.
    expect(type.amount.pocketFigure).toMatchObject({
      fontSize: 52,
      lineHeight: 58,
      fontWeight: 600,
      pencilFontWeight: 600,
      letterSpacing: -1.04,
      fontFeatureSettings: '"pnum", "lnum"',
    });
    expect(type.amount.pocketFigureCents).toMatchObject({
      fontSize: 28,
      lineHeight: 58,
      fontWeight: 550,
    });
    expect(theme().get("--text-amount-entry-sheet")).toBe("3.375rem");
    expect(theme().get("--text-amount-pocket-figure--letter-spacing")).toBe(
      "-0.02em",
    );
  });

  it("names the narrow and small-phone widths, for media and container queries (RC5)", () => {
    expect(theme().get("--breakpoint-narrow")).toBe("18.75rem");
    expect(theme().get("--breakpoint-compact-small")).toBe("24.375rem");
    expect(theme().get("--container-narrow")).toBe("18.75rem");
    expect(theme().get("--container-compact-small")).toBe("24.375rem");
  });

  it("gives the locks' outside colours a role in every scheme (RC6)", () => {
    const names = [
      "planSegmentBill",
      "planSegmentSpending",
      "planSegmentSavings",
      "planSegmentBillFuture",
      "planSegmentSpendingFuture",
      "planSegmentSavingsFuture",
      "monthBar",
      "monthBarHover",
      "monthLevel",
      "monthLevelTrack",
      "rule",
    ] as const;
    for (const scheme of SCHEMES)
      for (const n of names)
        expect(pocket[scheme][n]).toMatch(/^#[0-9A-F]{6}$/);
    // The lock's values (plan.css, avenir.css, cpt.css).
    expect(pocket.light.rule).toBe("#E1DFF1");
    expect(pocket.dark.rule).toBe("#262A4D");
    expect(pocket.light.monthBar).toBe("#C3C7FB");
    expect(pocket.dark.monthBar).toBe("#3A4190");
    expect(pocket.light.monthBarHover).toBe("#A5ABF6");
    expect(pocket.dark.monthBarHover).toBe("#4D55B0");
    expect(pocket.light.planSegmentBillFuture).toBe("#8D8FB5");
    expect(pocket.dark.planSegmentSavingsFuture).toBe("#454A80");
    // White at 88 %, 58 % and 32 % over the brand surface, made opaque.
    expect(pocket.light.planSegmentBill).toBe("#E7E9FC");
    expect(pocket.light.planSegmentSpending).toBe("#ACB2F5");
    expect(pocket.light.planSegmentSavings).toBe("#7982EF");
    // Mois après mois' level is the month bar's colour, on the objects' track.
    for (const scheme of SCHEMES)
      expect(pocket[scheme].monthLevel).toBe(pocket[scheme].monthBar);
    expect(pocket.light.monthLevelTrack).toBe("#E5E4F7");
    expect(theme().get("--color-rule")).toBe("#E1DFF1");
    expect(dark().get("--color-month-bar")).toBe("#3A4190");
  });

  it("has the tray's shadow and the object sheets' scrim (RC6)", () => {
    expect(shadow.tray).toEqual({
      light: "0 -8px 24px -12px #1A27D04D",
      dark: "0 -8px 24px -12px #000000BB",
    });
    expect(theme().get("--elevation-shadow-tray")).toBe(shadow.tray.light);
    expect(dark().get("--elevation-shadow-tray")).toBe(shadow.tray.dark);
    expect(elevation.scrimOpacityObject).toBe(0.47);
    expect(theme().get("--scrim-opacity-object")).toBe("0.47");
  });

  it("names the hatches and the object stroke (RC7, 08-data-viz)", () => {
    expect(hatch.over).toEqual({
      angle: 135,
      line: 2,
      period: 5,
      color: "over",
      opacity: 1,
    });
    expect(hatch.pencil).toMatchObject({ angle: 135, line: 1, period: 5 });
    expect(hatch.object).toEqual({
      angle: -52,
      line: 1.5,
      period: 8,
      color: "ink",
      opacity: 0.18,
    });
    expect(hatch.objectOnBrand).toMatchObject({
      angle: -52,
      period: 9,
      color: "onBrand",
      opacity: 0.19,
    });
    expect(hatch.objectPencil).toMatchObject({
      angle: -52,
      period: 7,
      color: "pencilLine",
      opacity: 1,
    });
    expect(size.strokeObject).toBe(1.5);
    // EmptyState's lock variant, the locks' .nil (RC13).
    expect(size.emptyStateLockGap).toBe(14);
    expect(size.emptyStateLockPaddingBlock).toBe(56);
    expect(theme().get("--spacing-stroke-object")).toBe("0.0938rem");
    expect(theme().get("--hatch-object-angle")).toBe("-52deg");
    expect(theme().get("--hatch-object-line")).toBe("1.5px");
    expect(theme().get("--hatch-object-period")).toBe("8px");
  });
});
