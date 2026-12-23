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
  // Added 23 December 2026, each in a gap of the wheel or of the chroma.
  corail: { name: "Corail", hue: 26, chroma: 48 },
  sable: { name: "Sable", hue: 80, chroma: 14 },
  pistache: { name: "Pistache", hue: 140, chroma: 48 },
  ciel: { name: "Ciel", hue: 232, chroma: 30 },
  orchidee: { name: "Orchidée", hue: 330, chroma: 56 },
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

/**
 * Colours the locked prototypes use outside the palette (findings ledger RC6;
 * 02-color § Plan and À venir colours), as Pocket roles in four schemes.
 * Light and dark are the locks' own values; the split's segments are the
 * lock's white at 88 %, 58 % and 32 % over the brand surface, made opaque.
 * High contrast steps away from the lock so every one holds 3:1 where it is
 * drawn: the segments in `onBrand` over the brand (100 %, 75 %, 50 %), the
 * page's marks in `outline` over the page.
 */
export const LOCK_ROLES = {
  segments: { bill: 0xe0 / 255, spending: 0x94 / 255, savings: 0x52 / 255 },
  segmentsHighContrast: { bill: 1, spending: 0.75, savings: 0.5 },
  future: {
    bill: { light: "#8D8FB5", dark: "#8F93C9" },
    spending: { light: "#B1B2D2", dark: "#656AA5" },
    savings: { light: "#D0D0E8", dark: "#454A80" },
  },
  futureHighContrast: { bill: 1, spending: 0.75, savings: 0.6 },
  monthBar: { light: "#C3C7FB", dark: "#3A4190" },
  monthBarHover: { light: "#A5ABF6", dark: "#4D55B0" },
  /** `outline` over the page: the bar keeps ink above 4.5:1 on it. */
  monthBarHighContrast: { light: 0.6, dark: 0.45 },
  monthBarHoverHighContrast: { light: 0.75, dark: 0.6 },
  rule: { light: "#E1DFF1", dark: "#262A4D" },
} as const;

const SEGMENT_NAMES = {
  bill: "planSegmentBill",
  spending: "planSegmentSpending",
  savings: "planSegmentSavings",
} as const;

/** The pocket tokens for LOCK_ROLES, from the generated roles. */
export function lockRoles(
  role: (name: string, mode: string) => string,
): Record<string, Record<string, unknown>> {
  const out: Record<string, Record<string, unknown>> = {};
  const brand = (mode: string) =>
    role(mode === "dark" ? "primaryContainer" : "primary", mode);
  // pocket.brand / pocket.onBrand's own mapping (02-color § The Pocket layer).
  const onBrand = (mode: string) =>
    role(mode === "dark" ? "onPrimaryContainer" : "onPrimary", mode);
  const over = (top: string, base: string, share: number) =>
    mix(top, { base, share });
  const hc = ["lightHighContrast", "darkHighContrast"] as const;
  for (const kind of ["bill", "spending", "savings"] as const) {
    const node: Record<string, unknown> = {
      $description: `Plan's split, ${kind}: white at ${Math.round(LOCK_ROLES.segments[kind] * 100)} % on the brand pocket (plan.css .sg)`,
    };
    for (const mode of ["light", "dark"])
      node[mode] = color(
        over("#FFFFFF", brand(mode), LOCK_ROLES.segments[kind]),
      );
    for (const mode of hc)
      node[mode] = color(
        over(onBrand(mode), brand(mode), LOCK_ROLES.segmentsHighContrast[kind]),
      );
    out[SEGMENT_NAMES[kind]] = node;
    const future: Record<string, unknown> = {
      $description: `Plan's split, ${kind}, in a future month's dashed pocket (plan.css .next .sg)`,
    };
    future.light = color(LOCK_ROLES.future[kind].light);
    future.dark = color(LOCK_ROLES.future[kind].dark);
    for (const mode of hc)
      future[mode] = color(
        over(
          role("outline", mode),
          role("surface", mode),
          LOCK_ROLES.futureHighContrast[kind],
        ),
      );
    out[`${SEGMENT_NAMES[kind]}Future`] = future;
  }
  const pageMark = (
    name: string,
    values: { light: string; dark: string },
    shares: { light: number; dark: number },
    description: string,
  ) => {
    out[name] = {
      $description: description,
      light: color(values.light),
      dark: color(values.dark),
      lightHighContrast: color(
        over(
          role("outline", "lightHighContrast"),
          role("surface", "lightHighContrast"),
          shares.light,
        ),
      ),
      darkHighContrast: color(
        over(
          role("outline", "darkHighContrast"),
          role("surface", "darkHighContrast"),
          shares.dark,
        ),
      ),
    };
  };
  pageMark(
    "monthBar",
    LOCK_ROLES.monthBar,
    LOCK_ROLES.monthBarHighContrast,
    "Plan's month list: a month's bar (plan.css .months i); the current month's is primary",
  );
  pageMark(
    "monthBarHover",
    LOCK_ROLES.monthBarHover,
    LOCK_ROLES.monthBarHoverHighContrast,
    "A month's bar under the pointer",
  );
  out.monthLevel = {
    $description:
      "Mois après mois: a month's level (avenir.css .mth .bar), the month bar's colour",
    light: color("{color.pocket.monthBar}"),
    dark: color("{color.pocket.monthBar}"),
    lightHighContrast: color("{color.pocket.monthBar}"),
    darkHighContrast: color("{color.pocket.monthBar}"),
  };
  out.monthLevelTrack = {
    $description:
      "What's under a month's level: the objects' track (17 % / 14 % of the level); the page in high contrast",
    light: color(mix(LOCK_ROLES.monthBar.light, TRACKS.light)),
    dark: color(mix(LOCK_ROLES.monthBar.dark, TRACKS.dark)),
    lightHighContrast: color("{color.role.surface}"),
    darkHighContrast: color("{color.role.surface}"),
  };
  out.rule = {
    $description:
      "A row's top rule in the locks' lists and pick rows (--rule); outlineVariant in high contrast, like pocket.divider",
    light: color(LOCK_ROLES.rule.light),
    dark: color(LOCK_ROLES.rule.dark),
    lightHighContrast: color("{color.role.outlineVariant}"),
    darkHighContrast: color("{color.role.outlineVariant}"),
  };
  return out;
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

  const roleOf = (name: string, mode: string) =>
    c.role[name][mode].$value as string;
  Object.assign(c.pocket, lockRoles(roleOf));

  writeFileSync(SOURCE, `${JSON.stringify(tokens, null, 2)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main();
