// A field's colors in a state (pocket-controls § Text field family):
// `fieldLook` from `@pocket/shared` names the tokens, this resolves them for
// the scheme. High contrast drops the halo: the 2dp border carries focus on
// its own. Also the family's small rules: placeholder, notes cap, keyboards,
// the selection highlight.
import type { FieldLook } from "@pocket/shared";
import { motion, opacity, space, type } from "@pocket/tokens";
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
  "worklet";
  return space[4] - borderWidth;
}

/** The input's own vertical padding (`space.3`): 24 + 2 × 12 + borders ≈ 52dp. */
export const FIELD_INPUT_PADDING = space[3];

/**
 * The placeholder is a hint inside a labelled field while it is empty and
 * focused (_Ajouter une description_), or at rest too where the field asks
 * for it (`atRest`); the search pill, which has no
 * visible label, always shows it.
 */
export function showPlaceholder(s: {
  focused: boolean;
  empty: boolean;
  search: boolean;
  /** The field shows it at rest too: setup's _sur 155 €_ (S9). */
  atRest?: boolean;
}): boolean {
  return s.search || (s.empty && (s.focused || s.atRest === true));
}

/** Notes grow to 4 lines of `bodyLarge`, then scroll. */
/**
 * The input's text style. Android draws a multi-line input's typed text at
 * the font's own line spacing but its placeholder at the style's line
 * height, and sizes the input for the text, so a wrapped placeholder had its
 * last line cut (_Ajouter une description_ at 200 %): a multi-line input
 * leaves the line height out and both draw alike.
 */
export function inputTextStyle<S extends { lineHeight?: number }>(
  role: S,
  multiline: boolean,
): Omit<S, "lineHeight"> & { lineHeight?: number } {
  if (!multiline) return role;
  const { lineHeight: _, ...rest } = role;
  return rest;
}

export function notesMaxHeight(fontScale: number): number {
  return 4 * type.bodyLarge.lineHeight * fontScale + 2 * FIELD_INPUT_PADDING;
}

/**
 * Android's keyboard for an amount: `numeric` is the signed decimal number
 * class (a minus key for balances), `decimal-pad` the unsigned one.
 * `numbers-and-punctuation` is iOS only.
 */
export function amountKeyboard(
  allowNegative: boolean,
): "numeric" | "decimal-pad" {
  return allowNegative ? "numeric" : "decimal-pad";
}

/**
 * Compose's text selection default (`TextSelectionColors`: primary at 40 %).
 */
export const TEXT_SELECTION_ALPHA = opacity.textSelection;

/**
 * The selected text's highlight: primary at 40 %, visible in every scheme
 * (the focus halo maps to `surface` in high contrast and would vanish).
 */
export function selectionColor(theme: Pick<Theme, "colors">): string {
  return withOpacity(theme.colors.primary, TEXT_SELECTION_ALPHA);
}
