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
