// Button colors by variant (rebrand spec § Buttons): primary Encre pill,
// secondary white with a primary border, tonal on primaryContainer, text bare.
// Disabled buttons are flat (no base) and grey: onSurface at 12 % behind 38 %
// content, as Material 3's disabled state.
import { motion, size, space } from "@pocket/tokens";
import { type Theme, withOpacity } from "../theme-map";

/** The small button's layout (pocket-controls § Buttons, Sizes), every variant. */
export const BUTTON_METRICS = {
  paddingHorizontal: space[4],
  icon: size.iconDense,
  gap: space[2],
} as const;

export type ButtonVariant = "primary" | "secondary" | "tonal" | "text";

export type ButtonLook = {
  container: string | null;
  content: string;
  /** 1.5dp border (`size.fieldBorder`), secondary only. */
  border: string | null;
  /** The pressed state layer's color; none when disabled. */
  stateLayer: string | null;
};

export function buttonLook(
  variant: ButtonVariant,
  theme: Pick<Theme, "colors" | "pocket">,
  disabled: boolean,
): ButtonLook {
  const c = theme.colors;
  if (disabled) {
    const container = withOpacity(
      c.onSurface,
      motion.stateLayer.disabledContainer,
    );
    const content = withOpacity(c.onSurface, motion.stateLayer.disabledContent);
    if (variant === "secondary")
      return { container: null, content, border: container, stateLayer: null };
    if (variant === "text")
      return { container: null, content, border: null, stateLayer: null };
    return { container, content, border: null, stateLayer: null };
  }
  switch (variant) {
    case "primary":
      return {
        container: c.primary,
        content: c.onPrimary,
        border: null,
        stateLayer: c.onPrimary,
      };
    case "secondary":
      return {
        container: theme.pocket.field,
        content: c.primary,
        border: c.primary,
        stateLayer: c.primary,
      };
    case "tonal":
      return {
        container: c.primaryContainer,
        content: c.onPrimaryContainer,
        border: null,
        stateLayer: c.onPrimaryContainer,
      };
    case "text":
      return {
        container: null,
        content: c.primary,
        border: null,
        stateLayer: c.primary,
      };
  }
}
