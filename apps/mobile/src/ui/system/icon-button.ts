// Icon button and plain tooltip colors (pocket-controls § Icon buttons,
// system-components § Tooltips).
import { motion } from "@pocket/tokens";
import { type Theme, withOpacity } from "../theme-map";

/** The icon's tint: its own color, or `onSurface` 38 % when disabled. */
export function iconButtonTint(
  theme: Pick<Theme, "colors">,
  disabled: boolean,
  color?: string,
): string {
  if (disabled)
    return withOpacity(
      theme.colors.onSurface,
      motion.stateLayer.disabledContent,
    );
  return color ?? theme.colors.onSurfaceVariant;
}

/** The plain tooltip: `bodySmall` `inverseOnSurface` on `inverseSurface`. */
export function plainTooltipLook(theme: Pick<Theme, "colors">): {
  container: string;
  content: string;
} {
  return {
    container: theme.colors.inverseSurface,
    content: theme.colors.inverseOnSurface,
  };
}
