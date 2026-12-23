// Pocket's color roles mapped onto Expo UI's `Host` (11-platforms § Theming
// native components): the full role map for the current scheme, never a seed
// color, so nothing falls back to Material You wallpaper colors.
import type { MaterialColors } from "@expo/ui/jetpack-compose";
import {
  type ColorRole,
  type ColorRoles,
  colors,
  type GroupColor,
  type GroupColors,
  groups,
  type PocketColors,
  pocket,
  type Scheme,
  size,
} from "@pocket/tokens";

type Hex = `#${string}`;

export type Theme = {
  scheme: Scheme;
  /** Dark or high-contrast dark: drives the status bar and Compose's base palette. */
  dark: boolean;
  /** Either high-contrast scheme: no focus halo, the 2dp border carries focus. */
  highContrast: boolean;
  /** Every Material 3 role for `scheme`. */
  colors: ColorRoles;
  /** Pocket's semantic colors for `scheme`: ink, pencil, brand, field, press bases… */
  pocket: PocketColors;
  /** A group color's container, on-container, accent, fill and on-fill for `scheme`. */
  group: (color: GroupColor) => GroupColors;
  /** Sizes in dp (`pressDepth`, `textField`, `fieldBorder`, `focusHalo`…), the same in every scheme. */
  size: typeof size;
};

export function themeFor(scheme: Scheme): Theme {
  return {
    scheme,
    dark: scheme === "dark" || scheme === "highContrastDark",
    highContrast:
      scheme === "highContrastLight" || scheme === "highContrastDark",
    colors: toHostColors(scheme),
    pocket: pocket[scheme],
    group: (color) => groups[color][scheme],
    size,
  };
}

/** Light or dark from the device, high contrast when the system asks for it. */
export function schemeFor(device: {
  dark: boolean;
  highContrast: boolean;
}): Scheme {
  if (device.highContrast)
    return device.dark ? "highContrastDark" : "highContrastLight";
  return device.dark ? "dark" : "light";
}

/** Every Material 3 role of `scheme`, straight from `@pocket/tokens`. */
export function toHostColors(scheme: Scheme): Record<ColorRole, Hex> {
  const c = colors[scheme];
  return {
    primary: hex(c.primary),
    onPrimary: hex(c.onPrimary),
    primaryContainer: hex(c.primaryContainer),
    onPrimaryContainer: hex(c.onPrimaryContainer),
    inversePrimary: hex(c.inversePrimary),
    secondary: hex(c.secondary),
    onSecondary: hex(c.onSecondary),
    secondaryContainer: hex(c.secondaryContainer),
    onSecondaryContainer: hex(c.onSecondaryContainer),
    tertiary: hex(c.tertiary),
    onTertiary: hex(c.onTertiary),
    tertiaryContainer: hex(c.tertiaryContainer),
    onTertiaryContainer: hex(c.onTertiaryContainer),
    error: hex(c.error),
    onError: hex(c.onError),
    errorContainer: hex(c.errorContainer),
    onErrorContainer: hex(c.onErrorContainer),
    background: hex(c.background),
    onBackground: hex(c.onBackground),
    surface: hex(c.surface),
    onSurface: hex(c.onSurface),
    surfaceVariant: hex(c.surfaceVariant),
    onSurfaceVariant: hex(c.onSurfaceVariant),
    surfaceDim: hex(c.surfaceDim),
    surfaceBright: hex(c.surfaceBright),
    surfaceContainerLowest: hex(c.surfaceContainerLowest),
    surfaceContainerLow: hex(c.surfaceContainerLow),
    surfaceContainer: hex(c.surfaceContainer),
    surfaceContainerHigh: hex(c.surfaceContainerHigh),
    surfaceContainerHighest: hex(c.surfaceContainerHighest),
    inverseSurface: hex(c.inverseSurface),
    inverseOnSurface: hex(c.inverseOnSurface),
    outline: hex(c.outline),
    outlineVariant: hex(c.outlineVariant),
    scrim: hex(c.scrim),
    shadow: hex(c.shadow),
    surfaceTint: hex(c.surfaceTint),
    primaryFixed: hex(c.primaryFixed),
    primaryFixedDim: hex(c.primaryFixedDim),
    onPrimaryFixed: hex(c.onPrimaryFixed),
    onPrimaryFixedVariant: hex(c.onPrimaryFixedVariant),
    secondaryFixed: hex(c.secondaryFixed),
    secondaryFixedDim: hex(c.secondaryFixedDim),
    onSecondaryFixed: hex(c.onSecondaryFixed),
    onSecondaryFixedVariant: hex(c.onSecondaryFixedVariant),
    tertiaryFixed: hex(c.tertiaryFixed),
    tertiaryFixedDim: hex(c.tertiaryFixedDim),
    onTertiaryFixed: hex(c.onTertiaryFixed),
    onTertiaryFixedVariant: hex(c.onTertiaryFixedVariant),
  } satisfies Record<ColorRole, Hex>;
}

/** Compose's `ColorScheme` has no `shadow` slot; every other role goes to `Host`. */
type HostRole = Exclude<ColorRole, "shadow">;

// Both directions, so a role added on either side fails the typecheck:
// every Expo UI role is a Pocket role, and every Pocket role but `shadow` is an Expo UI role.
type Missing<A, B> = Exclude<A, B> extends never ? true : Exclude<A, B>;
const expoRolesArePocketRoles: Missing<keyof MaterialColors, HostRole> = true;
const pocketRolesAreExpoRoles: Missing<HostRole, keyof MaterialColors> = true;
void expoRolesArePocketRoles;
void pocketRolesAreExpoRoles;

/** What `PocketHost` passes to `Host colorOverrides`: every role Compose has. */
export function hostColorOverrides(
  scheme: Scheme,
): Record<HostRole, Hex> & Partial<MaterialColors> {
  const { shadow: _shadow, ...roles } = toHostColors(scheme);
  return roles;
}

function hex(value: string): Hex {
  return value as Hex;
}

/**
 * The colour of letters that take their room unseen (the digits another layer
 * moves). Never `"transparent"` on a `Text`: Android reads a colour of 0 as
 * none given, and draws the letters black.
 */
export function unseenText(theme: { pocket: { brand: string } }): Hex {
  return withOpacity(theme.pocket.brand, 0);
}

/** A token color at an opacity from the tokens (state layers, scrims): `#RRGGBBAA`. */
export function withOpacity(color: string, opacity: number): Hex {
  const alpha = Math.round(Math.min(1, Math.max(0, opacity)) * 255);
  const byte = alpha.toString(16).padStart(2, "0").toUpperCase();
  return hex(`${color.slice(0, 7)}${byte}`);
}
