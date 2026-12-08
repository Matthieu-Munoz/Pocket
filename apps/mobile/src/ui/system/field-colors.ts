// A field's colors in a state (rebrand spec § Text fields): `fieldLook` from
// `@pocket/shared` names the tokens, this resolves them for the scheme. High
// contrast drops the halo: the 2dp border carries focus on its own.
import type { FieldLook } from "@pocket/shared";
import { motion, space } from "@pocket/tokens";
import { type Theme, withOpacity } from "../theme-map";

export type FieldColors = {
  fill: string;
  border: string | null;
  borderWidth: FieldLook["borderWidth"];
  /** The `size.focusHalo` ring outside the border. */
  halo: string | null;
  label: string;
  text: string;
};

export function fieldColors(
  look: FieldLook,
  theme: Pick<Theme, "colors" | "pocket" | "highContrast">,
): FieldColors {
  const c = theme.colors;
  const disabled = look.label === "disabled";
  const faded = withOpacity(c.onSurface, motion.stateLayer.disabledContent);
  const border =
    look.border === "none"
      ? null
      : look.border === "fieldBorder"
        ? theme.pocket.fieldBorder
        : c[look.border];
  const halo =
    theme.highContrast || look.halo === null
      ? null
      : look.halo === "focusHalo"
        ? theme.pocket.focusHalo
        : c.errorContainer;
  return {
    fill: disabled ? c.surfaceContainer : theme.pocket.field,
    border,
    borderWidth: look.borderWidth,
    halo,
    label:
      look.label === "disabled"
        ? faded
        : look.label === "primary"
          ? c.primary
          : c.onSurface,
    text: disabled ? faded : c.onSurface,
  };
}

/** Horizontal inner padding: 16dp to the text whatever the border's width. */
export function fieldPadding(borderWidth: number): number {
  return space[4] - borderWidth;
}
