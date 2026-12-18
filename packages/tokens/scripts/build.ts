/**
 * Generates the mobile theme (src/theme.ts) and the web CSS (css/tokens.css)
 * from docs/design/tokens.json. Plain Node with type stripping, no
 * dependencies: `pnpm tokens` runs it, then formats theme.ts with Biome.
 *
 * Names follow docs/design/11-platforms.md#naming-across-platforms. Units:
 * dp and sp become plain numbers in the theme (React Native) and rem in CSS
 * (1rem = 16px, docs/design/04-layout.md); letter spacing becomes em on web
 * (docs/design/03-typography.md).
 */
import { readFileSync, writeFileSync } from "node:fs";

const SOURCE = new URL("../../../docs/design/tokens.json", import.meta.url);
const THEME_OUT = new URL("../src/theme.ts", import.meta.url);
const CSS_OUT = new URL("../css/tokens.css", import.meta.url);

/** tokens.json mode key → theme scheme key. */
const SCHEMES = {
  light: "light",
  dark: "dark",
  highContrastLight: "lightHighContrast",
  highContrastDark: "darkHighContrast",
} as const;
type Scheme = keyof typeof SCHEMES;
type Mode = (typeof SCHEMES)[Scheme];
const SCHEME_KEYS = Object.keys(SCHEMES) as Scheme[];

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };
type Node = { [k: string]: Json };

// ---------------------------------------------------------------- reading

function isNode(v: Json | undefined): v is Node {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Child keys of a group, without `$type`, `$description`… */
function keysOf(node: Node): string[] {
  return Object.keys(node).filter((k) => !k.startsWith("$"));
}

function child(node: Json | undefined, key: string, path: string): Node {
  if (!isNode(node) || !isNode(node[key])) {
    throw new Error(`tokens.json: ${path}.${key} is missing`);
  }
  return node[key];
}

function tokenValue(node: Node, path: string): Json {
  if (!("$value" in node))
    throw new Error(`tokens.json: ${path} has no $value`);
  return node.$value as Json;
}

/**
 * Resolves `{a.b.c}` references. A reference to a token with modes
 * (`{color.role.onSurface}`) takes the value for `mode`.
 */
function resolve(
  root: Node,
  value: Json,
  mode: Mode | null,
  seen: string[] = [],
): Json {
  if (typeof value !== "string") return value;
  const m = /^\{([\w.]+)\}$/.exec(value);
  if (!m) return value;
  const path = m[1] as string;
  if (seen.includes(path))
    throw new Error(
      `tokens.json: reference cycle ${[...seen, path].join(" → ")}`,
    );
  let node: Json = root;
  for (const key of path.split(".")) node = child(node, key, path);
  if (!isNode(node)) throw new Error(`tokens.json: {${path}} is not a token`);
  if (!("$value" in node)) {
    if (mode === null || !isNode(node[mode])) {
      throw new Error(`tokens.json: {${path}} needs a mode`);
    }
    node = node[mode];
  }
  return resolve(root, tokenValue(node as Node, path), mode, [...seen, path]);
}

function hex(root: Node, value: Json, mode: Mode, path: string): string {
  const v = resolve(root, value, mode);
  if (typeof v !== "string" || !/^#[0-9A-Fa-f]{6}$/.test(v)) {
    throw new Error(
      `tokens.json: ${path} (${mode}) is not a #RRGGBB color: ${JSON.stringify(v)}`,
    );
  }
  return v.toUpperCase();
}

/** "16dp", "14sp", "-0.5sp", "20ms" → number. */
function num(value: Json, unit: string, path: string): number {
  if (typeof value === "number") return value;
  const m = new RegExp(`^(-?\\d+(?:\\.\\d+)?)${unit}$`).exec(String(value));
  if (!m)
    throw new Error(
      `tokens.json: ${path} is not a ${unit} value: ${JSON.stringify(value)}`,
    );
  return Number(m[1]);
}

// ---------------------------------------------------------------- model

type ColorMap = Record<string, string>;
type TypeStyle = {
  fontSize?: number;
  lineHeight?: number;
  fontWeight?: number;
  /** In pencil, where the modifier's delta doesn't apply. */
  pencilFontWeight?: number;
  letterSpacing?: number;
  fontVariationSettings?: string;
  fontFeatureSettings?: string;
  minFontSize?: number;
  fontWeightDelta?: number;
  color?: string;
};
/** Web sizes in px; letter spacing already in em (relative to the sp size it was set for). */
type WebTypeStyle = Omit<TypeStyle, "letterSpacing"> & {
  letterSpacingEm?: number;
};

function readModel(root: Node) {
  const color = child(root, "color", "");
  const role = child(color, "role", "color");
  const pocketNode = child(color, "pocket", "color");
  const groupNode = child(color, "group", "color");
  const googleNode = child(color, "google", "color");

  const perScheme = (node: Node, base: string): Record<Scheme, ColorMap> => {
    const out = {} as Record<Scheme, ColorMap>;
    for (const scheme of SCHEME_KEYS) {
      const mode = SCHEMES[scheme];
      out[scheme] = {};
      for (const name of keysOf(node)) {
        const token = child(node, name, base);
        out[scheme][name] = hex(
          root,
          tokenValue(
            child(token, mode, `${base}.${name}`),
            `${base}.${name}.${mode}`,
          ),
          mode,
          `${base}.${name}`,
        );
      }
    }
    return out;
  };

  const colors = perScheme(role, "color.role");
  const pocket = perScheme(pocketNode, "color.pocket");

  const groups: Record<string, Record<Scheme, ColorMap>> = {};
  for (const name of keysOf(groupNode)) {
    const g = child(groupNode, name, "color.group");
    groups[name] = {} as Record<Scheme, ColorMap>;
    for (const scheme of SCHEME_KEYS) {
      const mode = SCHEMES[scheme];
      const node = child(g, mode, `color.group.${name}`);
      const map: ColorMap = {};
      for (const r of keysOf(node)) {
        const path = `color.group.${name}.${mode}.${r}`;
        map[r] = hex(root, tokenValue(child(node, r, path), path), mode, path);
      }
      (groups[name] as Record<Scheme, ColorMap>)[scheme] = map;
    }
  }

  // Google's G: one value for every scheme (Android's Google button).
  const google: ColorMap = {};
  for (const name of keysOf(googleNode)) {
    const path = `color.google.${name}`;
    google[name] = hex(
      root,
      tokenValue(child(googleNode, name, "color.google"), path),
      "light",
      path,
    );
  }

  // Typography
  const typography = child(root, "typography", "");
  const family = resolve(
    root,
    tokenValue(
      child(
        child(typography, "family", "typography"),
        "base",
        "typography.family",
      ),
      "typography.family.base",
    ),
    null,
  );
  if (!Array.isArray(family) || !family.every((f) => typeof f === "string")) {
    throw new Error(
      "tokens.json: typography.family.base is not a list of names",
    );
  }

  const readStyle = (
    v: Node,
    path: string,
  ): { native: TypeStyle; web: WebTypeStyle } => {
    const native: TypeStyle = {};
    if ("fontSize" in v)
      native.fontSize = num(v.fontSize as Json, "sp", `${path}.fontSize`);
    if ("lineHeight" in v)
      native.lineHeight = num(v.lineHeight as Json, "sp", `${path}.lineHeight`);
    if ("fontWeight" in v)
      native.fontWeight = num(v.fontWeight as Json, "", `${path}.fontWeight`);
    if ("pencilFontWeight" in v)
      native.pencilFontWeight = num(
        v.pencilFontWeight as Json,
        "",
        `${path}.pencilFontWeight`,
      );
    if ("letterSpacing" in v)
      native.letterSpacing = num(
        v.letterSpacing as Json,
        "sp",
        `${path}.letterSpacing`,
      );
    if ("fontVariationSettings" in v)
      native.fontVariationSettings = String(v.fontVariationSettings);
    if ("fontFeatureSettings" in v)
      native.fontFeatureSettings = String(v.fontFeatureSettings);
    if ("fontWeightDelta" in v)
      native.fontWeightDelta = num(
        v.fontWeightDelta as Json,
        "",
        `${path}.fontWeightDelta`,
      );
    if ("color" in v) {
      const m = /^\{color\.pocket\.(\w+)\}$/.exec(String(v.color));
      if (!m)
        throw new Error(
          `tokens.json: ${path}.color must reference a Pocket token`,
        );
      native.color = m[1] as string;
    }
    const { letterSpacing, ...rest } = native;
    const web: WebTypeStyle = { ...rest };
    if (letterSpacing !== undefined && native.fontSize !== undefined) {
      web.letterSpacingEm = letterSpacing / native.fontSize;
    }
    const min = v.minFontSize;
    if (isNode(min)) {
      native.minFontSize = num(
        min.android as Json,
        "sp",
        `${path}.minFontSize.android`,
      );
      web.minFontSize = num(min.web as Json, "px", `${path}.minFontSize.web`);
    }
    if (isNode(v.web)) {
      if ("fontSize" in v.web)
        web.fontSize = num(
          v.web.fontSize as Json,
          "px",
          `${path}.web.fontSize`,
        );
      if ("lineHeight" in v.web)
        web.lineHeight = num(
          v.web.lineHeight as Json,
          "px",
          `${path}.web.lineHeight`,
        );
    }
    return { native, web };
  };

  const type: Record<string, { native: TypeStyle; web: WebTypeStyle }> = {};
  for (const name of keysOf(typography)) {
    if (name === "family" || name === "amount" || name === "object") continue;
    const v = tokenValue(
      child(typography, name, "typography"),
      `typography.${name}`,
    );
    if (!isNode(v))
      throw new Error(`tokens.json: typography.${name} is not a style`);
    type[name] = readStyle(v, `typography.${name}`);
  }
  // The Pocket objects' type scale (03-typography § Object type scale).
  const objectNode = child(typography, "object", "typography");
  const objectType: Record<string, { native: TypeStyle; web: WebTypeStyle }> =
    {};
  for (const name of keysOf(objectNode)) {
    const v = tokenValue(
      child(objectNode, name, "typography.object"),
      `typography.object.${name}`,
    );
    if (!isNode(v))
      throw new Error(`tokens.json: typography.object.${name} is not a style`);
    objectType[name] = readStyle(v, `typography.object.${name}`);
  }
  const amountNode = child(typography, "amount", "typography");
  const amount: Record<string, { native: TypeStyle; web: WebTypeStyle }> = {};
  for (const name of keysOf(amountNode)) {
    const v = tokenValue(
      child(amountNode, name, "typography.amount"),
      `typography.amount.${name}`,
    );
    if (!isNode(v))
      throw new Error(`tokens.json: typography.amount.${name} is not a style`);
    amount[name] = readStyle(v, `typography.amount.${name}`);
  }
  // heroCents: "50% of hero size, baseline aligned" on the hero's line
  // (03-typography.md: Android 32 / 68, web 44 / 92).
  const hero = amount.hero;
  const cents = amount.heroCents;
  if (hero && cents && cents.native.fontSize === undefined) {
    for (const side of ["native", "web"] as const) {
      const h = hero[side];
      if (h.fontSize === undefined || h.lineHeight === undefined)
        throw new Error("tokens.json: hero needs a size");
      cents[side] = {
        fontSize: h.fontSize / 2,
        lineHeight: h.lineHeight,
        ...cents[side],
      };
    }
  }

  // Space, corners, sizes
  const dims = (name: string): Record<string, number> => {
    const node = child(root, name, "");
    const out: Record<string, number> = {};
    for (const k of keysOf(node)) {
      const v = tokenValue(child(node, k, name), `${name}.${k}`);
      // corner.full is 50% (a pill). React Native clamps a large radius to
      // half the shorter side, CSS to the same: 9999 is the portable pill.
      out[k] = v === "50%" ? 9999 : num(v, "dp", `${name}.${k}`);
    }
    return out;
  };
  const space = dims("space");
  const corner = dims("corner");
  const size = dims("size");
  const breakpoint = dims("breakpoint");
  // Pocket's spacing scale is Tailwind's (4px steps): the web uses Tailwind's
  // own numbers, so check instead of emitting --spacing-N.
  for (const [k, v] of Object.entries(space)) {
    const step = k === "half" ? 0.5 : k === "1half" ? 1.5 : Number(k);
    if (v !== step * 4)
      throw new Error(
        `tokens.json: space.${k} = ${v} no longer matches Tailwind's 4px scale`,
      );
  }

  // Opacities with a name of their own (the rest are motion.stateLayer's).
  const opacityNode = child(root, "opacity", "");
  const opacity: Record<string, number> = {};
  for (const k of keysOf(opacityNode))
    opacity[k] = num(
      tokenValue(child(opacityNode, k, "opacity"), `opacity.${k}`),
      "",
      `opacity.${k}`,
    );

  // Android's lock values (04-layout § Lock values): each subgroup's numbers,
  // dimensions in dp or sp, the rest unitless.
  const lockNode = child(root, "lock", "");
  const lock: Record<string, Record<string, number>> = {};
  for (const group of keysOf(lockNode)) {
    const node = child(lockNode, group, "lock");
    const out: Record<string, number> = {};
    for (const k of keysOf(node)) {
      const path = `lock.${group}.${k}`;
      const v = tokenValue(child(node, k, `lock.${group}`), path);
      out[k] =
        typeof v === "number"
          ? v
          : num(v, String(v).endsWith("sp") ? "sp" : "dp", path);
    }
    lock[group] = out;
  }

  // Elevation
  const elevationNode = child(root, "elevation", "");
  const elevation: Record<string, number> = {};
  const webShadow: Record<string, string> = {};
  /** Shadows with a value per scheme (the tray's): light, dark. */
  const schemeShadow: Record<string, { light: string; dark: string }> = {};
  for (const k of keysOf(elevationNode)) {
    const n = child(elevationNode, k, "elevation");
    if (k === "webShadowLight") {
      for (const l of keysOf(n))
        webShadow[l] = String(
          tokenValue(
            child(n, l, "elevation.webShadowLight"),
            `elevation.webShadowLight.${l}`,
          ),
        );
    } else if (k.startsWith("scrimOpacity")) {
      elevation[k] = num(tokenValue(n, `elevation.${k}`), "", `elevation.${k}`);
    } else if (isNode(n.light) && isNode(n.dark)) {
      schemeShadow[k] = {
        light: String(tokenValue(n.light, `elevation.${k}.light`)),
        dark: String(tokenValue(n.dark, `elevation.${k}.dark`)),
      };
    } else {
      elevation[k] = num(
        tokenValue(n, `elevation.${k}`),
        "dp",
        `elevation.${k}`,
      );
    }
  }

  // Motion
  const motionNode = child(root, "motion", "");
  const springs = (group: string) => {
    const node = child(motionNode, group, "motion");
    const out: Record<string, { dampingRatio: number; stiffness: number }> = {};
    for (const k of keysOf(node)) {
      const v = tokenValue(
        child(node, k, `motion.${group}`),
        `motion.${group}.${k}`,
      );
      if (!isNode(v))
        throw new Error(`tokens.json: motion.${group}.${k} is not a spring`);
      out[k] = {
        dampingRatio: num(
          v.dampingRatio as Json,
          "",
          `motion.${group}.${k}.dampingRatio`,
        ),
        stiffness: num(
          v.stiffness as Json,
          "",
          `motion.${group}.${k}.stiffness`,
        ),
      };
    }
    return out;
  };
  const transitions = (group: string) => {
    const node = child(motionNode, group, "motion");
    const out: Record<
      string,
      { duration: number; easing: string; fallback?: string }
    > = {};
    for (const k of keysOf(node)) {
      const v = tokenValue(
        child(node, k, `motion.${group}`),
        `motion.${group}.${k}`,
      );
      if (!isNode(v))
        throw new Error(
          `tokens.json: motion.${group}.${k} is not a transition`,
        );
      out[k] = {
        duration: num(
          v.duration as Json,
          "ms",
          `motion.${group}.${k}.duration`,
        ),
        easing: String(v.timingFunction),
        ...(typeof v.fallback === "string" ? { fallback: v.fallback } : {}),
      };
    }
    return out;
  };
  const scalars = (group: string, unit: (type: string) => string) => {
    const node = child(motionNode, group, "motion");
    const out: Record<string, number> = {};
    for (const k of keysOf(node)) {
      const t = child(node, k, `motion.${group}`);
      out[k] = num(
        tokenValue(t, `motion.${group}.${k}`),
        unit(String(t.$type)),
        `motion.${group}.${k}`,
      );
    }
    return out;
  };
  const unitFor = (t: string) =>
    t === "duration" ? "ms" : t === "dimension" ? "dp" : "";
  const motion = {
    expressive: springs("expressive"),
    standard: springs("standard"),
    web: transitions("web"),
    webStandard: transitions("webStandard"),
    duration: scalars("duration", unitFor),
    budget: scalars("budget", unitFor),
    stagger: scalars("stagger", unitFor),
    offset: scalars("offset", unitFor),
    scale: scalars("scale", unitFor),
    stateLayer: scalars("stateLayer", unitFor),
    loader: scalars("loader", unitFor),
  };

  // Hatches (08-data-viz § Hatches): geometry in dp, a Pocket colour by name.
  const hatchNode = child(root, "hatch", "");
  const hatch: Record<
    string,
    {
      angle: number;
      line: number;
      period: number;
      color: string;
      opacity: number;
    }
  > = {};
  for (const k of keysOf(hatchNode)) {
    const path = `hatch.${k}`;
    const v = tokenValue(child(hatchNode, k, "hatch"), path);
    if (!isNode(v)) throw new Error(`tokens.json: ${path} is not a hatch`);
    const c = /^\{color\.pocket\.(\w+)\}$/.exec(String(v.color));
    if (!c)
      throw new Error(
        `tokens.json: ${path}.color must reference a Pocket token`,
      );
    hatch[k] = {
      angle: num(v.angle as Json, "", `${path}.angle`),
      line: num(v.line as Json, "dp", `${path}.line`),
      period: num(v.period as Json, "dp", `${path}.period`),
      color: c[1] as string,
      opacity: num(v.opacity as Json, "", `${path}.opacity`),
    };
  }

  // Icons
  const iconNode = child(root, "icon", "");
  const icon: Record<string, Record<string, number>> = {};
  for (const k of keysOf(iconNode)) {
    const n = child(iconNode, k, "icon");
    icon[k] = {};
    for (const s of keysOf(n))
      (icon[k] as Record<string, number>)[s] = num(
        n[s] as Json,
        "",
        `icon.${k}.${s}`,
      );
  }

  return {
    colors,
    pocket,
    groups,
    google,
    family: family as string[],
    type,
    objectType,
    amount,
    space,
    corner,
    size,
    breakpoint,
    opacity,
    lock,
    elevation,
    webShadow,
    schemeShadow,
    hatch,
    motion,
    icon,
  };
}

type Model = ReturnType<typeof readModel>;

// ---------------------------------------------------------------- theme.ts

const HEADER =
  "Generated by packages/tokens/scripts/build.ts from docs/design/tokens.json.\nDo not edit: change tokens.json and run `pnpm tokens`.";

const ident = (k: string) =>
  /^[A-Za-z_$][\w$]*$/.test(k) || /^\d+$/.test(k) ? k : JSON.stringify(k);

/** A literal, every object expanded one key per line (Biome keeps that). */
function literal(v: unknown, indent = ""): string {
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v))
    return `[${v.map((x) => literal(x, indent)).join(", ")}]`;
  if (typeof v === "object" && v !== null) {
    const inner = `${indent}  `;
    const entries = Object.entries(v).filter(([, x]) => x !== undefined);
    return `{\n${entries.map(([k, x]) => `${inner}${ident(k)}: ${literal(x, inner)},`).join("\n")}\n${indent}}`;
  }
  throw new Error(`cannot write ${String(v)}`);
}

const union = (names: string[]) =>
  names.map((n) => JSON.stringify(n)).join(" | ");

function themeTs(m: Model): string {
  const roles = Object.keys(m.colors.light);
  const pocketTokens = Object.keys(m.pocket.light);
  const groupNames = Object.keys(m.groups);
  const groupRoles = Object.keys(
    m.groups[groupNames[0] as string]?.light ?? {},
  );
  const nativeType = Object.fromEntries(
    Object.entries(m.type).map(([k, v]) => [k, v.native]),
  );
  const nativeAmount = Object.fromEntries(
    Object.entries(m.amount).map(([k, v]) => [k, v.native]),
  );
  const nativeObject = Object.fromEntries(
    Object.entries(m.objectType).map(([k, v]) => [k, v.native]),
  );

  return `// ${HEADER.replace("\n", "\n// ")}

/** Color schemes: the system theme, and high contrast when the system asks for it. */
export const SCHEMES = ${literal(SCHEME_KEYS)} as const;
export type Scheme = (typeof SCHEMES)[number];

/** Material 3 color roles. */
export type ColorRole = ${union(roles)};
export type ColorRoles = Record<ColorRole, string>;

/** Pocket's semantic colors, each mapped onto a role. */
export type PocketToken = ${union(pocketTokens)};
export type PocketColors = Record<PocketToken, string>;

export type GroupColor = ${union(groupNames)};
export type GroupRole = ${union(groupRoles)};
export type GroupColors = Record<GroupRole, string>;

/** The full role map per scheme: pass all of it to Expo UI's \`Host colorOverrides\`. */
export const colors: Record<Scheme, ColorRoles> = ${literal(m.colors)};

export const pocket: Record<Scheme, PocketColors> = ${literal(m.pocket)};

export const groups: Record<GroupColor, Record<Scheme, GroupColors>> = ${literal(m.groups)};

/**
 * Google's G (Sign in with Google branding): Google's mark, not Pocket's
 * palette, so one value in every scheme. Android's Google button only.
 */
export const google = ${literal(m.google)} as const;

/** Font stack (static instances are loaded with expo-font on Android). */
export const fontFamily = ${literal(m.family)} as const;

/**
 * Type roles and amount styles: sizes, line heights and letter spacing in sp.
 * \`amount.pencilModifier\` applies to any amount style for planned values;
 * its \`color\` names a Pocket token.
 */
export const type = ${literal({ ...nativeType, amount: nativeAmount })} as const;
export type TypeRole = Exclude<keyof typeof type, "amount">;
export type AmountStyle = keyof typeof type.amount;

/**
 * The Pocket objects' type scale (03-typography § Object type scale), in sp:
 * Material's roles (\`type\`) stay for everything else.
 */
export const objectType = ${literal(nativeObject)} as const;
export type ObjectTypeRole = keyof typeof objectType;

/** Spacing in dp: \`space[4]\` = 16. */
export const space = ${literal(m.space)} as const;

/** Corner radii in dp. \`full\` is a pill. */
export const corner = ${literal(m.corner)} as const;

/** Fixed component sizes in dp. */
export const size = ${literal(m.size)} as const;

/** Window size classes: the lower bound of each, in dp (04-layout). */
export const breakpoint = ${literal(m.breakpoint)} as const;

/** Opacities that aren't a state layer's (those are \`motion.stateLayer\`). */
export const opacity = ${literal(m.opacity)} as const;

/**
 * Android's lock values (AS-10b, 04-layout § Lock values): the locked
 * prototypes' exact numbers off the 4 dp grid and the type scale, named for
 * where \`ui/objects\` draws them. \`space\`, \`size\` and \`corner\` in dp,
 * \`fontSize\` and \`lineHeight\` in sp, \`opacity\` and \`ratio\` unitless.
 */
export const lock = ${literal(m.lock)} as const;

/** Elevation levels in dp, and the scrim opacities (\`scrimOpacityObject\` behind an object sheet). */
export const elevation = ${literal(m.elevation)} as const;

/** Shadows with a value per scheme, as CSS \`box-shadow\` (React Native's \`boxShadow\`). */
export const shadow = ${literal(m.schemeShadow)} as const;

/**
 * Named hatches (08-data-viz § Hatches): \`angle\` in CSS degrees (0 = up,
 * clockwise), a \`line\` every \`period\` dp, in the Pocket colour \`color\` at
 * \`opacity\`.
 */
export const hatch = ${literal(m.hatch)} as const;

/**
 * Springs for Compose and Reanimated (\`expressive\`, \`standard\`), the web's
 * generated curves (durations in ms), choreography (stagger in ms, offsets in
 * dp) and state-layer opacities.
 */
export const motion = ${literal(m.motion)} as const;

/** Material Symbols Rounded settings. */
export const icon = ${literal(m.icon)} as const;
`;
}

// ---------------------------------------------------------------- tokens.css

const kebab = (s: string) =>
  s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
const rem = (px: number) =>
  px === 0 ? "0" : `${Number((px / 16).toFixed(4))}rem`;
const em = (v: number) => (v === 0 ? "0" : `${Number(v.toFixed(4))}em`);

function colorDecls(m: Model, scheme: Scheme): [string, string][] {
  const out: [string, string][] = [];
  for (const [k, v] of Object.entries(m.colors[scheme]))
    out.push([`--color-${kebab(k)}`, v]);
  for (const [k, v] of Object.entries(m.pocket[scheme]))
    out.push([`--color-${kebab(k)}`, v]);
  for (const [g, schemes] of Object.entries(m.groups)) {
    for (const [r, v] of Object.entries(schemes[scheme]))
      out.push([`--color-group-${kebab(g)}-${kebab(r)}`, v]);
  }
  const names = new Set<string>();
  for (const [n] of out) {
    if (names.has(n)) throw new Error(`tokens.css: ${n} is defined twice`);
    names.add(n);
  }
  return out;
}

function textDecls(prefix: string, s: WebTypeStyle): [string, string][] {
  const out: [string, string][] = [];
  if (s.fontSize !== undefined) out.push([prefix, rem(s.fontSize)]);
  if (s.lineHeight !== undefined)
    out.push([`${prefix}--line-height`, rem(s.lineHeight)]);
  if (s.letterSpacingEm !== undefined)
    out.push([`${prefix}--letter-spacing`, em(s.letterSpacingEm)]);
  if (s.fontWeight !== undefined)
    out.push([`${prefix}--font-weight`, String(s.fontWeight)]);
  if (s.fontVariationSettings !== undefined)
    out.push([`${prefix}--font-variation-settings`, s.fontVariationSettings]);
  if (s.fontFeatureSettings !== undefined)
    out.push([`${prefix}--font-feature-settings`, s.fontFeatureSettings]);
  if (s.minFontSize !== undefined)
    out.push([`${prefix}--min-font-size`, rem(s.minFontSize)]);
  return out;
}

/** Dark shadows: the light values at half opacity (05-shape-elevation.md). */
const halfOpacity = (shadow: string) =>
  shadow.replace(
    /\/\s*(\d*\.?\d+)\)/g,
    (_, a: string) => `/ ${Number((Number(a) / 2).toFixed(3))})`,
  );

const shadowVar = (level: string) => `--elevation-shadow-${kebab(level)}`;

/** Breakpoints that are also container sizes (04-layout § Narrow widths). */
const REFLOW = ["narrow", "slim", "compactSmall"] as const;

/** Tailwind 4's box-shadow stack, with fallbacks for when no ring utility registers the --tw-* properties. */
const SHADOW_STACK = [
  "--tw-inset-shadow",
  "--tw-inset-ring-shadow",
  "--tw-ring-offset-shadow",
  "--tw-ring-shadow",
]
  .map((n) => `var(${n}, 0 0 #0000)`)
  .concat("var(--tw-shadow)")
  .join(", ");

function rules(
  selector: string,
  decls: [string, string][],
  indent = "",
): string {
  return `${indent}${selector} {\n${decls.map(([n, v]) => `${indent}  ${n}: ${v};`).join("\n")}\n${indent}}`;
}

function tokensCss(m: Model): string {
  const font = m.family
    .map((f) => (/^[\w-]+$/.test(f) && !/\s/.test(f) ? f : `"${f}"`))
    .join(", ");
  const theme: [string, string][] = [
    // Pocket replaces Tailwind's palette, radii, type scale, shadows,
    // breakpoints, easings and animations.
    ["--color-*", "initial"],
    ["--radius-*", "initial"],
    ["--text-*", "initial"],
    ["--shadow-*", "initial"],
    ["--breakpoint-*", "initial"],
    ["--ease-*", "initial"],
    ["--animate-*", "initial"],
    ["--font-sans", font],
    ...colorDecls(m, "light"),
  ];
  // medium:, expanded:, large:, extra-large: (and max-*), in rem like Tailwind's own.
  for (const [k, v] of Object.entries(m.breakpoint))
    theme.push([
      `--breakpoint-${kebab(k)}`,
      `${Number((v / 16).toFixed(4))}rem`,
    ]);
  // The reflow widths are container sizes too: @max-narrow:, @compact-small:
  // (04-layout § Narrow widths).
  for (const k of REFLOW) {
    const v = m.breakpoint[k];
    if (v === undefined)
      throw new Error(`tokens.json: breakpoint.${k} is missing`);
    theme.push([
      `--container-${kebab(k)}`,
      `${Number((v / 16).toFixed(4))}rem`,
    ]);
  }
  for (const [k, v] of Object.entries(m.corner))
    theme.push([`--radius-${kebab(k)}`, v === 9999 ? "9999px" : rem(v)]);
  for (const [k, v] of Object.entries(m.size))
    theme.push([`--spacing-${kebab(k)}`, rem(v)]);
  for (const [k, v] of Object.entries(m.type))
    theme.push(...textDecls(`--text-${kebab(k)}`, v.web));
  // text-object-label, text-object-caption… (03-typography § Object type scale).
  for (const [k, v] of Object.entries(m.objectType))
    theme.push(...textDecls(`--text-object-${kebab(k)}`, v.web));
  // Planned amounts (pencil): each style's own pencil weight (the objects',
  // pocket-objects), else its weight with the modifier's delta,
  // and its axes with the modifier's slant, ready to use.
  const pencil = m.amount.pencilModifier?.web;
  for (const [k, v] of Object.entries(m.amount)) {
    if (k === "pencilModifier" || !pencil) continue;
    if (v.web.fontWeight !== undefined && pencil.fontWeightDelta !== undefined)
      theme.push([
        `--pencil-amount-${kebab(k)}-font-weight`,
        String(
          v.web.pencilFontWeight ?? v.web.fontWeight + pencil.fontWeightDelta,
        ),
      ]);
    if (pencil.fontVariationSettings)
      theme.push([
        `--pencil-amount-${kebab(k)}-font-variation-settings`,
        [v.web.fontVariationSettings, pencil.fontVariationSettings]
          .filter(Boolean)
          .join(", "),
      ]);
  }
  for (const [k, v] of Object.entries(m.amount)) {
    if (k === "pencilModifier") {
      if (v.web.fontVariationSettings)
        theme.push([
          "--pencil-font-variation-settings",
          v.web.fontVariationSettings,
        ]);
      if (v.web.fontWeightDelta !== undefined)
        theme.push([
          "--pencil-font-weight-delta",
          String(v.web.fontWeightDelta),
        ]);
      continue;
    }
    theme.push(...textDecls(`--text-amount-${kebab(k)}`, v.web));
  }
  // Outside Tailwind's --shadow-* namespace: Tailwind would inline the light
  // value into shadow-* utilities and the dark override would never apply.
  for (const [k, v] of Object.entries(m.webShadow))
    theme.push([shadowVar(k), v]);
  for (const [k, v] of Object.entries(m.schemeShadow))
    theme.push([shadowVar(k), v.light]);
  theme.push(["--scrim-opacity", String(m.elevation.scrimOpacity)]);
  for (const [k, v] of Object.entries(m.elevation))
    if (k.startsWith("scrimOpacity") && k !== "scrimOpacity")
      theme.push([`--${kebab(k)}`, String(v)]);
  // Hatch geometry for CSS (objects.css); chart-marks.ts reads \`hatch\`.
  for (const [k, v] of Object.entries(m.hatch))
    theme.push(
      [`--hatch-${kebab(k)}-angle`, `${v.angle}deg`],
      [`--hatch-${kebab(k)}-line`, `${v.line}px`],
      [`--hatch-${kebab(k)}-period`, `${v.period}px`],
    );
  const motionDecls = (
    prefix: string,
    group: Record<
      string,
      { duration: number; easing: string; fallback?: string }
    >,
  ) => {
    for (const [k, v] of Object.entries(group)) {
      const name = `${prefix}${kebab(k)}`;
      theme.push(
        [`--duration-${name}`, `${v.duration}ms`],
        [`--easing-${name}`, v.easing],
      );
      if (v.fallback) theme.push([`--easing-${name}-fallback`, v.fallback]);
    }
  };
  motionDecls("", m.motion.web);
  motionDecls("standard-", m.motion.webStandard);
  // Tailwind's ease-* utilities on Pocket's curves (ease-effects-fast…).
  for (const [prefix, group] of [
    ["", m.motion.web],
    ["standard-", m.motion.webStandard],
  ] as const)
    for (const [k, v] of Object.entries(group))
      theme.push([`--ease-${prefix}${kebab(k)}`, v.easing]);
  // A bare transition-* (transition-colors…) runs on effects.default, not
  // Tailwind's 150 ms ease.
  const effects = m.motion.web.effectsDefault;
  if (!effects)
    throw new Error("tokens.json: motion.web.effectsDefault is missing");
  theme.push(
    ["--default-transition-duration", `${effects.duration}ms`],
    ["--default-transition-timing-function", effects.easing],
  );
  // The loader's turn (06-motion-haptics § Loading): animate-spin.
  const spin = m.motion.loader.spin;
  if (spin === undefined)
    throw new Error("tokens.json: motion.loader.spin is missing");
  theme.push(["--duration-loader-spin", `${spin}ms`]);
  theme.push(["--animate-spin", `spin ${spin}ms linear infinite`]);
  for (const [k, v] of Object.entries(m.motion.duration))
    theme.push([`--duration-${kebab(k)}`, `${v}ms`]);
  for (const [k, v] of Object.entries(m.motion.budget))
    theme.push([`--budget-${kebab(k)}`, `${v}ms`]);
  for (const [k, v] of Object.entries(m.motion.stagger))
    theme.push([`--stagger-${kebab(k)}`, k === "cap" ? String(v) : `${v}ms`]);
  for (const [k, v] of Object.entries(m.motion.offset))
    theme.push([`--offset-${kebab(k)}`, rem(v)]);
  for (const [k, v] of Object.entries(m.motion.scale))
    theme.push([`--scale-${kebab(k)}`, String(v)]);
  for (const [k, v] of Object.entries(m.motion.stateLayer))
    theme.push([`--state-layer-${kebab(k)}`, String(v)]);
  // Material Symbols settings (07-iconography); the grade follows the scheme.
  const { grade, ...iconSettings } = m.icon;
  for (const [k, values] of Object.entries(iconSettings))
    for (const [n, v] of Object.entries(values))
      theme.push([`--icon-${kebab(k)}-${kebab(n)}`, String(v)]);
  if (grade?.light === undefined || grade.dark === undefined)
    throw new Error("tokens.json: icon.grade needs light and dark");
  theme.push(["--icon-grade", String(grade.light)]);

  for (const [n, v] of theme) {
    if (v.includes("var("))
      throw new Error(`tokens.css: ${n} must not use var()`);
  }

  const darkShadows = [
    ...Object.entries(m.webShadow).map(([k, v]): [string, string] => [
      shadowVar(k),
      halfOpacity(v),
    ]),
    ...Object.entries(m.schemeShadow).map(([k, v]): [string, string] => [
      shadowVar(k),
      v.dark,
    ]),
  ];
  // shadow-levelN reads the custom property, so it follows the scheme, and
  // composes with ring-* like Tailwind's own shadow utilities.
  const shadowUtilities = [
    ...Object.keys(m.webShadow),
    ...Object.keys(m.schemeShadow),
  ]
    .map(
      (k) => `@utility shadow-${kebab(k)} {
  --tw-shadow: var(${shadowVar(k)});
  box-shadow: ${SHADOW_STACK};
}`,
    )
    .join("\n\n");

  // Biome's CSS formatter would lowercase the hex values and wrap long ones:
  // the file stays exactly as generated (lint still runs on it).
  return `/* biome-ignore-all format: generated file, kept as tokens.json writes it */
/*
 * ${HEADER.replace("\n", "\n * ")}
 *
 * Import after Tailwind: @import "tailwindcss"; @import "@pocket/tokens/css";
 * Light values live in @theme (emitted on :root); dark and high contrast
 * override the same custom properties. The theme follows the device.
 * Shadows: use shadow-level1..4 (or var(--elevation-shadow-level2)); both
 * switch to the half-opacity values in dark. Tailwind's default shadow-sm,
 * shadow-md… are removed.
 * Text utilities set size, line height, tracking and weight; apply the
 * --text-*--font-variation-settings and --font-feature-settings yourself.
 */

${rules("@theme static", theme).replace(/\n\}$/, `\n\n  @keyframes spin {\n    to {\n      transform: rotate(360deg);\n    }\n  }\n}`)}

${shadowUtilities}

:root {
  color-scheme: light dark;
}

@media (prefers-color-scheme: dark) {
${rules(":root", [...colorDecls(m, "dark"), ...darkShadows, ["--icon-grade", String(grade.dark)]], "  ")}
}

@media (prefers-contrast: more) and (prefers-color-scheme: light) {
${rules(":root", colorDecls(m, "highContrastLight"), "  ")}
}

@media (prefers-contrast: more) and (prefers-color-scheme: dark) {
${rules(":root", colorDecls(m, "highContrastDark"), "  ")}
}
`;
}

// ---------------------------------------------------------------- main

export function generate(json: string): { theme: string; css: string } {
  const root = JSON.parse(json) as Json;
  if (!isNode(root)) throw new Error("tokens.json: not an object");
  const model = readModel(root);
  return { theme: themeTs(model), css: tokensCss(model) };
}

if (import.meta.main) {
  const { theme, css } = generate(readFileSync(SOURCE, "utf8"));
  writeFileSync(THEME_OUT, theme);
  writeFileSync(CSS_OUT, css);
  console.log(
    "tokens: wrote packages/tokens/src/theme.ts and packages/tokens/css/tokens.css",
  );
}
