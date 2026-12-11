// The select menu's item colors (system-components § Menus and selects,
// Tokens): the selected value on `secondaryContainer` with its label and
// trailing `check` in `onSecondaryContainer`.
import type { Theme } from "../theme-map";

export function selectMenuColors(theme: Pick<Theme, "colors">) {
  const c = theme.colors;
  return {
    textColor: c.onSurface,
    selectedTextColor: c.onSecondaryContainer,
    selectedContainerColor: c.secondaryContainer,
    selectedTrailingContentColor: c.onSecondaryContainer,
  };
}

/**
 * A select's menu width (system-components § Menus and selects, Width): the
 * field's, so the options line up under it; null until the field is
 * measured (the menu's own width then).
 */
export function selectMenuWidth(fieldWidth: number): number | null {
  return fieldWidth > 0 ? fieldWidth : null;
}
