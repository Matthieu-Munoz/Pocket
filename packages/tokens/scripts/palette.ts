/**
 * Writes the color palettes, the Material 3 roles (four schemes) and the group
 * colors of docs/design/tokens.json from Pocket's palette inputs, with the
 * official Material Color Utilities. Everything else in tokens.json is left
 * as it is. `pnpm tokens` runs this, then build.ts.
 *
 * Inputs and overrides: docs/design/02-color.md#regenerating and the rebrand
 * plan (docs/superpowers/plans/2026-12-08-rebrand.md, Decisions).
 *
 * Pinned to @material/material-color-utilities 0.3.0: 0.4.0's ESM build has
 * extensionless imports that plain Node can't load. 0.3.0 reproduces the
 * pre-rebrand roles exactly (196 of 196 values).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import {
  DynamicScheme,
  hexFromArgb,
  MaterialDynamicColors,
  TonalPalette,
} from "@material/material-color-utilities";

const SOURCE = new URL("../../../docs/design/tokens.json", import.meta.url);

/** `Variant.TONAL_SPOT`; 0.3.0 doesn't export the enum. */
const TONAL_SPOT = 2;

type Input = { name: string; hue: number; chroma: number };

/** tokens.json palette key → input. */
export const PALETTES = {
  primary: { name: "encre", hue: 282, chroma: 74 },
  secondary: { name: "graphite", hue: 282, chroma: 8 },
  tertiary: { name: "surligneur", hue: 99, chroma: 55 },
  neutral: { name: "papier", hue: 278, chroma: 9 },
  neutralVariant: { name: "papier variante", hue: 278, chroma: 12 },
  night: { name: "nuit", hue: 282, chroma: 24 },
  error: { name: "groseille", hue: 12, chroma: 68 },
} satisfies Record<string, Input>;

export const GROUPS = {
  ardoise: { name: "Ardoise", hue: 250, chroma: 10 },
  bleuet: { name: "Bleuet", hue: 258, chroma: 42 },
  lagon: { name: "Lagon", hue: 205, chroma: 34 },
  menthe: { name: "Menthe", hue: 160, chroma: 34 },
  olive: { name: "Olive", hue: 118, chroma: 36 },
  mimosa: { name: "Mimosa", hue: 92, chroma: 52 },
  abricot: { name: "Abricot", hue: 62, chroma: 46 },
  cacao: { name: "Cacao", hue: 48, chroma: 20 },
  pivoine: { name: "Pivoine", hue: 350, chroma: 42 },
  lilas: { name: "Lilas", hue: 305, chroma: 36 },
} satisfies Record<string, Input>;

const TONES = [
  0, 4, 6, 10, 12, 17, 20, 22, 24, 25, 30, 35, 40, 50, 55, 60, 70, 75, 80, 87,
  90, 92, 94, 95, 96, 98, 99, 100,
];

/** Light page tones (Papier), rebrand plan § Decisions. */
const LIGHT_SURFACES: Record<string, number> = {
  surface: 96,
  background: 96,
  surfaceBright: 98,
  surfaceDim: 86,
  surfaceContainerLowest: 100,
  surfaceContainerLow: 94,
  surfaceContainer: 92,
  surfaceContainerHigh: 90,
  surfaceContainerHighest: 88,
};
/** High contrast keeps MCU's containers; only the page itself is tinted. */
const LIGHT_HC_SURFACES: Record<string, number> = {
  surface: 96,
  background: 96,
};
/** Dark roles read from Nuit instead of Papier. */
const NIGHT_ROLES = [
  "background",
  "surface",
  "surfaceDim",
  "surfaceBright",
  "surfaceContainerLowest",
  "surfaceContainerLow",
  "surfaceContainer",
  "surfaceContainerHigh",
  "surfaceContainerHighest",
  "inverseOnSurface",
];

const MODES = [
  ["light", false, 0],
  ["dark", true, 0],
  ["lightHighContrast", false, 1],
  ["darkHighContrast", true, 1],
] as const;

const hex = (argb: number) => hexFromArgb(argb).toUpperCase();
const palette = (i: Input) => TonalPalette.fromHueAndChroma(i.hue, i.chroma);
const color = (value: string) => ({ $type: "color", $value: value });

function scheme(isDark: boolean, contrast: number, neutral: Input) {
  const s = new DynamicScheme({
    sourceColorArgb: 0xff3a47e7,
    variant: TONAL_SPOT,
    contrastLevel: contrast,
    isDark,
    primaryPalette: palette(PALETTES.primary),
    secondaryPalette: palette(PALETTES.secondary),
    tertiaryPalette: palette(PALETTES.tertiary),
    neutralPalette: palette(neutral),
    neutralVariantPalette: palette(PALETTES.neutralVariant),
  });
  // 0.3.0 fixes the error palette at (25, 84); Pocket's is Groseille.
  (s as { errorPalette: TonalPalette }).errorPalette = palette(PALETTES.error);
  return s;
}

type DynamicColorLike = { getArgb(s: DynamicScheme): number };
const DYNAMIC = MaterialDynamicColors as unknown as Record<
  string,
  DynamicColorLike | undefined
>;

/** Every role in tokens.json, per mode. */
export function roles(names: string[]): Record<string, Record<string, string>> {
  const papier = palette(PALETTES.neutral);
  const out: Record<string, Record<string, string>> = {};
  for (const [mode, isDark, contrast] of MODES) {
    const base = scheme(isDark, contrast, PALETTES.neutral);
    const night = scheme(isDark, contrast, PALETTES.night);
    const surfaces = !isDark
      ? contrast === 0
        ? LIGHT_SURFACES
        : LIGHT_HC_SURFACES
      : {};
    for (const name of names) {
      const dc = DYNAMIC[name];
      if (!dc) throw new Error(`palette.ts: no Material role ${name}`);
      let value = hex(dc.getArgb(base));
      if (isDark && NIGHT_ROLES.includes(name)) value = hex(dc.getArgb(night));
      if (name in surfaces) value = hex(papier.tone(surfaces[name] as number));
      out[name] ??= {};
      (out[name] as Record<string, string>)[mode] = value;
    }
  }
  return out;
}

/**
 * What is gone from a bar or a level: the fill nearly washed out
 * (docs/design/02-color.md § Object colors). `share` of the fill in `base`.
 */
const TRACKS = {
  light: { base: "#ECEAF6", share: 0.17 },
  dark: { base: "#181B38", share: 0.14 },
};

/** `share` of `top` over `base`, channel by channel in sRGB. */
function mix(top: string, { base, share }: { base: string; share: number }) {
  const channels = [1, 3, 5].map((i) => {
    const at = (value: string) => Number.parseInt(value.slice(i, i + 2), 16);
    return Math.round(at(top) * share + at(base) * (1 - share));
  });
  return `#${channels.map((c) => c.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

/** A group color's tokens in light and dark; high contrast refers to them. */
export function group(i: Input) {
  const at = (tone: number, maxChroma = i.chroma) =>
    hex(
      TonalPalette.fromHueAndChroma(i.hue, Math.min(i.chroma, maxChroma)).tone(
        tone,
      ),
    );
  // Fills: the stronger tone for large areas, chroma raised (capped).
  const fill = (tone: number, cap: number) =>
    hex(
      TonalPalette.fromHueAndChroma(i.hue, Math.min(cap, i.chroma * 1.4)).tone(
        tone,
      ),
    );
  const lightFill = fill(85, 36);
  const darkFill = fill(35, 28);
  return {
    light: {
      container: at(94, 16),
      onContainer: at(30),
      accent: at(50),
      // A filled pocket's surface line: the accent, as light as dark's.
      edge: at(66),
      fill: lightFill,
      onFill: at(25),
      track: mix(lightFill, TRACKS.light),
    },
    dark: {
      container: at(22, 22),
      onContainer: at(88),
      accent: at(72),
      edge: at(72),
      fill: darkFill,
      onFill: at(92),
      track: mix(darkFill, TRACKS.dark),
    },
  };
}

function main() {
  const tokens = JSON.parse(readFileSync(SOURCE, "utf8"));
  const c = tokens.color;

  for (const [key, input] of Object.entries(PALETTES)) {
    const p = palette(input);
    const node: Record<string, unknown> = {
      $description: `${input.name}: HCT hue ${input.hue}, chroma ${input.chroma}`,
    };
    for (const t of TONES) node[`T${t}`] = color(hex(p.tone(t)));
    c.palette[key] = node;
  }

  const roleNames = Object.keys(c.role).filter((k) => !k.startsWith("$"));
  const generated = roles(roleNames);
  for (const name of roleNames) {
    for (const [mode] of MODES) {
      c.role[name][mode] = color(generated[name]?.[mode] as string);
    }
  }

  for (const [key, input] of Object.entries(GROUPS)) {
    const g = group(input);
    const ref = (mode: string, r: string) =>
      color(`{color.group.${key}.${mode}.${r}}`);
    // High contrast: no wash, the page under an outline.
    const page = color("{color.role.surface}");
    const tokensOf = (m: Record<string, string>) =>
      Object.fromEntries(Object.entries(m).map(([r, v]) => [r, color(v)]));
    c.group[key] = {
      $description: input.name,
      light: tokensOf(g.light),
      dark: tokensOf(g.dark),
      // docs/design/02-color.md § Group colors: in light high contrast the
      // accent takes the on-container value; everything else keeps its
      // standard value.
      lightHighContrast: {
        container: ref("light", "container"),
        onContainer: ref("light", "onContainer"),
        accent: ref("light", "onContainer"),
        edge: ref("light", "onContainer"),
        fill: ref("light", "fill"),
        onFill: ref("light", "onFill"),
        track: page,
      },
      darkHighContrast: {
        container: ref("dark", "container"),
        onContainer: ref("dark", "onContainer"),
        accent: ref("dark", "accent"),
        edge: ref("dark", "accent"),
        fill: ref("dark", "fill"),
        onFill: ref("dark", "onFill"),
        track: page,
      },
    };
  }

  writeFileSync(SOURCE, `${JSON.stringify(tokens, null, 2)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main();
