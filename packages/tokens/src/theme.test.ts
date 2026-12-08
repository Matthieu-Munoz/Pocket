import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  colors,
  corner,
  groups,
  motion,
  pocket,
  SCHEMES,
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
    expect(groups.menthe.light.accent).toBe("#55906C");
    expect(groups.menthe.highContrastLight.accent).toBe("#125133");
    expect(groups.menthe.highContrastDark.container).toBe(
      groups.menthe.dark.container,
    );
    expect(Object.keys(groups)).toHaveLength(10);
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
    expect(theme.get("--color-group-menthe-accent")).toBe("#55906C");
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
    expect(colorNames.length).toBe(49 + 26 + 10 * 5);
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
